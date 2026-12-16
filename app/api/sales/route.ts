import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { forbidden, getApiRole, scopedChannel, sellableChannels } from '@/lib/api-auth';
import { fundChangeFromMainInTx, recordCashSaleInTx } from '@/lib/cash-drawer-server';
import { getApiUser } from '@/lib/session-user';
import { checkSale } from '@/lib/sale-validation';
import { calculatePromoDiscount, normalizePromoCode, validatePromoCode } from '@/lib/promo-codes';
import { availableInvoiceNumber, withUniqueRetry } from '@/lib/doc-numbers';
import { resolveChequeBankFields } from '@/lib/bank-account-fields';
import { mainCashOnIncomingChequeInHand } from '@/lib/cheque-main-cash';
import { createWholesalePaymentInTx } from '@/lib/wholesale-payment';
import {
  resolveSalePaymentMethodFromLines,
  sumPaymentLines,
} from '@/lib/sale-payment-lines';
import type { SalePaymentLine } from '@/types';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    // Single-channel roles only see their own channel (the history screen sends the same filter).
    const role = await getApiRole(request);
    const scoped = role ? scopedChannel(role) : null;
    const saleType = scoped ?? searchParams.get('saleType');
    const search = searchParams.get('search')?.trim();
    const daysParam = parseInt(searchParams.get('days') || '30', 10);
    const days = Number.isFinite(daysParam) && daysParam > 0 ? daysParam : 30;

    const since = new Date();
    since.setDate(since.getDate() - days);

    const typeFilter =
      saleType === 'RETAIL' || saleType === 'WHOLESALE' ? { saleType } : {};

    const where: any = {
      ...typeFilter,
    };

    if (search) {
      where.OR = [
        { invoiceNumber: { contains: search, mode: 'insensitive' as const } },
        { customer: { name: { contains: search, mode: 'insensitive' as const } } },
        { customer: { businessName: { contains: search, mode: 'insensitive' as const } } },
        { notes: { contains: search, mode: 'insensitive' as const } },
        { paymentMethod: { contains: search, mode: 'insensitive' as const } },
      ];
    } else {
      where.createdAt = { gte: since };
    }

    const sales = await db.sale.findMany({
      where,
      include: {
        customer: true,
        items: true,
      },
      orderBy: { createdAt: 'desc' },
      take: search ? 100 : undefined,
    });

    return NextResponse.json({
      success: true,
      periodDays: days,
      sales: sales.map((sale) => ({
        id: sale.id,
        invoiceNumber: sale.invoiceNumber,
        saleType: sale.saleType,
        customerName:
          sale.saleType === 'WHOLESALE'
            ? sale.customer?.businessName || sale.customer?.name || 'Wholesale dealer'
            : undefined,
        createdAt: sale.createdAt.toISOString(),
        grandTotal: sale.grandTotal,
        paidAmount: sale.paidAmount,
        balanceDue: sale.balanceDue,
        paymentMethod: sale.paymentMethod,
        status: sale.status,
        itemsCount: sale.items.length,
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch sales' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const saleType = body.saleType === 'WHOLESALE' ? 'WHOLESALE' : 'RETAIL';
    const role = await getApiRole(request);
    if (!role || !sellableChannels(role).includes(saleType)) {
      return forbidden();
    }
    const items = body.items as Array<{
      variantId: string;
      quantity: number;
      unitPrice: number;
      costPrice: number;
      discount?: number;
      totalPrice: number;
    }>;

    if (!body.invoiceNumber?.trim()) {
      return NextResponse.json({ success: false, error: 'Invoice number is required' }, { status: 400 });
    }

    if (!items?.length) {
      return NextResponse.json({ success: false, error: 'At least one line item is required' }, { status: 400 });
    }

    // The till proposes the number; if it is already used, save as <number>-2, -3, … and return it.
    const proposedInvoiceNumber = body.invoiceNumber.trim().toUpperCase();
    let invoiceNumber = proposedInvoiceNumber;

    // Optional: cash to credit to the till's tray inside this sale's transaction (the tills send it;
    // older tabs that don't still record cash with a separate call, as before).
    const cashToTrayRaw = Number(body.cashToTray);
    const cashToTray = Number.isFinite(cashToTrayRaw) && cashToTrayRaw > 0 ? cashToTrayRaw : 0;

    let customerId: string | null = body.customerId || null;
    if (saleType === 'WHOLESALE' && !customerId) {
      return NextResponse.json(
        { success: false, error: 'Wholesale customer is required' },
        { status: 400 }
      );
    }

    if (saleType === 'RETAIL' && !customerId) {
      const walkIn = await db.customer.findFirst({
        where: { customerType: 'RETAIL' },
        orderBy: { createdAt: 'asc' },
      });
      customerId = walkIn?.id ?? null;
    }

    // Recompute and check every price and total (FOLLOW-UPS.md item 9).
    const catalogRows = await db.productVariant.findMany({
      where: { id: { in: items.map((i) => String(i.variantId)) } },
      select: { id: true, sku: true, retailPrice: true, costPrice: true },
    });
    const dealer =
      saleType === 'WHOLESALE' && customerId
        ? await db.customer.findUnique({ where: { id: customerId }, select: { wholesaleDiscountPercent: true } })
        : null;

    // Optional promo code (retail till): validated here and counted inside the sale (item 8).
    const promoCodeRaw = typeof body.promoCode === 'string' ? normalizePromoCode(body.promoCode) : '';
    const sentSubtotal = items.reduce(
      (sum, i) => sum + (Number(i.unitPrice) || 0) * Math.max(1, parseInt(String(i.quantity), 10) || 1),
      0
    );
    let promo: Awaited<ReturnType<typeof db.promoCode.findUnique>> = null;
    let promoDiscount: number | undefined;
    if (promoCodeRaw) {
      promo = await db.promoCode.findUnique({ where: { code: promoCodeRaw } });
      const promoCheck = validatePromoCode(promo, sentSubtotal);
      if (!promoCheck.valid) {
        return NextResponse.json({ success: false, error: promoCheck.error }, { status: 400 });
      }
      promoDiscount = calculatePromoDiscount(promo!, sentSubtotal);
    }

    const checked = checkSale({
      saleType,
      items,
      subtotal: body.subtotal,
      discountAmount: body.discountAmount,
      grandTotal: body.grandTotal,
      catalog: new Map(catalogRows.map((v) => [v.id, v])),
      dealerDiscountPercent: dealer?.wholesaleDiscountPercent ?? 0,
      promoDiscount,
    });
    if (!checked.ok) {
      return NextResponse.json({ success: false, error: checked.error }, { status: 400 });
    }
    const grandTotal = checked.grandTotal;

    // Optional (wholesale till): change to give; the tray is topped up from Main Cash inside the
    // sale if it can't cover it (item 6). Older tabs fund it themselves before the sale, as before.
    const changeDueRaw = Number(body.changeDue);
    const changeDue = Number.isFinite(changeDueRaw) && changeDueRaw > 0 ? changeDueRaw : 0;

    const user = await getApiUser(request);

    const rawPaymentLines = Array.isArray(body.paymentLines) ? body.paymentLines : null;
    const wholesaleMethodSet = new Set(['CASH', 'CARD', 'BANK_TRANSFER', 'CHEQUE']);
    const wholesalePaymentLines: SalePaymentLine[] | null =
      saleType === 'WHOLESALE' && rawPaymentLines
        ? (rawPaymentLines
            .map((line: Record<string, unknown>) => ({
              paymentMethod: String(line.paymentMethod || '').toUpperCase(),
              amount: Math.max(0, parseFloat(String(line.amount)) || 0),
              chequeNumber:
                typeof line.chequeNumber === 'string' ? line.chequeNumber.trim() : undefined,
              chequeBankAccountId:
                typeof line.chequeBankAccountId === 'string'
                  ? line.chequeBankAccountId.trim()
                  : undefined,
              bankName: typeof line.bankName === 'string' ? line.bankName.trim() : undefined,
              branchName: typeof line.branchName === 'string' ? line.branchName.trim() : undefined,
              chequeDate: typeof line.chequeDate === 'string' ? line.chequeDate : undefined,
            }))
            .filter(
              (line: { amount: number; paymentMethod: string }) =>
                line.amount > 0 && wholesaleMethodSet.has(line.paymentMethod)
            ) as SalePaymentLine[])
        : null;

    let paidAmount = parseFloat(body.paidAmount) || 0;
    let balanceDue = Math.max(0, parseFloat(body.balanceDue) || 0);
    let paymentMethod = body.paymentMethod || 'CASH';
    const chequeNumber =
      typeof body.chequeNumber === 'string' ? body.chequeNumber.trim() : '';
    const chequeBankAccountId =
      typeof body.chequeBankAccountId === 'string' ? body.chequeBankAccountId.trim() : '';
    const chequeDateRaw = body.chequeDate as string | undefined;

    if (saleType === 'WHOLESALE' && wholesalePaymentLines && wholesalePaymentLines.length > 0) {
      paidAmount = sumPaymentLines(wholesalePaymentLines);
      balanceDue = Math.max(0, grandTotal - paidAmount);
      paymentMethod = resolveSalePaymentMethodFromLines(wholesalePaymentLines);

      if (paidAmount > grandTotal + 0.01) {
        return NextResponse.json(
          { success: false, error: 'Total payments cannot exceed the invoice amount' },
          { status: 400 }
        );
      }

      for (const line of wholesalePaymentLines) {
        if (line.paymentMethod === 'CHEQUE') {
          if (!line.chequeNumber) {
            return NextResponse.json(
              { success: false, error: 'Cheque number is required for cheque payments' },
              { status: 400 }
            );
          }
          if (!line.chequeBankAccountId && !line.bankName) {
            return NextResponse.json(
              { success: false, error: 'Bank name is required for cheque payments' },
              { status: 400 }
            );
          }
          if (!line.chequeDate) {
            return NextResponse.json(
              { success: false, error: 'Cheque date is required' },
              { status: 400 }
            );
          }
        }
      }
    } else if (saleType === 'WHOLESALE' && paymentMethod === 'CHEQUE' && paidAmount > 0) {
      if (!chequeNumber) {
        return NextResponse.json(
          { success: false, error: 'Cheque number is required for cheque payments' },
          { status: 400 }
        );
      }
      if (!chequeBankAccountId) {
        return NextResponse.json(
          { success: false, error: 'Select a bank account for this cheque deposit' },
          { status: 400 }
        );
      }
      if (!chequeDateRaw) {
        return NextResponse.json(
          { success: false, error: 'Cheque date is required' },
          { status: 400 }
        );
      }
    }
    const status =
      balanceDue > 0 ? 'PARTIAL' : body.status === 'PENDING_CREDIT' ? 'PENDING_CREDIT' : 'COMPLETED';

    const poolField = saleType === 'RETAIL' ? 'retailStock' : 'wholesaleStock';

    const sale = await withUniqueRetry('invoiceNumber', async () => {
      const taken = await db.sale.findMany({
        where: { invoiceNumber: { startsWith: proposedInvoiceNumber } },
        select: { invoiceNumber: true },
      });
      invoiceNumber = availableInvoiceNumber(proposedInvoiceNumber, taken.map((t) => t.invoiceNumber));

      return db.$transaction(async (tx) => {
        // Snapshot cost from the ledger, not the till, so COGS reflects current stock cost.
        const costByVariantId = new Map<string, number>();
        for (const item of items) {
          const variant = await tx.productVariant.findUnique({ where: { id: item.variantId } });
          if (!variant) {
            throw new Error(`Product variant not found: ${item.variantId}`);
          }
          costByVariantId.set(variant.id, variant.costPrice);

          const qty = Math.max(1, parseInt(String(item.quantity), 10) || 1);
          const poolStock =
            poolField === 'retailStock' ? variant.retailStock : variant.wholesaleStock;

          if (poolStock < qty) {
            throw new Error(
              `Insufficient ${saleType.toLowerCase()} stock for ${variant.sku} (need ${qty}, have ${poolStock})`
            );
          }

          // Decrement only if the pool still has enough (another till may have sold it meanwhile).
          const decremented = await tx.productVariant.updateMany({
            where: { id: item.variantId, [poolField]: { gte: qty } },
            data: {
              stockQuantity: { decrement: qty },
              [poolField]: { decrement: qty },
            },
          });
          if (decremented.count === 0) {
            const fresh = await tx.productVariant.findUnique({ where: { id: item.variantId } });
            const have = fresh ? (poolField === 'retailStock' ? fresh.retailStock : fresh.wholesaleStock) : 0;
            throw new Error(
              `Insufficient ${saleType.toLowerCase()} stock for ${variant.sku} (need ${qty}, have ${have})`
            );
          }
        }

        const created = await tx.sale.create({
          data: {
            invoiceNumber,
            saleType,
            customerId,
            status,
            userId: user?.id ?? null,
            subtotal: checked.subtotal,
            discountAmount: checked.discountAmount,
            taxAmount: parseFloat(body.taxAmount) || 0,
            grandTotal,
            paidAmount,
            balanceDue,
            paymentMethod,
            dueDate: body.dueDate ? new Date(body.dueDate) : null,
            notes: body.notes?.trim() || null,
            items: {
              create: checked.lines.map((line) => ({
                variantId: line.variantId,
                quantity: line.quantity,
                unitPrice: line.unitPrice,
                costPrice: costByVariantId.get(line.variantId) ?? 0,
                discount: line.discount,
                totalPrice: line.totalPrice,
              })),
            },
          },
          include: {
            customer: true,
            items: true,
          },
        });

        if (saleType === 'WHOLESALE' && customerId && balanceDue > 0) {
          await tx.customer.update({
            where: { id: customerId },
            data: { currentBalance: { increment: balanceDue } },
          });
        }

        if (saleType === 'WHOLESALE' && customerId && wholesalePaymentLines?.length) {
          for (const line of wholesalePaymentLines) {
            await createWholesalePaymentInTx(tx, {
              userId: user?.id ?? null,
              saleId: created.id,
              customerId,
              amount: line.amount,
              paymentMethod: line.paymentMethod,
              referenceNo: invoiceNumber,
              notes: 'Initial payment at invoice',
            });

            if (
              line.paymentMethod === 'CHEQUE' &&
              line.chequeNumber &&
              (line.chequeBankAccountId || line.bankName)
            ) {
              const bankFields = await resolveChequeBankFields(tx, {
                bankAccountId: line.chequeBankAccountId,
                bankName: line.bankName,
                branchName: line.branchName,
                requireAccount: Boolean(line.chequeBankAccountId),
              });

              await tx.cheque.create({
                data: {
                  chequeNumber: line.chequeNumber,
                  bankAccountId: bankFields.bankAccountId,
                  bankName: bankFields.bankName,
                  branchName: bankFields.branchName,
                  amount: line.amount,
                  chequeDate: new Date(line.chequeDate!),
                  direction: 'INCOMING',
                  status: 'IN_HAND',
                  customerId,
                  notes: `Wholesale invoice ${invoiceNumber}${body.notes?.trim() ? ` · ${body.notes.trim()}` : ''}`,
                },
              });
              await mainCashOnIncomingChequeInHand(tx, line.amount, line.chequeNumber);
            }
          }
        } else if (saleType === 'WHOLESALE' && customerId && paidAmount > 0) {
          await createWholesalePaymentInTx(tx, {
            userId: user?.id ?? null,
            saleId: created.id,
            customerId,
            amount: paidAmount,
            paymentMethod,
            referenceNo: invoiceNumber,
            notes: 'Initial payment at invoice',
          });

          if (paymentMethod === 'CHEQUE' && chequeNumber && chequeBankAccountId) {
            const bankFields = await resolveChequeBankFields(tx, {
              bankAccountId: chequeBankAccountId,
              requireAccount: true,
            });

            await tx.cheque.create({
              data: {
                chequeNumber,
                bankAccountId: bankFields.bankAccountId,
                bankName: bankFields.bankName,
                branchName: bankFields.branchName,
                amount: paidAmount,
                chequeDate: new Date(chequeDateRaw!),
                direction: 'INCOMING',
                status: 'IN_HAND',
                customerId,
                notes: `Wholesale invoice ${invoiceNumber}${body.notes?.trim() ? ` · ${body.notes.trim()}` : ''}`,
              },
            });
            await mainCashOnIncomingChequeInHand(tx, paidAmount, chequeNumber);
          }
        }

        if (promo) {
          // Count the use with the sale; refuse if the limit was reached meanwhile.
          const counted = await tx.$executeRaw`
            UPDATE "PromoCode"
            SET "usedCount" = "usedCount" + 1,
                "isActive" = CASE WHEN "maxUses" IS NOT NULL AND "usedCount" + 1 >= "maxUses" THEN false ELSE "isActive" END,
                "updatedAt" = NOW()
            WHERE "id" = ${promo.id} AND "isActive" = true AND ("maxUses" IS NULL OR "usedCount" < "maxUses")`;
          if (counted !== 1) {
            throw new Error('This promo code has reached its usage limit');
          }
        }

        if (changeDue > 0 && saleType === 'WHOLESALE') {
          await fundChangeFromMainInTx(tx, 'WHOLESALE', changeDue, `Change for wholesale invoice #${invoiceNumber}`);
        }

        if (cashToTray > 0) {
          await recordCashSaleInTx(
            tx,
            saleType,
            cashToTray,
            `${saleType === 'RETAIL' ? 'Retail' : 'Wholesale'} Invoice #${invoiceNumber}`
          );
        }

        return created;
      }, { timeout: 15000 });
    });

    return NextResponse.json(
      {
        success: true,
        sale: {
          id: sale.id,
          invoiceNumber: sale.invoiceNumber,
          saleType: sale.saleType,
          createdAt: sale.createdAt.toISOString(),
          grandTotal: sale.grandTotal,
          paidAmount: sale.paidAmount,
          balanceDue: sale.balanceDue,
          paymentMethod: sale.paymentMethod,
          status: sale.status,
        },
        cashRecorded: cashToTray > 0,
        promoRedeemed: Boolean(promo),
        changeFunded: changeDue > 0 && saleType === 'WHOLESALE',
      },
      { status: 201 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to record sale' },
      { status: 500 }
    );
  }
}
