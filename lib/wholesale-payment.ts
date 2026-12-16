import { randomUUID } from 'crypto';

export type WholesalePaymentCreateInput = {
  customerId: string;
  saleId?: string | null;
  userId?: string | null;
  amount: number;
  paymentMethod: string;
  referenceNo?: string | null;
  notes?: string | null;
  paymentDate?: Date;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TxClient = any;

/**
 * Creates a wholesale payment row. Uses raw SQL when saleId is omitted so on-account
 * payments work even if the dev Prisma client was not regenerated after saleId became optional.
 */
export async function createWholesalePaymentInTx(tx: TxClient, input: WholesalePaymentCreateInput) {
  const paymentDate = input.paymentDate ?? new Date();
  const data = {
    customerId: input.customerId,
    saleId: input.saleId ?? null,
    userId: input.userId ?? null,
    amount: input.amount,
    paymentMethod: input.paymentMethod,
    referenceNo: input.referenceNo ?? null,
    notes: input.notes ?? null,
    paymentDate,
  };

  if (data.saleId) {
    return tx.wholesalePayment.create({
      data: {
        customerId: data.customerId,
        saleId: data.saleId,
        userId: data.userId,
        amount: data.amount,
        paymentMethod: data.paymentMethod,
        referenceNo: data.referenceNo,
        notes: data.notes,
        paymentDate: data.paymentDate,
      },
    });
  }

  const id = randomUUID();
  const paymentDateIso = data.paymentDate.toISOString();
  const createdAt = new Date().toISOString();

  await tx.$executeRaw`
    INSERT INTO "WholesalePayment" (
      "id",
      "saleId",
      "customerId",
      "userId",
      "amount",
      "paymentMethod",
      "referenceNo",
      "notes",
      "paymentDate",
      "createdAt"
    ) VALUES (
      ${id},
      NULL,
      ${data.customerId},
      ${data.userId},
      ${data.amount},
      ${data.paymentMethod},
      ${data.referenceNo},
      ${data.notes},
      ${paymentDateIso}::timestamp,
      ${createdAt}::timestamp
    )
  `;

  return {
    id,
    ...data,
    createdAt: new Date(createdAt),
  };
}
