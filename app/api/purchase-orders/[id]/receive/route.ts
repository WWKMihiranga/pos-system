import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { createPurchasePaymentInTx } from '@/lib/purchase-payment';
import { StockLocation } from '@/types';
import { deductMainCashForSupplierPaymentInTx } from '@/lib/cash-drawer-server';
import { receiveStockForMaterialType } from '@/lib/material-type-stock';
import { normalizePurchaseQty, purchaseLineRemaining } from '@/lib/purchase-qty';
import { weightedAverageCost } from '@/lib/weighted-cost';

type ReceivePaymentInput = {
  method?: string;
  amount?: number;
  incomingChequeId?: string;
  notes?: string;
};

const RECEIVE_PAYMENT_METHODS = new Set(['CASH', 'CHEQUE']);

function normalizeReceivePaymentMethod(raw?: string): string {
  const method = String(raw || 'CASH').toUpperCase();
  return RECEIVE_PAYMENT_METHODS.has(method) ? method : 'CASH';
}

const PASSABLE_INCOMING_STATUSES = ['IN_HAND'] as const;

const PO_ITEM_INCLUDE = {
  variant: {
    include: {
      product: true,
    },
  },
  material: true,
  materialType: true,
} as const;

function receiveLocationForProduct(sourceType?: string | null): StockLocation {
  return sourceType === 'PURCHASED' ? 'RETAIL' : 'CENTRAL';
}

function stockPoolIncrement(sourceType: string | null | undefined, receiveQty: number) {
  const location = receiveLocationForProduct(sourceType);
  if (location === 'RETAIL') return { retailStock: { increment: receiveQty } };
  if (location === 'WHOLESALE') return { wholesaleStock: { increment: receiveQty } };
  return { centralStock: { increment: receiveQty } };
}

async function receiveProductVariantStock(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  variantId: string,
  receiveQty: number,
  unitCost: number,
  sourceType: string | null | undefined
) {
  // Lock the row so two receipts at once average against the right stock figure.
  const rows: Array<{ stockQuantity: number; costPrice: number }> = await tx.$queryRaw`
    SELECT "stockQuantity", "costPrice" FROM "ProductVariant" WHERE "id" = ${variantId} FOR UPDATE`;
  const current = rows[0];
  const qty = Math.round(receiveQty);
  await tx.productVariant.update({
    where: { id: variantId },
    data: {
      ...stockPoolIncrement(sourceType, receiveQty),
      stockQuantity: { increment: qty },
      costPrice: current
        ? weightedAverageCost(Number(current.stockQuantity), Number(current.costPrice), qty, unitCost)
        : unitCost,
    },
  });
}

async function receiveMaterialStock(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  materialId: string,
  receiveQty: number,
  unitCost: number,
  supplierName?: string
) {
  const rows: Array<{ stockQuantity: number; unitCost: number }> = await tx.$queryRaw`
    SELECT "stockQuantity", "unitCost" FROM "Material" WHERE "id" = ${materialId} FOR UPDATE`;
  const material = rows[0];
  if (!material) {
    throw new Error(`Raw material not found: ${materialId}`);
  }

  await tx.material.update({
    where: { id: materialId },
    data: {
      stockQuantity: { increment: receiveQty },
      unitCost: weightedAverageCost(Number(material.stockQuantity), Number(material.unitCost), receiveQty, unitCost),
      ...(supplierName?.trim() ? { supplierName: supplierName.trim() } : {}),
    },
  });
}

export const maxDuration = 60;

function receiveErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message.trim() : '';
  const code =
    error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : '';
  if (
    code === 'P2028' ||
    message.includes('Transaction not found') ||
    message.includes('Transaction API error')
  ) {
    return 'Receiving this shipment took too long and the database cancelled it. Wait a moment and try again.';
  }
  if (message.startsWith('Invalid `prisma')) {
    return 'Could not update stock while receiving this shipment. Try again.';
  }
  return message || 'Failed to receive purchase order';
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const lineInputs = (body.items || []) as Array<{
      id: string;
      receiveQty?: number;
      unitCost?: number;
    }>;
    const newLineInputs = (body.newItems || []) as Array<{
      itemType?: string;
      variantId?: string;
      materialId?: string;
      receiveQty?: number;
      unitCost?: number;
    }>;
    const paymentInputs = (body.payments || []) as ReceivePaymentInput[];

    const order = await db.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: true,
        items: {
          include: PO_ITEM_INCLUDE,
        },
      },
    });

    if (!order) {
      return NextResponse.json({ success: false, error: 'Purchase order not found' }, { status: 404 });
    }

    if (order.status === 'RECEIVED') {
      return NextResponse.json({ success: false, error: 'Purchase order already received' }, { status: 400 });
    }

    const inputByItemId = new Map(lineInputs.map((line) => [line.id, line]));

    const sourceTypeByVariantId = new Map<string, string | null>();
    for (const item of order.items) {
      if (item.variantId && item.variant?.product) {
        sourceTypeByVariantId.set(item.variantId, item.variant.product.sourceType);
      }
    }

    const newProductVariantIds = [
      ...new Set(
        newLineInputs
          .filter((line) => line.itemType !== 'MATERIAL' && line.variantId)
          .map((line) => line.variantId as string)
          .filter((variantId) => !sourceTypeByVariantId.has(variantId))
      ),
    ];
    if (newProductVariantIds.length > 0) {
      const variants = await db.productVariant.findMany({
        where: { id: { in: newProductVariantIds } },
        select: { id: true, product: { select: { sourceType: true } } },
      });
      for (const variant of variants) {
        sourceTypeByVariantId.set(variant.id, variant.product.sourceType);
      }
    }

    let shipmentReceiveValue = 0;

    await db.$transaction(async (tx) => {
      let anyReceived = false;

      for (const item of order.items) {
        const itemType = item.itemType === 'MATERIAL' ? 'MATERIAL' : 'PRODUCT';
        const remaining = purchaseLineRemaining(item.orderedQty, item.receivedQty, itemType);
        if (remaining <= 0) continue;

        const input = inputByItemId.get(item.id);
        const receiveQtyRaw =
          input?.receiveQty != null
            ? normalizePurchaseQty(parseFloat(String(input.receiveQty)), itemType)
            : remaining;
        const unitCostRaw =
          input?.unitCost != null ? parseFloat(String(input.unitCost)) : item.unitCost;

        if (Number.isNaN(receiveQtyRaw) || receiveQtyRaw < 0) {
          throw new Error('Receive quantity must be zero or greater');
        }
        if (Number.isNaN(unitCostRaw) || unitCostRaw < 0) {
          throw new Error('Unit cost must be zero or greater');
        }
        if (receiveQtyRaw > remaining + (itemType === 'MATERIAL' ? 0.001 : 0.01)) {
          throw new Error(`Receive quantity exceeds remaining for line ${item.id}`);
        }

        const receiveQty = receiveQtyRaw;
        const unitCost = unitCostRaw;

        if (receiveQty <= 0) continue;

        anyReceived = true;
        shipmentReceiveValue += receiveQty * unitCost;

        if (item.itemType === 'MATERIAL') {
          if (item.materialTypeId) {
            const linked = await receiveStockForMaterialType(
              tx,
              item.materialTypeId,
              receiveQty,
              unitCost,
              order.supplier.name
            );
            if (!item.materialId) {
              await tx.purchaseOrderItem.update({
                where: { id: item.id },
                data: { materialId: linked.id },
              });
            }
          } else if (item.materialId) {
            await receiveMaterialStock(
              tx,
              item.materialId,
              receiveQty,
              unitCost,
              order.supplier.name
            );
          } else {
            throw new Error(`Purchase line ${item.id} has no material type`);
          }
        } else if (item.variantId) {
          if (!sourceTypeByVariantId.has(item.variantId)) {
            throw new Error(`Product variant not found: ${item.variantId}`);
          }
          await receiveProductVariantStock(
            tx,
            item.variantId,
            receiveQty,
            unitCost,
            sourceTypeByVariantId.get(item.variantId)
          );
        }

        const newReceivedQty = normalizePurchaseQty(item.receivedQty + receiveQty, itemType);
        const orderedQty =
          itemType === 'PRODUCT'
            ? normalizePurchaseQty(item.orderedQty, itemType)
            : item.orderedQty;

        await tx.purchaseOrderItem.update({
          where: { id: item.id },
          data: {
            receivedQty: newReceivedQty,
            orderedQty,
            unitCost,
            totalCost: orderedQty * unitCost,
          },
        });
      }

      for (const input of newLineInputs) {
        const itemType = input.itemType === 'MATERIAL' ? 'MATERIAL' : 'PRODUCT';
        const receiveQty = parseFloat(String(input.receiveQty));
        const unitCost = parseFloat(String(input.unitCost));

        if (Number.isNaN(receiveQty) || receiveQty <= 0) continue;
        if (Number.isNaN(unitCost) || unitCost < 0) {
          throw new Error('Unit cost must be zero or greater');
        }

        shipmentReceiveValue += receiveQty * unitCost;

        if (itemType === 'PRODUCT') {
          if (!input.variantId) {
            throw new Error('Product variant is required for new product lines');
          }
          if (!sourceTypeByVariantId.has(input.variantId)) {
            throw new Error(`Product variant not found: ${input.variantId}`);
          }
          await receiveProductVariantStock(
            tx,
            input.variantId,
            receiveQty,
            unitCost,
            sourceTypeByVariantId.get(input.variantId)
          );
          await tx.purchaseOrderItem.create({
            data: {
              purchaseOrderId: id,
              itemType: 'PRODUCT',
              variantId: input.variantId,
              orderedQty: receiveQty,
              receivedQty: receiveQty,
              unitCost,
              totalCost: receiveQty * unitCost,
            },
          });
        } else {
          if (!input.materialId) {
            throw new Error('Material is required for new material lines');
          }
          await receiveMaterialStock(
            tx,
            input.materialId,
            receiveQty,
            unitCost,
            order.supplier.name
          );
          await tx.purchaseOrderItem.create({
            data: {
              purchaseOrderId: id,
              itemType: 'MATERIAL',
              materialId: input.materialId,
              orderedQty: receiveQty,
              receivedQty: receiveQty,
              unitCost,
              totalCost: receiveQty * unitCost,
            },
          });
        }

        anyReceived = true;
      }

      if (!anyReceived) {
        throw new Error('Enter a receive quantity for at least one line');
      }

      let totalPaid = 0;
      const usedIncomingChequeIds = new Set<string>();

      for (const payment of paymentInputs) {
        const method = normalizeReceivePaymentMethod(payment.method);
        const amount = parseFloat(String(payment.amount));
        if (Number.isNaN(amount) || amount <= 0) continue;

        if (method === 'CHEQUE') {
          const incomingChequeId = payment.incomingChequeId?.trim();
          if (!incomingChequeId) {
            throw new Error('Select a cheque from the cheque register');
          }
          if (usedIncomingChequeIds.has(incomingChequeId)) {
            throw new Error('Each register cheque can only be used once per receive');
          }

          const source = await tx.cheque.findUnique({ where: { id: incomingChequeId } });
          if (!source || source.direction !== 'INCOMING') {
            throw new Error('Selected cheque is not in the register');
          }
          if (source.status === 'PASSED') {
            throw new Error(`Cheque ${source.chequeNumber} was already passed to a supplier`);
          }
          if (!PASSABLE_INCOMING_STATUSES.includes(source.status as (typeof PASSABLE_INCOMING_STATUSES)[number])) {
            throw new Error(`Cheque ${source.chequeNumber} is not available to pass`);
          }
          if (amount > source.amount + 0.01) {
            throw new Error(`Payment exceeds cheque ${source.chequeNumber} amount`);
          }

          usedIncomingChequeIds.add(incomingChequeId);

          await tx.cheque.update({
            where: { id: incomingChequeId },
            data: { status: 'PASSED' },
          });

          await tx.cheque.create({
            data: {
              chequeNumber: source.chequeNumber,
              bankAccountId: source.bankAccountId,
              bankName: source.bankName,
              branchName: source.branchName,
              amount,
              chequeDate: source.chequeDate,
              direction: 'OUTGOING',
              status: 'ISSUED',
              supplierId: order.supplierId,
              sourceChequeId: incomingChequeId,
              notes: `Passed on PO receive · ${order.poNumber}${payment.notes?.trim() ? ` · ${payment.notes.trim()}` : ''}`,
            },
          });

          await createPurchasePaymentInTx(tx, {
            purchaseOrderId: id,
            supplierId: order.supplierId,
            amount,
            paymentMethod: 'CHEQUE',
            chequeNumber: source.chequeNumber,
            bankAccountId: source.bankAccountId,
            chequeDate: source.chequeDate,
            notes: payment.notes?.trim() || `Register cheque ${source.chequeNumber}`,
          });
        } else {
          const cashNote = payment.notes?.trim()
            ? `Supplier payment · PO ${order.poNumber} · ${payment.notes.trim()}`
            : `Supplier payment · PO ${order.poNumber} · ${order.supplier.name}`;
          await deductMainCashForSupplierPaymentInTx(tx, amount, cashNote);
          await createPurchasePaymentInTx(tx, {
            purchaseOrderId: id,
            supplierId: order.supplierId,
            amount,
            paymentMethod: 'CASH',
            notes: payment.notes?.trim() || null,
          });
        }

        totalPaid += amount;
      }

      if (totalPaid > shipmentReceiveValue + 0.01) {
        throw new Error(
          `Payment total (${totalPaid.toFixed(2)}) cannot exceed this shipment value (${shipmentReceiveValue.toFixed(2)})`
        );
      }

      const refreshedItems = await tx.purchaseOrderItem.findMany({
        where: { purchaseOrderId: id },
      });

      const totalAmount = refreshedItems.reduce((sum, line) => sum + line.totalCost, 0);
      const fullyReceived = refreshedItems.every((line) => {
        const lineType = line.itemType === 'MATERIAL' ? 'MATERIAL' : 'PRODUCT';
        return purchaseLineRemaining(line.orderedQty, line.receivedQty, lineType) <= 0;
      });

      await tx.purchaseOrder.update({
        where: { id },
        data: {
          totalAmount,
          status: fullyReceived ? 'RECEIVED' : 'ORDERED',
          receivedDate: fullyReceived ? new Date() : null,
        },
      });
    }, { maxWait: 10_000, timeout: 30_000 });

    const updatedOrder = await db.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: true,
        items: {
          include: PO_ITEM_INCLUDE,
        },
      },
    });

    return NextResponse.json({ success: true, order: updatedOrder });
  } catch (error: unknown) {
    console.error('Failed to receive purchase order', error);
    return NextResponse.json(
      { success: false, error: receiveErrorMessage(error) },
      { status: 500 }
    );
  }
}
