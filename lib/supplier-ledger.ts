export type SupplierLedgerEntry = {
  id: string;
  date: string;
  type: 'RECEIPT' | 'PAYMENT';
  refNo: string;
  description: string;
  debit: number;
  credit: number;
};

type PoInput = {
  id: string;
  poNumber: string;
  receivedDate: Date | null;
  updatedAt: Date;
  createdAt: Date;
  items: Array<{ receivedQty: number; unitCost: number }>;
};

type PaymentInput = {
  id: string;
  amount: number;
  paymentMethod: string;
  chequeNumber: string | null;
  notes: string | null;
  createdAt: Date;
  purchaseOrder: { poNumber: string } | null;
};

type ChequeInput = {
  id: string;
  chequeNumber: string;
  amount: number;
  bankName: string | null;
  createdAt: Date;
  chequeDate: Date;
  status: string;
};

export function poReceivedValue(items: Array<{ receivedQty: number; unitCost: number }>) {
  return items.reduce((sum, line) => sum + line.receivedQty * line.unitCost, 0);
}

export function buildSupplierLedger(input: {
  purchaseOrders: PoInput[];
  purchasePayments: PaymentInput[];
  outgoingCheques: ChequeInput[];
}): {
  entries: Array<SupplierLedgerEntry & { balance: number }>;
  summary: { totalDebits: number; totalCredits: number; balanceToPay: number };
} {
  const rawEntries: Array<SupplierLedgerEntry & { sortAt: number }> = [];

  for (const po of input.purchaseOrders) {
    const receivedValue = poReceivedValue(po.items);
    if (receivedValue <= 0.0001) continue;

    const lineCount = po.items.filter((i) => i.receivedQty > 0).length;
    rawEntries.push({
      id: `po-${po.id}`,
      date: (po.receivedDate ?? po.updatedAt).toISOString(),
      type: 'RECEIPT',
      refNo: po.poNumber,
      description:
        lineCount === 1 ? 'Goods received on purchase order' : `Goods received · ${lineCount} lines`,
      debit: receivedValue,
      credit: 0,
      sortAt: (po.receivedDate ?? po.updatedAt).getTime(),
    });
  }

  for (const payment of input.purchasePayments) {
    const methodLabel =
      payment.paymentMethod === 'CHEQUE'
        ? 'Cheque'
        : payment.paymentMethod === 'CASH'
        ? 'Cash'
        : payment.paymentMethod.replace(/_/g, ' ');

    const poRef = payment.purchaseOrder?.poNumber;
    rawEntries.push({
      id: `pay-${payment.id}`,
      date: payment.createdAt.toISOString(),
      type: 'PAYMENT',
      refNo: payment.chequeNumber || poRef || 'PAYMENT',
      description: poRef
        ? `${methodLabel} payment · ${poRef}${payment.notes ? ` · ${payment.notes}` : ''}`
        : `${methodLabel} payment on account${payment.notes ? ` · ${payment.notes}` : ''}`,
      debit: 0,
      credit: payment.amount,
      sortAt: payment.createdAt.getTime(),
    });
  }

  const paidChequeNumbers = new Set(
    input.purchasePayments
      .filter((p) => p.paymentMethod === 'CHEQUE' && p.chequeNumber)
      .map((p) => p.chequeNumber as string)
  );

  for (const cheque of input.outgoingCheques) {
    if (cheque.status === 'CANCELLED') continue;
    if (paidChequeNumbers.has(cheque.chequeNumber)) continue;

    rawEntries.push({
      id: `chq-${cheque.id}`,
      date: cheque.chequeDate.toISOString(),
      type: 'PAYMENT',
      refNo: cheque.chequeNumber,
      description: `Party cheque issued${cheque.bankName ? ` · ${cheque.bankName}` : ''}`,
      debit: 0,
      credit: cheque.amount,
      sortAt: cheque.chequeDate.getTime(),
    });
  }

  rawEntries.sort((a, b) => a.sortAt - b.sortAt || a.refNo.localeCompare(b.refNo));

  let runningBalance = 0;
  const entries = rawEntries.map(({ sortAt: _sortAt, ...entry }) => {
    runningBalance += entry.debit - entry.credit;
    return { ...entry, balance: runningBalance };
  });

  const totalDebits = rawEntries.reduce((sum, e) => sum + e.debit, 0);
  const totalCredits = rawEntries.reduce((sum, e) => sum + e.credit, 0);

  return {
    entries,
    summary: {
      totalDebits,
      totalCredits,
      balanceToPay: totalDebits - totalCredits,
    },
  };
}
