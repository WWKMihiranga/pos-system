import React from 'react';
import { db } from '@/lib/db';
import { ChequesClientPage } from './ChequesClientPage';

export const revalidate = 0;

export default async function ChequesPage() {
  const [cheques, customers, suppliers, bankAccounts] = await Promise.all([
    db.cheque.findMany({
      include: {
        bankAccount: true,
        customer: true,
        supplier: true,
        sourceCheque: {
          select: {
            id: true,
            chequeNumber: true,
            customer: { select: { businessName: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    db.customer.findMany({
      where: { customerType: 'WHOLESALE' },
      orderBy: { businessName: 'asc' },
    }),
    db.supplier.findMany({
      orderBy: { name: 'asc' },
    }),
    db.bankAccount.findMany({
      where: { isActive: true },
      orderBy: [{ bankName: 'asc' }, { label: 'asc' }],
    }),
  ]);

  const initialCheques = cheques.map((cheque) => ({
    id: cheque.id,
    chequeNumber: cheque.chequeNumber,
    bankAccountId: cheque.bankAccountId,
    bankName: cheque.bankName,
    branchName: cheque.branchName,
    amount: cheque.amount,
    chequeDate: cheque.chequeDate.toISOString(),
    direction: cheque.direction,
    status: cheque.status,
    notes: cheque.notes,
    clearedDate: cheque.clearedDate?.toISOString() ?? null,
    customerId: cheque.customerId,
    customer: cheque.customer
      ? {
          id: cheque.customer.id,
          businessName: cheque.customer.businessName,
          name: cheque.customer.name,
        }
      : null,
    supplier: cheque.supplier ? { id: cheque.supplier.id, name: cheque.supplier.name } : null,
    sourceChequeId: cheque.sourceChequeId,
    sourceCheque: cheque.sourceCheque,
    bankAccount: cheque.bankAccount
      ? {
          id: cheque.bankAccount.id,
          label: cheque.bankAccount.label,
          bankName: cheque.bankAccount.bankName,
          accountNumber: cheque.bankAccount.accountNumber,
          branchName: cheque.bankAccount.branchName,
        }
      : null,
  }));

  return (
    <ChequesClientPage
      initialCheques={initialCheques}
      initialBankAccounts={bankAccounts.map((a) => ({
        id: a.id,
        label: a.label,
        bankName: a.bankName,
        accountNumber: a.accountNumber,
        branchName: a.branchName,
      }))}
      customers={customers.map((c) => ({
        id: c.id,
        name: c.businessName || c.name,
      }))}
      suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
    />
  );
}
