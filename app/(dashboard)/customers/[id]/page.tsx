'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Receipt,
  CheckCircle,
  Wallet,
  Banknote,
  FileCheck,
  Percent,
  X,
  Plus,
  Edit,
  Trash2,
  Printer,
  Eye,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  DealerAccountModal,
  type WholesaleDealerRecord,
} from '@/components/customers/DealerAccountModal';
import { A4Invoice, type A4InvoiceProps } from '@/components/print/A4Invoice';
import { mapSaleToA4Invoice } from '@/lib/map-sale-for-print';
import { SaleInvoiceViewModal } from '@/components/sales/SaleInvoiceViewModal';
import { Input, Select } from '@/components/ui/Input';
import { ChequeBankNameFields } from '@/components/cheques/ChequeBankNameFields';
import { resolveChequeBankName } from '@/lib/cheque-banks';
import { formatCurrency } from '@/lib/pricing-engine';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { useAppRole } from '@/hooks/use-app-role';
import { hasPermission } from '@/lib/permissions';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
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
import {
  ON_ACCOUNT_PAYMENT_METHODS,
  formatPaymentBreakdown,
  sumPaymentLines,
  type OnAccountPaymentMethod,
} from '@/lib/sale-payment-lines';
import type { SalePaymentLine } from '@/types';
import { cn } from '@/lib/utils';

import { toast } from '@/lib/toast';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ModalFrame } from '@/components/ui/ModalFrame';
const ON_ACCOUNT_METHOD_META: Record<
  OnAccountPaymentMethod,
  { label: string; icon: typeof Banknote }
> = {
  CASH: { label: 'Cash', icon: Banknote },
  CHEQUE: { label: 'Cheque', icon: FileCheck },
};

function emptyOnAccountAmounts(): Record<OnAccountPaymentMethod, number> {
  return Object.fromEntries(ON_ACCOUNT_PAYMENT_METHODS.map((m) => [m, 0])) as Record<
    OnAccountPaymentMethod,
    number
  >;
}

function emptyEnabledOnAccountMethods(): Record<OnAccountPaymentMethod, boolean> {
  return Object.fromEntries(ON_ACCOUNT_PAYMENT_METHODS.map((m) => [m, false])) as Record<
    OnAccountPaymentMethod,
    boolean
  >;
}

interface OpenInvoiceItem {
  id: string;
  invoiceNumber: string;
  createdAt: string;
  dueDate: string | null;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  remainingAmount: number;
  status: string;
}

interface LedgerEntry {
  id: string;
  date: string;
  type: 'INVOICE' | 'PAYMENT';
  refNo: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  saleId?: string;
  paymentId?: string;
}

export default function CustomerLedgerPage() {
  const router = useRouter();
  const confirmAction = useConfirm();
  const params = useParams();
  const idParam = params?.id;
  const customerId =
    typeof idParam === 'string' ? idParam : Array.isArray(idParam) ? (idParam[0] ?? '') : '';
  const { role, isLoading: roleLoading } = useAppRole();
  const showCreditAdmin = role ? hasPermission(role, 'canManageCreditLimits') : false;
  const canManageDealers = role ? hasPermission(role, 'canManageCustomers') : false;
  const canDeleteDealer = role === 'SUPER_ADMIN';

  const [customer, setCustomer] = useState<WholesaleDealerRecord | null>(null);
  const [showEditDealerModal, setShowEditDealerModal] = useState(false);
  const [deletingDealer, setDeletingDealer] = useState(false);
  const [loadingCustomer, setLoadingCustomer] = useState(true);
  const [discountPercent, setDiscountPercent] = useState('0');
  const [savingDiscount, setSavingDiscount] = useState(false);
  const [discountToast, setDiscountToast] = useState<string | null>(null);

  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [ledgerSortOrder, setLedgerSortOrder] = useState<LedgerSortOrder>('newest');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState('ALL');
  const [loadingLedger, setLoadingLedger] = useState(true);
  const [ledgerSummary, setLedgerSummary] = useState({
    totalDebits: 0,
    totalCredits: 0,
    balanceOwed: 0,
    prepaidCredit: 0,
    accountBalance: 0,
  });
  const [openInvoices, setOpenInvoices] = useState<OpenInvoiceItem[]>([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [enabledPayMethods, setEnabledPayMethods] = useState(emptyEnabledOnAccountMethods);
  const [payAmounts, setPayAmounts] = useState(emptyOnAccountAmounts);
  const [payReference, setPayReference] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payChequeNumber, setPayChequeNumber] = useState('');
  const [payChequeDate, setPayChequeDate] = useState(new Date().toISOString().split('T')[0]);
  const [payBankSelect, setPayBankSelect] = useState('');
  const [payBankCustom, setPayBankCustom] = useState('');
  const [payBranchName, setPayBranchName] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentToast, setPaymentToast] = useState<string | null>(null);
  const [paymentFormError, setPaymentFormError] = useState<string | null>(null);
  const [discountError, setDiscountError] = useState<string | null>(null);

  const [printInvoice, setPrintInvoice] = useState<A4InvoiceProps['sale'] | null>(null);
  const [viewSale, setViewSale] = useState<any | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const loadLedger = async () => {
    setLoadingLedger(true);
    try {
      const res = await fetch(`/api/customers/${customerId}/ledger`);
      const data = await res.json();
      if (data.success) {
        setLedgerEntries(data.entries);
        setLedgerSummary(data.summary);
        if (Array.isArray(data.openInvoices)) {
          setOpenInvoices(data.openInvoices);
        }
      }
    } catch (err) {
      console.error('Failed to load ledger', err);
    } finally {
      setLoadingLedger(false);
    }
  };

  useEffect(() => {
    if (!customerId) {
      setLoadingCustomer(false);
      setLoadingLedger(false);
      return;
    }

    const loadCustomer = async () => {
      try {
        const res = await fetch(`/api/customers/${customerId}`);
        const data = await res.json();
        if (data.success) {
          setCustomer(data.customer);
          setDiscountPercent(String(data.customer.wholesaleDiscountPercent ?? 0));
        }
      } catch (err) {
        console.error('Failed to load customer', err);
      } finally {
        setLoadingCustomer(false);
      }
    };
    loadCustomer();
    loadLedger();
  }, [customerId]);

  const resolvedPayBankName = resolveChequeBankName(payBankSelect, payBankCustom);

  useEffect(() => {
    if (!printInvoice) return;
    const onAfterPrint = () => setPrintInvoice(null);
    window.addEventListener('afterprint', onAfterPrint);
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => window.print());
    });
    return () => {
      window.removeEventListener('afterprint', onAfterPrint);
      window.cancelAnimationFrame(frame);
    };
  }, [printInvoice]);

  const resetPaymentForm = () => {
    setEnabledPayMethods(emptyEnabledOnAccountMethods());
    setPayAmounts(emptyOnAccountAmounts());
    setPayReference('');
    setPayNotes('');
    setPayChequeNumber('');
    setPayChequeDate(new Date().toISOString().split('T')[0]);
    setPayBankSelect('');
    setPayBankCustom('');
    setPayBranchName('');
    setSelectedInvoiceId('');
  };

  const setPayMethodAmount = (method: OnAccountPaymentMethod, value: number) => {
    setPayAmounts((prev) => ({ ...prev, [method]: Math.max(0, value) }));
  };

  const togglePayMethod = (method: OnAccountPaymentMethod, enabled: boolean) => {
    setEnabledPayMethods((prev) => ({ ...prev, [method]: enabled }));
    if (!enabled) {
      setPayMethodAmount(method, 0);
      if (method === 'CHEQUE') {
        setPayChequeNumber('');
        setPayBankSelect('');
        setPayBankCustom('');
        setPayBranchName('');
        setPayChequeDate(new Date().toISOString().split('T')[0]);
      }
    }
  };

  const buildPaymentLines = (): SalePaymentLine[] => {
    return ON_ACCOUNT_PAYMENT_METHODS.filter((method) => enabledPayMethods[method])
      .map((method) => {
        const amount = Math.max(0, payAmounts[method] || 0);
        if (method !== 'CHEQUE' || amount <= 0) {
          return { paymentMethod: method, amount };
        }
        return {
          paymentMethod: method,
          amount,
          chequeNumber: payChequeNumber.trim(),
          chequeDate: payChequeDate,
          bankName: resolvedPayBankName || undefined,
          branchName: payBranchName.trim() || undefined,
        };
      })
      .filter((line) => line.amount > 0);
  };

  const openPaymentModal = (preselectedInvoiceId?: string) => {
    resetPaymentForm();
    setPaymentFormError(null);
    const targetInvId = preselectedInvoiceId || '';
    setSelectedInvoiceId(targetInvId);
    if (targetInvId) {
      const inv = openInvoices.find((i) => i.id === targetInvId);
      if (inv) {
        setEnabledPayMethods({ CASH: true, CHEQUE: false });
        setPayAmounts({ CASH: inv.remainingAmount, CHEQUE: 0 });
      }
    }
    setShowPaymentModal(true);
  };

  const handlePrintInvoice = async (saleId: string) => {
    setActionLoadingId(saleId);
    try {
      const res = await fetch(`/api/sales/${saleId}`);
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to load invoice');
      }
      setPrintInvoice(mapSaleToA4Invoice(data.sale));
    } catch (err: any) {
      toast.error(err.message || 'Could not load invoice for printing');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleViewInvoice = async (saleId: string) => {
    setActionLoadingId(saleId);
    try {
      const res = await fetch(`/api/sales/${saleId}`);
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to load invoice');
      }
      setViewSale(data.sale);
    } catch (err: any) {
      toast.error(err.message || 'Could not load invoice');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;

    setPaymentFormError(null);

    const paymentLines = buildPaymentLines();
    const totalAmount = sumPaymentLines(paymentLines);
    if (totalAmount <= 0) {
      setPaymentFormError('Enable at least one payment method and enter an amount.');
      return;
    }

    if (selectedInvoiceId) {
      const targetInv = openInvoices.find((i) => i.id === selectedInvoiceId);
      if (targetInv && totalAmount > targetInv.remainingAmount + 0.01) {
        setPaymentFormError(
          `Payment (${formatCurrency(totalAmount)}) exceeds invoice balance due (${formatCurrency(targetInv.remainingAmount)}).`
        );
        return;
      }
    }

    const chequeLine = paymentLines.find((line) => line.paymentMethod === 'CHEQUE');
    if (chequeLine) {
      if (!chequeLine.chequeNumber?.trim()) {
        setPaymentFormError('Cheque number is required.');
        return;
      }
      if (!chequeLine.chequeDate) {
        setPaymentFormError('Cheque date is required.');
        return;
      }
      if (!chequeLine.bankName) {
        setPaymentFormError('Select the cheque bank.');
        return;
      }
    }

    setSubmittingPayment(true);
    try {
      const res = await fetch(`/api/customers/${customer.id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          saleId: selectedInvoiceId || undefined,
          paymentLines,
          referenceNo: payReference,
          notes: payNotes || (selectedInvoiceId ? 'Invoice payment' : 'Customer payment on account'),
        }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to record payment');
      }

      const bal = data.customer.currentBalance as number;
      const recordedTotal = (data.totalAmount as number) ?? totalAmount;
      setCustomer((prev) => (prev ? { ...prev, currentBalance: bal } : prev));
      setShowPaymentModal(false);
      setPaymentToast(`Payment recorded: ${formatCurrency(recordedTotal)}`);
      setTimeout(() => setPaymentToast(null), 4000);
      await loadLedger();

      const methodLabel =
        paymentLines.length > 1 ? 'SPLIT' : paymentLines[0].paymentMethod;

      if (data.sale) {
        const mapped = mapSaleToA4Invoice(data.sale);
        mapped.receivedCash = payAmounts['CASH'] || 0;
        mapped.receivedCheque = payAmounts['CHEQUE'] || 0;
        setPrintInvoice(mapped);
      } else {
        setPrintInvoice({
          invoiceNumber: data.payment.referenceNo || `PAY-${data.payment.id.slice(0, 8).toUpperCase()}`,
          saleType: 'PAYMENT_RECEIPT',
          documentTitle: 'Payment Receipt',
          createdAt: data.payment.paymentDate,
          customer: {
            name: customer.name,
            businessName: customer.businessName,
            contactPerson: customer.contactPerson,
            phone: customer.phone,
            address: customer.address,
            taxId: (customer as any).taxId,
            currentBalance: bal,
          },
          items: paymentLines.map((line) => ({
            productName:
              line.paymentMethod === 'CHEQUE'
                ? `Cheque Payment (Chq #${line.chequeNumber || '—'}${line.bankName ? ` · ${line.bankName}` : ''})`
                : 'Cash Payment on Account',
            sku: line.paymentMethod,
            quantity: 1,
            unitPrice: line.amount,
            totalPrice: line.amount,
          })),
          subtotal: recordedTotal,
          discountAmount: 0,
          taxAmount: 0,
          grandTotal: recordedTotal,
          paidAmount: recordedTotal,
          balanceDue: Math.max(0, bal),
          paymentMethod: methodLabel,
          notes: payNotes || 'Customer payment on account',
          receivedCash: payAmounts['CASH'] || 0,
          receivedCheque: payAmounts['CHEQUE'] || 0,
        });
      }
    } catch (err: any) {
      setPaymentFormError(err.message || 'Could not record payment.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const displayedLedgerEntries = useMemo(() => {
    const filtered = filterLedgerByType(ledgerEntries, ledgerTypeFilter);
    return sortLedgerRows(filtered, ledgerSortOrder, {
      date: (entry) => entry.date,
      amount: statementLineAmount,
    });
  }, [ledgerEntries, ledgerSortOrder, ledgerTypeFilter]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedLedgerEntries,
  } = usePagination(displayedLedgerEntries, { initialPageSize: 15 });

  const totalDebits = ledgerSummary.totalDebits;
  const totalCredits = ledgerSummary.totalCredits;

  const handleSaveDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;

    const value = parseFloat(discountPercent);
    if (Number.isNaN(value) || value < 0 || value > 100) {
      setDiscountError('Discount must be between 0 and 100.');
      return;
    }

    setDiscountError(null);
    setSavingDiscount(true);
    try {
      const res = await fetch(`/api/customers/${customer.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wholesaleDiscountPercent: value }),
      });
      const data = await res.json();
      if (data.success) {
        setCustomer(data.customer);
        setDiscountToast(`Wholesale discount set to ${value}%`);
        setTimeout(() => setDiscountToast(null), 3000);
      } else {
        setDiscountError(data.error || 'Failed to update discount.');
      }
    } catch (err: any) {
      setDiscountError(err.message || 'Could not update discount.');
    } finally {
      setSavingDiscount(false);
    }
  };

  if (!customerId) {
    return <div className="p-6 text-sm text-text-secondary">Customer not found.</div>;
  }

  if (roleLoading || !role || loadingCustomer) {
    return (
      <div className="p-6 text-sm text-text-secondary">Loading customer account...</div>
    );
  }

  if (!customer) {
    return (
      <div className="p-6 text-sm text-text-secondary">Customer not found.</div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Back button & Header */}
      <div className="space-y-3">
        <Link
          href="/customers"
          className="text-xs text-text-secondary hover:text-text-primary flex items-center gap-1"
        >
          <ArrowLeft className="w-4 h-4" /> Back to customers
        </Link>
        <PageHeader
          title={customer.businessName || customer.name}
          subtitle={
            showCreditAdmin
              ? `Wholesale credit ledger & statement account (Attn: ${customer.contactPerson || '—'})`
              : `Wholesale dealer account (Attn: ${customer.contactPerson || '—'})`
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {canManageDealers && (
                <Button variant="secondary" size="sm" onClick={() => setShowEditDealerModal(true)}>
                  <Edit className="w-4 h-4" />
                  Edit dealer
                </Button>
              )}
              {canDeleteDealer && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={deletingDealer}
                  className="text-danger hover:bg-danger-soft"
                  onClick={async () => {
                    if (
                      !(await confirmAction({
                        title: `Delete dealer "${customer.businessName || customer.name}"? This cannot be undone.`,
                        tone: 'danger',
                        confirmLabel: 'Delete',
                      }))
                    ) {
                      return;
                    }
                    setDeletingDealer(true);
                    try {
                      const res = await fetch(`/api/customers/${customer.id}`, {
                        method: 'DELETE',
                      });
                      const data = await res.json();
                      if (!data.success) {
                        toast.error(data.error || 'Failed to delete dealer');
                        return;
                      }
                      router.push('/customers');
                    } catch {
                      toast.error('Failed to delete dealer');
                    } finally {
                      setDeletingDealer(false);
                    }
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                  {deletingDealer ? 'Deleting…' : 'Delete'}
                </Button>
              )}
              <Button size="sm" onClick={() => openPaymentModal()}>
                <Plus className="w-4 h-4" />
                Add payments
              </Button>
            </div>
          }
        />
      </div>

      {showEditDealerModal && customer && (
        <DealerAccountModal
          customer={customer}
          showCreditFields={showCreditAdmin}
          onClose={() => setShowEditDealerModal(false)}
          onCustomerUpdated={(updated) => {
            setCustomer(updated);
            setDiscountPercent(String(updated.wholesaleDiscountPercent ?? 0));
          }}
        />
      )}

      {paymentToast && (
        <div className="bg-success-soft border border-success-soft-border text-success text-xs font-semibold px-4 py-3 rounded-sm flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{paymentToast}</span>
        </div>
      )}

      {discountToast && (
        <div className="bg-success-soft border border-success-soft-border text-success text-xs font-semibold px-4 py-3 rounded-sm flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{discountToast}</span>
        </div>
      )}

      {discountError && (
        <div className="bg-danger-soft border border-danger-soft-border text-danger text-xs font-semibold px-4 py-3 rounded-sm">
          {discountError}
        </div>
      )}

      {showCreditAdmin && (
        <Card className="p-4">
          <form onSubmit={handleSaveDiscount} className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label className="text-2xs text-text-secondary block mb-1 flex items-center gap-1.5">
                <Percent className="w-3.5 h-3.5" /> Wholesale discount (%)
              </label>
              <Input aria-label="Wholesale discount (%)"
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={discountPercent}
                onChange={(e) => {
                  setDiscountPercent(e.target.value);
                  setDiscountError(null);
                }}
                className="max-w-[140px]"
              />
              <p className="text-3xs text-text-tertiary mt-1">
                Applied automatically on wholesale POS invoices for this dealer.
              </p>
            </div>
            <Button type="submit" size="sm" disabled={savingDiscount}>
              {savingDiscount ? 'Saving…' : 'Save discount'}
            </Button>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label="Total Debits (Invoices)"
          value={formatCurrency(totalDebits)}
          subValue="Total wholesale purchases"
          icon={Receipt}
          tone="danger"
        />
        <StatCard
          label="Total Credits (Payments)"
          value={formatCurrency(totalCredits)}
          subValue="Total payments received"
          icon={Banknote}
          tone="success"
        />
        <StatCard
          label={customer.currentBalance < 0 ? 'Prepaid credit' : 'Balance owed'}
          value={formatCurrency(Math.abs(customer.currentBalance))}
          subValue={
            customer.currentBalance < 0
              ? 'Paid before purchase — applies to future invoices'
              : 'Net amount due on account'
          }
          icon={Wallet}
          tone={customer.currentBalance < 0 ? 'success' : undefined}
        />
      </div>

      {showPaymentModal && (
        <ModalFrame title="Add payments" onClose={() => { setShowPaymentModal(false); setPaymentFormError(null); }} className="md:max-w-lg">
          <div className="p-4 md:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-text-primary">Add payments</h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  Record cash or cheque from this dealer — including payments before an invoice
                  is issued.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPaymentModal(false);
                  setPaymentFormError(null);
                }}
                className="text-text-tertiary hover:text-text-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form noValidate onSubmit={handleAddPayment} className="space-y-3 text-sm">
              {paymentFormError && (
                <div
                  className="bg-danger-soft border border-danger-soft-border text-danger text-xs font-semibold px-3 py-2.5 rounded-sm"
                  role="alert"
                >
                  {paymentFormError}
                </div>
              )}
              {openInvoices.length > 0 && (
                <div className="rounded-sm border border-border bg-canvas p-2.5 space-y-1.5">
                  <label className="text-2xs font-medium text-text-secondary block">
                    Apply payment to invoice (optional)
                  </label>
                  <Select aria-label="Apply payment to invoice (optional)"
                    value={selectedInvoiceId}
                    onChange={(e) => {
                      const invId = e.target.value;
                      setSelectedInvoiceId(invId);
                      if (invId) {
                        const inv = openInvoices.find((i) => i.id === invId);
                        if (inv) {
                          setEnabledPayMethods({ CASH: true, CHEQUE: false });
                          setPayAmounts({ CASH: inv.remainingAmount, CHEQUE: 0 });
                        }
                      }
                    }}
                    searchPlaceholder="Find invoice…"
                  >
                    <option value="">General payment on account (no specific invoice)</option>
                    {openInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} · Balance due: {formatCurrency(inv.remainingAmount)} (Total: {formatCurrency(inv.grandTotal)})
                      </option>
                    ))}
                  </Select>
                  {selectedInvoiceId && (
                    <p className="text-2xs text-accent">
                      ✓ Will update invoice balance &amp; print updated A5 invoice.
                    </p>
                  )}
                </div>
              )}
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Payment methods</label>
                <p className="text-2xs text-text-tertiary mb-2 leading-relaxed">
                  Tick each method used. You can combine cash and cheque in one save.
                </p>
                <div className="space-y-2">
                  {ON_ACCOUNT_PAYMENT_METHODS.map((method) => {
                    const meta = ON_ACCOUNT_METHOD_META[method];
                    const Icon = meta.icon;
                    const enabled = enabledPayMethods[method];
                    return (
                      <div
                        key={method}
                        className={cn(
                          'rounded-sm border bg-canvas overflow-hidden',
                          enabled ? 'border-accent/40' : 'border-border'
                        )}
                      >
                        <label className="flex items-center gap-2.5 p-2.5 cursor-pointer hover:bg-surface-hover/50">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(e) => togglePayMethod(method, e.target.checked)}
                            className="rounded border-border"
                          />
                          <Icon className="w-4 h-4 text-text-tertiary shrink-0" />
                          <span className="text-xs font-medium text-text-primary">{meta.label}</span>
                        </label>
                        {enabled && (
                          <div className="px-2.5 pb-2.5 pt-0 border-t border-border/60">
                            <div className="flex items-center gap-2 pt-2">
                              <label className="text-2xs text-text-secondary shrink-0 w-14">Amount</label>
                              <Input aria-label="Amount"
                                type="number"
                                min={0}
                                step="0.01"
                                value={payAmounts[method] || ''}
                                onChange={(e) =>
                                   setPayMethodAmount(method, parseFloat(e.target.value) || 0)
                                }
                                placeholder="0"
                                className="py-1.5 text-sm font-semibold tabular-nums"
                              />
                            </div>
                            {method === 'CHEQUE' && (
                              <div className="space-y-2 mt-2.5 p-2.5 rounded-sm bg-surface border border-border">
                                <div>
                                  <label className="text-2xs text-text-secondary block mb-1">
                                    Cheque number *
                                  </label>
                                  <Input aria-label="Cheque number"
                                    value={payChequeNumber}
                                    onChange={(e) => setPayChequeNumber(e.target.value)}
                                  />
                                </div>
                                <div>
                                  <label className="text-2xs text-text-secondary block mb-1">
                                    Cheque date *
                                  </label>
                                  <Input aria-label="Cheque date"
                                    type="date"
                                    value={payChequeDate}
                                    onChange={(e) => setPayChequeDate(e.target.value)}
                                  />
                                  <p className="text-2xs text-text-tertiary mt-1">
                                    Use a future date for post-dated cheques.
                                  </p>
                                </div>
                                <ChequeBankNameFields
                                  bankSelect={payBankSelect}
                                  customBankName={payBankCustom}
                                  branchName={payBranchName}
                                  onBankSelectChange={setPayBankSelect}
                                  onCustomBankNameChange={setPayBankCustom}
                                  onBranchNameChange={setPayBranchName}
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs font-semibold text-text-primary mt-2 tabular-nums">
                  Total: {formatCurrency(sumPaymentLines(buildPaymentLines()))}
                </p>
              </div>
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Reference (optional)</label>
                <Input aria-label="Reference (optional)" value={payReference} onChange={(e) => setPayReference(e.target.value)} />
              </div>
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Notes</label>
                <Input aria-label="Notes"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Optional note"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setShowPaymentModal(false);
                    setPaymentFormError(null);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submittingPayment}>
                  {submittingPayment ? 'Saving…' : 'Save & print invoice'}
                </Button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {viewSale && (
        <SaleInvoiceViewModal
          mode="WHOLESALE"
          sale={viewSale}
          onClose={() => setViewSale(null)}
        />
      )}

      {printInvoice && <A4Invoice sale={printInvoice} />}

      {/* Ledger History Table */}
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-sm text-text-primary flex items-center gap-2">
            <Receipt className="w-4 h-4 text-text-secondary" /> Account statement &amp; transaction ledger
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <LedgerDisplayControls
              sortOrder={ledgerSortOrder}
              onSortOrderChange={setLedgerSortOrder}
              typeFilter={ledgerTypeFilter}
              onTypeFilterChange={setLedgerTypeFilter}
              typeOptions={[
                { value: 'ALL', label: 'All types' },
                { value: 'INVOICE', label: 'Invoices' },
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
                <th className="py-2.5 px-4 font-medium">Ref / invoice #</th>
                <th className="py-2.5 px-4 font-medium">Description</th>
                <th className="py-2.5 px-4 font-medium text-right">Debit (invoice)</th>
                <th className="py-2.5 px-4 font-medium text-right">Credit (payment)</th>
                <th className="py-2.5 px-4 font-medium text-right">Running balance</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y border-border">
              {loadingLedger ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-sm text-text-secondary">
                    Loading transactions…
                  </td>
                </tr>
              ) : displayedLedgerEntries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-sm text-text-secondary">
                    {ledgerEntries.length === 0
                      ? 'No wholesale invoices or payments recorded yet.'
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
                      <Badge variant={l.type === 'INVOICE' ? 'neutral' : 'success'}>{l.type}</Badge>
                    </td>
                    <td data-label="Ref / invoice #" className="py-2.5 px-4 font-mono text-text-primary">{l.refNo}</td>
                    <td data-label="Description" className="py-2.5 px-4 text-text-primary">{l.description}</td>
                    <td data-label="Debit (invoice)" className="py-2.5 px-4 text-right tabular-nums text-danger">
                      {l.debit > 0 ? formatCurrency(l.debit) : '-'}
                    </td>
                    <td data-label="Credit (payment)" className="py-2.5 px-4 text-right tabular-nums text-success">
                      {l.credit > 0 ? formatCurrency(l.credit) : '-'}
                    </td>
                    <td data-label="Running balance" className="py-2.5 px-4 text-right tabular-nums font-semibold text-text-primary">
                      {formatCurrency(l.balance)}
                    </td>
                    <td data-label="" data-cell="actions" className="py-2.5 px-4 text-right whitespace-nowrap">
                      {l.type === 'INVOICE' && l.saleId && (
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            disabled={actionLoadingId === l.saleId}
                            onClick={() => handleViewInvoice(l.saleId!)}
                            title="View invoice"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-7 px-2 text-xs"
                            disabled={actionLoadingId === l.saleId}
                            onClick={() => handlePrintInvoice(l.saleId!)}
                            title="Print invoice (A5)"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Print
                          </Button>
                          {openInvoices.some((inv) => inv.id === l.saleId) && (
                            <Button
                              size="sm"
                              variant="primary"
                              className="h-7 px-2.5 text-xs"
                              onClick={() => openPaymentModal(l.saleId!)}
                              title="Add payment for this invoice"
                            >
                              Pay
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemLabel="transactions"
        />
      </Card>
    </div>
  );
}
