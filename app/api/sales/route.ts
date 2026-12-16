import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { forbidden, getApiRole, scopedChannel, sellableChannels } from '@/lib/api-auth';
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

    const invoiceNumber = body.invoiceNumber.trim().toUpperCase();
    const existing = await db.sale.findUnique({ where: { invoiceNumber } });
    if (existing) {
      return NextResponse.json({ success: false, error: 'Invoice number already exists' }, { status: 409 });
    }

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

    const grandTotal = parseFloat(body.grandTotal) || 0;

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

    const sale = await db.$transaction(async (tx) => {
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

        await tx.productVariant.update({
          where: { id: item.variantId },
          data: {
            stockQuantity: { decrement: qty },
            [poolField]: { decrement: qty },
          },
        });
      }

      const created = await tx.sale.create({
        data: {
          invoiceNumber,
          saleType,
          customerId,
          status,
          subtotal: parseFloat(body.subtotal) || 0,
          discountAmount: parseFloat(body.discountAmount) || 0,
          taxAmount: parseFloat(body.taxAmount) || 0,
          grandTotal,
          paidAmount,
          balanceDue,
          paymentMethod,
          dueDate: body.dueDate ? new Date(body.dueDate) : null,
          notes: body.notes?.trim() || null,
          items: {
            create: items.map((item) => ({
              variantId: item.variantId,
              quantity: Math.max(1, parseInt(String(item.quantity), 10) || 1),
              unitPrice: parseFloat(String(item.unitPrice)) || 0,
              costPrice:
                costByVariantId.get(item.variantId) ?? (parseFloat(String(item.costPrice)) || 0),
              discount: parseFloat(String(item.discount)) || 0,
              totalPrice: parseFloat(String(item.totalPrice)) || 0,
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

      return created;
    }, { timeout: 15000 });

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
