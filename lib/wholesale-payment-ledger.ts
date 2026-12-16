import { db } from '@/lib/db';

export type LedgerWholesalePayment = {
  id: string;
  saleId: string | null;
  customerId: string;
  amount: number;
  paymentMethod: string;
  referenceNo: string | null;
  notes: string | null;
  paymentDate: Date;
  invoiceNumber?: string | null;
};

function normalizePaymentDate(value: unknown): Date {
  if (value instanceof Date) return value;
  return new Date(String(value));
}

/** Load customer wholesale payments without relying on optional sale includes. */
export async function listCustomerWholesalePaymentsForLedger(
  customerId: string
): Promise<LedgerWholesalePayment[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const client = db as any;

  let rows: Array<{
    id: string;
    saleId: string | null;
    customerId: string;
    amount: number;
    paymentMethod: string;
    referenceNo: string | null;
    notes: string | null;
    paymentDate: Date | string;
  }> = [];

  if (client.wholesalePayment?.findMany) {
    try {
      rows = await client.wholesalePayment.findMany({
        where: { customerId },
        orderBy: { paymentDate: 'asc' },
      });
    } catch {
      rows = [];
    }
  }

  if (rows.length === 0 && client.$queryRaw) {
    rows = await client.$queryRaw`
      SELECT
        "id",
        "saleId",
        "customerId",
        "amount",
        "paymentMethod",
        "referenceNo",
        "notes",
        "paymentDate"
      FROM "WholesalePayment"
      WHERE "customerId" = ${customerId}
      ORDER BY "paymentDate" ASC
    `;
  }

  const saleIds = [...new Set(rows.map((r) => r.saleId).filter((id): id is string => Boolean(id)))];
  const invoiceBySaleId = new Map<string, string>();

  if (saleIds.length > 0) {
    const sales = await db.sale.findMany({
      where: { id: { in: saleIds } },
      select: { id: true, invoiceNumber: true },
    });
    for (const sale of sales) {
      invoiceBySaleId.set(sale.id, sale.invoiceNumber);
    }
  }

  return rows.map((row) => ({
    id: row.id,
    saleId: row.saleId,
    customerId: row.customerId,
    amount: row.amount,
    paymentMethod: row.paymentMethod,
    referenceNo: row.referenceNo,
    notes: row.notes,
    paymentDate: normalizePaymentDate(row.paymentDate),
    invoiceNumber: row.saleId ? invoiceBySaleId.get(row.saleId) ?? null : null,
  }));
}
