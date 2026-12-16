'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Receipt, Banknote, Wallet, Plus, X, Trash2, CheckCircle } from 'lucide-react';
import { refreshCashDrawerCache } from '@/lib/cash-drawer';
import { getDrawerTotal } from '@/lib/cash-drawer-types';
import { formatCurrency } from '@/lib/pricing-engine';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { ModalFrame } from '@/components/ui/ModalFrame';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { formatDateOnly } from '@/lib/datetime';
import { LedgerDisplayControls } from '@/components/ledger/LedgerDisplayControls';
import {
  filterLedgerByType,
  sortLedgerRows,
  statementLineAmount,
  type LedgerSortOrder,
} from '@/lib/ledger-display';

interface LedgerEntry {
  id: string;
  date: string;
  type: 'RECEIPT' | 'PAYMENT';
  refNo: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

type SupplierPaymentMethod = 'CASH' | 'CHEQUE';

type RegisterChequeOption = {
  id: string;
  chequeNumber: string;
  bankName: string | null;
  amount: number;
  chequeDate: string;
  customerLabel: string | null;
  bankAccountLabel: string | null;
};

type SupplierPaymentDraft = {
  key: string;
  method: SupplierPaymentMethod;
  amount: string;
  incomingChequeId: string;
};

function formatChequeDate(value: string) {
  return new Date(value).toISOString().split('T')[0];
}

function formatRegisterChequeLabel(c: RegisterChequeOption) {
  const date = formatChequeDate(c.chequeDate);
  const bank = c.bankName || c.bankAccountLabel || 'Bank';
  const party = c.customerLabel ? ` · ${c.customerLabel}` : '';
  return `${c.chequeNumber} — ${bank} — ${formatCurrency(c.amount)} — ${date}${party}`;
}

function newSupplierPaymentDraft(
  registerCheques: RegisterChequeOption[],
  method: SupplierPaymentMethod,
  existingLines: SupplierPaymentDraft[] = []
): SupplierPaymentDraft {
  const usedChequeIds = new Set(
    existingLines
      .filter((p) => p.method === 'CHEQUE' && p.incomingChequeId)
      .map((p) => p.incomingChequeId)
  );
  const availableCheque =
    registerCheques.find((c) => !usedChequeIds.has(c.id)) ?? registerCheques[0];
  return {
    key: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    method,
    amount: method === 'CHEQUE' && availableCheque ? String(availableCheque.amount) : '',
    incomingChequeId: method === 'CHEQUE' && availableCheque ? availableCheque.id : '',
  };
}

function applySupplierPaymentMethod(
  draft: SupplierPaymentDraft,
  method: SupplierPaymentMethod,
  registerCheques: RegisterChequeOption[],
  existingLines: SupplierPaymentDraft[] = []
): SupplierPaymentDraft {
  if (method === 'CHEQUE') {
    const usedChequeIds = new Set(
      existingLines
        .filter((p) => p.key !== draft.key && p.method === 'CHEQUE' && p.incomingChequeId)
        .map((p) => p.incomingChequeId)
    );
    const availableCheque =
      registerCheques.find((c) => !usedChequeIds.has(c.id)) ?? registerCheques[0];
    return {
      ...draft,
      method,
      incomingChequeId: availableCheque ? availableCheque.id : '',
      amount: availableCheque ? String(availableCheque.amount) : '',
    };
  }
  return {
    ...draft,
    method,
    incomingChequeId: '',
    amount: method === 'CASH' ? draft.amount : '',
  };
}

export default function SupplierLedgerPage() {
  const params = useParams();
  const supplierId = params?.id as string;

  const [supplier, setSupplier] = useState<{
    id: string;
    name: string;
    contactPerson: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    taxId: string | null;
  } | null>(null);
  const [loadingSupplier, setLoadingSupplier] = useState(true);

  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [ledgerSortOrder, setLedgerSortOrder] = useState<LedgerSortOrder>('newest');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState('ALL');
  const [loadingLedger, setLoadingLedger] = useState(true);
  const [ledgerSummary, setLedgerSummary] = useState({
    totalDebits: 0,
    totalCredits: 0,
    balanceToPay: 0,
  });

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentLines, setPaymentLines] = useState<SupplierPaymentDraft[]>([]);
  const [payReference, setPayReference] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [paymentFormError, setPaymentFormError] = useState<string | null>(null);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentToast, setPaymentToast] = useState<string | null>(null);
  const [registerCheques, setRegisterCheques] = useState<RegisterChequeOption[]>([]);
  const [mainCashBalance, setMainCashBalance] = useState<number | null>(null);

  const loadLedger = async () => {
    setLoadingLedger(true);
    try {
      const res = await fetch(`/api/suppliers/${supplierId}/ledger`);
      const data = await res.json();
      if (data.success) {
        setLedgerEntries(data.entries);
        setLedgerSummary(data.summary);
      }
    } catch (err) {
      console.error('Failed to load supplier ledger', err);
    } finally {
      setLoadingLedger(false);
    }
  };

  const loadRegisterCheques = async () => {
    try {
      const res = await fetch('/api/cheques?direction=INCOMING');
      const data = await res.json();
      if (data.success) {
        const passable = (data.cheques as Array<Record<string, unknown>>).filter((c) =>
          c.status === 'IN_HAND'
        );
        setRegisterCheques(
          passable.map((c) => ({
            id: String(c.id),
            chequeNumber: String(c.chequeNumber),
            bankName: (c.bankName as string | null) ?? null,
            amount: Number(c.amount),
            chequeDate: String(c.chequeDate),
            customerLabel:
              (c.customer as { businessName?: string; name?: string } | null)?.businessName ||
              (c.customer as { name?: string } | null)?.name ||
              null,
            bankAccountLabel:
              (c.bankAccount as { label?: string } | null)?.label ?? null,
          }))
        );
      }
    } catch (err) {
      console.error('Failed to load cheque register', err);
    }
  };

  const loadMainCashBalance = async () => {
    try {
      const res = await fetch('/api/cash-drawer', { cache: 'no-store' });
      const data = await res.json();
      if (data.success && data.trays?.MAIN) {
        setMainCashBalance(getDrawerTotal(data.trays.MAIN));
      } else {
        setMainCashBalance(null);
      }
    } catch {
      setMainCashBalance(null);
    }
  };

  const openPaymentModal = () => {
    setPaymentLines([]);
    setPayReference('');
    setPayNotes('');
    setPaymentFormError(null);
    setShowPaymentModal(true);
    void loadRegisterCheques();
    void loadMainCashBalance();
  };

  const paymentTotal = paymentLines.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
  const cashPaymentTotal = paymentLines.reduce(
    (sum, p) => (p.method === 'CASH' ? sum + (parseFloat(p.amount) || 0) : sum),
    0
  );
  const cashExceedsMain =
    mainCashBalance != null && cashPaymentTotal > mainCashBalance + 0.01;

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentFormError(null);

    const payload = paymentLines
      .map((p) => ({
        method: p.method,
        amount: parseFloat(p.amount) || 0,
        incomingChequeId: p.method === 'CHEQUE' ? p.incomingChequeId : undefined,
      }))
      .filter((p) => p.amount > 0);

    if (payload.length === 0) {
      setPaymentFormError('Add at least one payment line with an amount.');
      return;
    }

    for (const p of payload) {
      if (p.method === 'CHEQUE' && !p.incomingChequeId) {
        setPaymentFormError('Select a cheque from the register for each cheque payment.');
        return;
      }
    }

    const cashTotal = payload.filter((p) => p.method === 'CASH').reduce((sum, p) => sum + p.amount, 0);
    if (cashTotal > 0 && mainCashBalance != null && cashTotal > mainCashBalance + 0.01) {
      setPaymentFormError(
        `Cash payment (${formatCurrency(cashTotal)}) exceeds Main Cash available (${formatCurrency(mainCashBalance)}). Add cash under Settings → Main Cash first.`
      );
      return;
    }

    setSubmittingPayment(true);
    try {
      const res = await fetch(`/api/suppliers/${supplierId}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payments: payload,
          referenceNo: payReference.trim() || undefined,
          notes: payNotes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to record payment');
      }

      const usedChequeIds = new Set(
        payload.filter((p) => p.method === 'CHEQUE' && p.incomingChequeId).map((p) => p.incomingChequeId!)
      );
      if (usedChequeIds.size > 0) {
        setRegisterCheques((prev) => prev.filter((c) => !usedChequeIds.has(c.id)));
      }

      if (payload.some((p) => p.method === 'CASH')) {
        void refreshCashDrawerCache();
      }
      setShowPaymentModal(false);
      setPaymentToast(`Payment recorded: ${formatCurrency(data.totalAmount as number)}`);
      setTimeout(() => setPaymentToast(null), 4000);
      await loadLedger();
    } catch (err: unknown) {
      setPaymentFormError(err instanceof Error ? err.message : 'Could not record payment.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  useEffect(() => {
    const loadSupplier = async () => {
      try {
        const res = await fetch(`/api/suppliers/${supplierId}`);
        const data = await res.json();
        if (data.success) {
          setSupplier(data.supplier);
        }
      } catch (err) {
        console.error('Failed to load supplier', err);
      } finally {
        setLoadingSupplier(false);
      }
    };
    loadSupplier();
    loadLedger();
  }, [supplierId]);

  const displayedLedgerEntries = useMemo(() => {
    const filtered = filterLedgerByType(ledgerEntries, ledgerTypeFilter);
    return sortLedgerRows(filtered, ledgerSortOrder, {
      date: (entry) => entry.date,
      amount: statementLineAmount,
    });
  }, [ledgerEntries, ledgerSortOrder, ledgerTypeFilter]);

  const {
    paginatedItems: paginatedLedgerEntries,
    currentPage,
    totalPages,
    pageSize,
    totalItems,
    startIndex,
    endIndex,
    setCurrentPage,
    setPageSize,
    goToNextPage,
    goToPrevPage,
    goToFirstPage,
    goToLastPage,
    hasNextPage,
    hasPrevPage,
  } = usePagination(displayedLedgerEntries, { initialPageSize: 15 });

  if (loadingSupplier) {
    return <div className="p-6 text-sm text-text-secondary">Loading supplier account…</div>;
  }

  if (!supplier) {
    return <div className="p-6 text-sm text-text-secondary">Supplier not found.</div>;
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <Link
          href="/purchasing/suppliers"
          className="text-xs text-text-secondary hover:text-text-primary flex items-center gap-1"
        >
          <ArrowLeft className="w-4 h-4" /> Back to suppliers
        </Link>
        <PageHeader
          title={supplier.name}
          subtitle={`Supplier ledger & payables${supplier.contactPerson ? ` · ${supplier.contactPerson}` : ''}`}
          actions={
            <Button size="sm" onClick={openPaymentModal}>
              <Plus className="w-4 h-4" />
              Add payment
            </Button>
          }
        />
      </div>

      {paymentToast && (
        <div className="bg-surface border border-border border-l-[3px] border-l-ok text-text-primary text-xs font-semibold px-4 py-3 rounded-md flex items-center gap-2 [&>svg]:text-ok">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{paymentToast}</span>
        </div>
      )}

      {showPaymentModal && (
        <ModalFrame
          title="Pay supplier"
          onClose={() => {
            setShowPaymentModal(false);
            setPaymentFormError(null);
          }}
          className="md:max-w-lg"
        >
          <div className="p-4 md:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-text-primary">Pay supplier</h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  Record cash or pass a register cheque to {supplier.name}. Amount
                  owed: {formatCurrency(ledgerSummary.balanceToPay)}. Cash is deducted from{' '}
                  <span className="font-medium text-text-primary">Main Cash</span>
                  {mainCashBalance != null && (
                    <>
                      {' '}
                      (available:{' '}
                      <span className="tabular-nums font-medium">
                        {formatCurrency(mainCashBalance)}
                      </span>
                      )
                    </>
                  )}
                  .
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPaymentModal(false);
                  setPaymentFormError(null);
                }}
                className="text-text-tertiary hover:text-text-primary shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form noValidate onSubmit={handleRecordPayment} className="space-y-4 text-sm">
              {paymentFormError && (
                <div
                  className="bg-danger-soft border border-danger-soft-border text-danger text-xs font-semibold px-3 py-2.5 rounded-sm"
                  role="alert"
                >
                  {paymentFormError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Reference (optional)</label>
                  <Input aria-label="Reference (optional)"
                    value={payReference}
                    onChange={(e) => setPayReference(e.target.value)}
                    placeholder="Transfer ref, receipt #…"
                  />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Notes (optional)</label>
                  <Input aria-label="Notes (optional)"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    placeholder="Internal note"
                  />
                </div>
              </div>

              <div className="space-y-3 border-t border-border pt-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs text-text-secondary">Payment lines</p>
                  <div className="flex gap-1.5 flex-wrap">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setPaymentLines((prev) => [
                          ...prev,
                          newSupplierPaymentDraft(registerCheques, 'CASH', prev),
                        ])
                      }
                    >
                      <Plus className="w-3.5 h-3.5" /> Cash
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setPaymentLines((prev) => [
                          ...prev,
                          newSupplierPaymentDraft(registerCheques, 'CHEQUE', prev),
                        ])
                      }
                      disabled={registerCheques.length === 0}
                    >
                      <Plus className="w-3.5 h-3.5" /> Cheque
                    </Button>
                  </div>
                </div>

                {paymentLines.length === 0 ? (
                  <p className="text-xs text-text-tertiary border border-dashed border-border rounded-sm p-3">
                    Add cash or cheque to record a payment.
                  </p>
                ) : (
                  paymentLines.map((payment) => {
                    const selectedCheque =
                      payment.method === 'CHEQUE' && payment.incomingChequeId
                        ? registerCheques.find((c) => c.id === payment.incomingChequeId)
                        : undefined;

                    return (
                      <div
                        key={payment.key}
                        className="border border-border rounded-sm p-3 space-y-2 bg-canvas/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Select aria-label="Payment method"
                            value={payment.method}
                            onChange={(e) =>
                              setPaymentLines((prev) =>
                                prev.map((p) =>
                                  p.key === payment.key
                                    ? applySupplierPaymentMethod(
                                        p,
                                        e.target.value as SupplierPaymentMethod,
                                        registerCheques,
                                        prev
                                      )
                                    : p
                                )
                              )
                            }
                            className="text-xs w-36"
                          >
                            <option value="CASH">Cash</option>
                            <option value="CHEQUE">Cheque</option>
                          </Select>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setPaymentLines((prev) => prev.filter((p) => p.key !== payment.key))
                            }
                          >
                            <Trash2 className="w-4 h-4 text-danger" />
                          </Button>
                        </div>
                        {payment.method === 'CASH' ? (
                          <div>
                            <label className="text-3xs text-text-tertiary block mb-1">
                              Amount (Rs.)
                            </label>
                            <Input aria-label="Amount (Rs.)"
                              type="number"
                              min={0}
                              step="0.01"
                              value={payment.amount}
                              onChange={(e) =>
                                setPaymentLines((prev) =>
                                  prev.map((p) =>
                                    p.key === payment.key ? { ...p, amount: e.target.value } : p
                                  )
                                )
                              }
                            />
                          </div>
                        ) : (
                          <div>
                            <label className="text-3xs text-text-tertiary block mb-1">
                              Cheque from register *
                            </label>
                            {registerCheques.length === 0 ? (
                              <p className="text-2xs text-text-secondary">
                                No cheques in hand in the register.
                              </p>
                            ) : (
                              <Select aria-label="Customer cheque"
                                value={payment.incomingChequeId}
                                onChange={(e) => {
                                  const selected = registerCheques.find(
                                    (c) => c.id === e.target.value
                                  );
                                  setPaymentLines((prev) =>
                                    prev.map((p) =>
                                      p.key === payment.key
                                        ? {
                                            ...p,
                                            incomingChequeId: e.target.value,
                                            amount: selected ? String(selected.amount) : '',
                                          }
                                        : p
                                    )
                                  );
                                }}
                              >
                                <option value="">Select cheque…</option>
                                {registerCheques
                                  .filter(
                                    (c) =>
                                      c.id === payment.incomingChequeId ||
                                      !paymentLines.some(
                                        (p) =>
                                          p.key !== payment.key &&
                                          p.method === 'CHEQUE' &&
                                          p.incomingChequeId === c.id
                                      )
                                  )
                                  .map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {formatRegisterChequeLabel(c)}
                                    </option>
                                  ))}
                              </Select>
                            )}
                            {selectedCheque && (
                              <p className="text-2xs text-text-primary mt-2 tabular-nums">
                                Payment amount:{' '}
                                <span className="font-semibold">
                                  {formatCurrency(selectedCheque.amount)}
                                </span>{' '}
                                <span className="text-text-tertiary">(full cheque value)</span>
                              </p>
                            )}
                            <p className="text-3xs text-text-tertiary mt-1">
                              Passes this register cheque to the supplier (status → Passed).
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {paymentLines.length > 0 && (
                  <p className="text-xs text-right text-text-secondary tabular-nums">
                    Paying now:{' '}
                    <span className="font-semibold text-text-primary">
                      {formatCurrency(paymentTotal)}
                    </span>
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setShowPaymentModal(false);
                    setPaymentFormError(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={submittingPayment || paymentLines.length === 0 || cashExceedsMain}
                >
                  {submittingPayment ? 'Saving…' : 'Record payment'}
                </Button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label="Total received (goods)"
          value={formatCurrency(ledgerSummary.totalDebits)}
          subValue="Value of stock received from this supplier"
          icon={Receipt}
          tone="danger"
        />
        <StatCard
          label="Total paid"
          value={formatCurrency(ledgerSummary.totalCredits)}
          subValue="Cash, cheques & PO receive payments"
          icon={Banknote}
          tone="success"
        />
        <StatCard
          label="Amount to pay"
          value={formatCurrency(ledgerSummary.balanceToPay)}
          subValue="Net balance owed to supplier"
          icon={Wallet}
        />
      </div>

      <Card className="overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-sm text-text-primary flex items-center gap-2">
            <Receipt className="w-4 h-4 text-text-secondary" /> Supplier ledger
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <LedgerDisplayControls
              sortOrder={ledgerSortOrder}
              onSortOrderChange={setLedgerSortOrder}
              typeFilter={ledgerTypeFilter}
              onTypeFilterChange={setLedgerTypeFilter}
              typeOptions={[
                { value: 'ALL', label: 'All types' },
                { value: 'RECEIPT', label: 'Goods received' },
                { value: 'PAYMENT', label: 'Payments' },
              ]}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table w-full text-sm text-left">
            <thead className="bg-canvas text-text-secondary text-xs border-b border-border">
              <tr>
                <th className="py-2.5 px-4 font-medium">Date</th>
                <th className="py-2.5 px-4 font-medium">Type</th>
                <th className="py-2.5 px-4 font-medium">Ref #</th>
                <th className="py-2.5 px-4 font-medium">Description</th>
                <th className="py-2.5 px-4 font-medium text-right">Debit (received)</th>
                <th className="py-2.5 px-4 font-medium text-right">Credit (paid)</th>
                <th className="py-2.5 px-4 font-medium text-right">Balance to pay</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loadingLedger ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-text-secondary">
                    Loading transactions…
                  </td>
                </tr>
              ) : displayedLedgerEntries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-text-secondary">
                    {ledgerEntries.length === 0
                      ? 'No receipts or payments recorded yet.'
                      : 'No transactions match the selected filters.'}
                  </td>
                </tr>
              ) : (
                paginatedLedgerEntries.map((l) => (
                  <tr key={l.id} className="hover:bg-surface-hover transition-colors">
                    <td data-label="Date" className="py-2.5 px-4 text-text-secondary whitespace-nowrap">
                      {formatDateOnly(l.date)}
                    </td>
                    <td data-label="Type" className="py-2.5 px-4">
                      <Badge variant={l.type === 'RECEIPT' ? 'neutral' : 'success'}>{l.type}</Badge>
                    </td>
                    <td data-label="Ref #" className="py-2.5 px-4 font-mono text-text-primary">{l.refNo}</td>
                    <td data-label="Description" className="py-2.5 px-4 text-text-primary">{l.description}</td>
                    <td data-label="Debit (received)" className="py-2.5 px-4 text-right tabular-nums text-danger">
                      {l.debit > 0 ? formatCurrency(l.debit) : '—'}
                    </td>
                    <td data-label="Credit (paid)" className="py-2.5 px-4 text-right tabular-nums text-success">
                      {l.credit > 0 ? formatCurrency(l.credit) : '—'}
                    </td>
                    <td data-label="Balance to pay" className="py-2.5 px-4 text-right tabular-nums font-semibold text-text-primary">
                      {formatCurrency(l.balance)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {!loadingLedger && ledgerEntries.length > 0 && (
              <tfoot className="bg-canvas border-t border-border text-xs font-semibold">
                <tr>
                  <td colSpan={4} className="py-3 px-4 text-text-secondary text-right">
                    Totals
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-danger">
                    {formatCurrency(ledgerSummary.totalDebits)}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-success">
                    {formatCurrency(ledgerSummary.totalCredits)}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-text-primary">
                    {formatCurrency(ledgerSummary.balanceToPay)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {!loadingLedger && displayedLedgerEntries.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={totalItems}
            startIndex={startIndex}
            endIndex={endIndex}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            onNextPage={goToNextPage}
            onPrevPage={goToPrevPage}
            onFirstPage={goToFirstPage}
            onLastPage={goToLastPage}
            hasNextPage={hasNextPage}
            hasPrevPage={hasPrevPage}
            itemLabel="transactions"
          />
        )}
      </Card>
    </div>
  );
}
