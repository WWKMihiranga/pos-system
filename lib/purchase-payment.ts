import { randomUUID } from 'crypto';

export type PurchasePaymentCreateInput = {
  purchaseOrderId?: string | null;
  supplierId: string;
  amount: number;
  paymentMethod: string;
  chequeNumber?: string | null;
  bankAccountId?: string | null;
  chequeDate?: Date | null;
  notes?: string | null;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TxClient = any;

async function insertPurchasePaymentRaw(tx: TxClient, data: PurchasePaymentCreateInput) {
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const chequeDate = data.chequeDate ? new Date(data.chequeDate).toISOString() : null;
  const purchaseOrderId = data.purchaseOrderId?.trim() || null;

  await tx.$executeRaw`
    INSERT INTO "PurchasePayment" (
      "id",
      "purchaseOrderId",
      "supplierId",
      "amount",
      "paymentMethod",
      "chequeNumber",
      "bankAccountId",
      "chequeDate",
      "notes",
      "createdAt"
    ) VALUES (
      ${id},
      ${purchaseOrderId},
      ${data.supplierId},
      ${data.amount},
      ${data.paymentMethod},
      ${data.chequeNumber ?? null},
      ${data.bankAccountId ?? null},
      ${chequeDate}::timestamp,
      ${data.notes ?? null},
      ${createdAt}::timestamp
    )
  `;

  return { id, ...data, purchaseOrderId, createdAt: new Date(createdAt) };
}

/** Works even when Prisma client was not regenerated after adding PurchasePayment. */
export async function createPurchasePaymentInTx(tx: TxClient, data: PurchasePaymentCreateInput) {
  const purchaseOrderId = data.purchaseOrderId?.trim() || null;

  if (tx.purchasePayment?.create) {
    try {
      return await tx.purchasePayment.create({
        data: {
          purchaseOrderId,
          supplierId: data.supplierId,
          amount: data.amount,
          paymentMethod: data.paymentMethod,
          chequeNumber: data.chequeNumber ?? null,
          bankAccountId: data.bankAccountId ?? null,
          chequeDate: data.chequeDate ? new Date(data.chequeDate) : null,
          notes: data.notes ?? null,
        },
      });
    } catch {
      // Fallback to raw SQL if create fails
    }
  }

  return insertPurchasePaymentRaw(tx, { ...data, purchaseOrderId });
}
