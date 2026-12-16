'use client';

import React, { useMemo, useState } from 'react';
import { FileCheck, Plus, CheckCircle, Building2, Users, X, Landmark, Briefcase, Pencil, Trash2, Calendar } from 'lucide-react';
import { formatBankAccountOption, type BankAccountLike } from '@/lib/bank-account-display';
import {
  CHEQUE_BANK_OPTIONS,
  CHEQUE_BANK_OTHER,
  resolveChequeBankName,
} from '@/lib/cheque-banks';
import { formatCurrency } from '@/lib/pricing-engine';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { ServerSearchBar } from '@/components/ui/ServerSearchBar';
import { cn } from '@/lib/utils';
import { refreshCashDrawerCache } from '@/lib/cash-drawer';

import { toast } from '@/lib/toast';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ModalFrame } from '@/components/ui/ModalFrame';
export interface ChequePartyOption {
  id: string;
  name: string;
}

export interface ChequeRecord {
  id: string;
  chequeNumber: string;
  bankAccountId?: string | null;
  bankName: string | null;
  branchName: string | null;
  amount: number;
  chequeDate: string;
  direction: string;
  status: string;
  notes: string | null;
  clearedDate: string | null;
  customerId?: string | null;
  customer: { id: string; businessName: string | null; name: string } | null;
  supplier: { id: string; name: string } | null;
  sourceCheque: {
    id: string;
    chequeNumber: string;
    customer: { businessName: string | null; name: string } | null;
  } | null;
  bankAccount: BankAccountLike | null;
}

interface ChequesClientPageProps {
  initialCheques: ChequeRecord[];
  initialBankAccounts: BankAccountLike[];
  customers: ChequePartyOption[];
  suppliers: ChequePartyOption[];
}

type TabId = 'CUSTOMER' | 'COMPANY' | 'ISSUED' | 'SUPPLIER';

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Date(value).toISOString().split('T')[0];
}

function isChequeMatured(chequeDateStr: string | null): boolean {
  if (!chequeDateStr) return true;
  const chequeDateOnly = new Date(chequeDateStr).toISOString().split('T')[0];
  const todayOnly = new Date().toISOString().split('T')[0];
  return chequeDateOnly <= todayOnly;
}

function statusBadge(status: string, direction?: string) {
  switch (status) {
    case 'CLEARED':
      return <Badge variant="success">{direction === 'OUTGOING' ? 'Cleared' : 'Deposited'}</Badge>;
    case 'DEPOSITED':
      return <Badge variant="success">Deposited</Badge>;
    case 'BOUNCED':
      return <Badge variant="danger">Bounced</Badge>;
    case 'PASSED':
      return <Badge variant="warning">Passed to supplier</Badge>;
    case 'ISSUED':
      return <Badge variant="neutral" className="text-text-primary before:block before:bg-central">Issued</Badge>;
    default:
      return <Badge variant="neutral">In hand</Badge>;
  }
}

function ChequeTable({
  rows,
  type,
  updateStatus,
  updatingId,
  onEdit,
  onDelete,
}: {
  rows: ChequeRecord[];
  type: TabId;
  updateStatus: (id: string, status: string) => Promise<void>;
  updatingId?: string | null;
  onEdit?: (cheque: ChequeRecord) => void;
  onDelete?: (cheque: ChequeRecord) => void;
}) {
  const confirmAction = useConfirm();
  const {
    paginatedItems,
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
  } = usePagination(rows, { initialPageSize: 15 });

  const showActions = type === 'CUSTOMER' || type === 'COMPANY' || type === 'ISSUED';

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="data-table w-full text-sm text-left">
          <thead className="bg-canvas text-text-secondary text-xs border-b border-border">
            <tr>
              <th className="py-2.5 px-4 font-medium">Cheque #</th>
              <th className="py-2.5 px-4 font-medium">
                {type === 'CUSTOMER'
                  ? 'Deposit account'
                  : type === 'COMPANY' || type === 'ISSUED'
                    ? 'Company bank account'
                    : 'Bank'}
              </th>
              <th className="py-2.5 px-4 font-medium">
                {type === 'COMPANY' ? 'Notes' : type === 'CUSTOMER' ? 'Customer' : 'Supplier'}
              </th>
              {(type === 'ISSUED' || type === 'SUPPLIER') && (
                <th className="py-2.5 px-4 font-medium">From customer cheque</th>
              )}
              <th className="py-2.5 px-4 font-medium">Cheque date</th>
              <th className="py-2.5 px-4 font-medium text-right">Amount</th>
              <th className="py-2.5 px-4 font-medium">Status</th>
              {showActions && <th className="py-2.5 px-4 font-medium text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {paginatedItems.length === 0 ? (
              <tr>
                <td colSpan={type === 'ISSUED' ? 8 : 7} className="py-8 text-center text-xs text-text-tertiary">
                  {type === 'CUSTOMER'
                    ? 'No customer cheques recorded yet.'
                    : type === 'COMPANY'
                      ? 'No company cheques recorded yet.'
                      : type === 'ISSUED'
                        ? 'No issued cheques from company bank accounts found.'
                        : 'No supplier party cheques recorded yet.'}
                </td>
              </tr>
            ) : (
              paginatedItems.map((cheque) => (
                <tr key={cheque.id} className="hover:bg-surface-hover transition-colors">
                  <td className="py-2.5 px-4 font-mono font-semibold text-text-primary">{cheque.chequeNumber}</td>
                  <td
                    data-label={type === 'CUSTOMER' ? 'Deposit account' : type === 'COMPANY' || type === 'ISSUED' ? 'Company bank account' : 'Bank'}
                    className="py-2.5 px-4 text-text-secondary"
                  >
                    {cheque.bankAccount
                      ? formatBankAccountOption(cheque.bankAccount)
                      : cheque.bankName || '—'}
                  </td>
                  <td
                    data-label={type === 'COMPANY' ? 'Notes' : type === 'CUSTOMER' ? 'Customer' : 'Supplier'}
                    className="py-2.5 px-4 font-medium text-text-primary"
                  >
                    {type === 'COMPANY'
                      ? cheque.notes || '—'
                      : type === 'CUSTOMER'
                        ? cheque.customer?.businessName || cheque.customer?.name || '—'
                        : cheque.supplier?.name || '—'}
                  </td>
                  {(type === 'ISSUED' || type === 'SUPPLIER') && (
                    <td data-label="From customer cheque" className="py-2.5 px-4 text-xs text-text-secondary">
                      {cheque.sourceCheque
                        ? `${cheque.sourceCheque.chequeNumber} (${cheque.sourceCheque.customer?.businessName || cheque.sourceCheque.customer?.name || 'Customer'})`
                        : '—'}
                    </td>
                  )}
                  <td data-label="Cheque date" className="py-2.5 px-4 text-text-secondary md:whitespace-nowrap">{formatDate(cheque.chequeDate)}</td>
                  <td data-label="Amount" className="py-2.5 px-4 text-right font-semibold tabular-nums">{formatCurrency(cheque.amount)}</td>
                  <td data-label="Status" className="py-2.5 px-4">{statusBadge(cheque.status, cheque.direction)}</td>
                  {showActions && (
                    <td data-label="" data-cell="actions" className="py-2.5 px-4 text-right">
                      <div className="flex justify-end gap-1.5 flex-wrap items-center">
                        {type === 'CUSTOMER' && cheque.status === 'IN_HAND' && isChequeMatured(cheque.chequeDate) && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => updateStatus(cheque.id, 'CLEARED')}
                            disabled={updatingId === cheque.id}
                          >
                            Deposit
                          </Button>
                        )}
                        {type === 'COMPANY' && cheque.status === 'IN_HAND' && (
                          <>
                            {onEdit && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => onEdit(cheque)}
                                className="px-2.5 text-text-secondary hover:text-text-primary"
                                title="Edit company cheque"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </Button>
                            )}
                            {onDelete && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => onDelete(cheque)}
                                className="px-2.5 text-danger hover:bg-danger-soft hover:text-danger"
                                title="Delete company cheque"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </Button>
                            )}
                          </>
                        )}
                        {type === 'ISSUED' && cheque.status === 'ISSUED' && isChequeMatured(cheque.chequeDate) && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={updatingId === cheque.id}
                            onClick={async () => {
                              if (await confirmAction({ title: `Deduct ${formatCurrency(cheque.amount)} from Main Cash for cheque #${cheque.chequeNumber}?`, confirmLabel: 'Deduct' })) {
                                updateStatus(cheque.id, 'CLEARED');
                              }
                            }}
                          >
                            {updatingId === cheque.id ? 'Deducting...' : 'Deduct'}
                          </Button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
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
        itemLabel="cheques"
      />
    </Card>
  );
}

export function ChequesClientPage({
  initialCheques,
  initialBankAccounts,
  customers,
  suppliers,
}: ChequesClientPageProps) {
  const confirmAction = useConfirm();
  const [cheques, setCheques] = useState<ChequeRecord[]>(initialCheques);
  const [bankAccounts, setBankAccounts] = useState<BankAccountLike[]>(initialBankAccounts);
  const [activeTab, setActiveTab] = useState<TabId>('CUSTOMER');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showBankModal, setShowBankModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingBank, setIsSavingBank] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchCheques = (q: string, d: string) => {
    setIsSearching(true);
    const params = new URLSearchParams();
    if (q.trim()) params.set('search', q.trim());
    if (d.trim()) params.set('date', d.trim());
    const queryStr = params.toString();
    const url = queryStr ? `/api/cheques?${queryStr}` : '/api/cheques';
    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setCheques(data.cheques);
        }
      })
      .finally(() => setIsSearching(false));
  };

  const handleSearch = (q: string) => {
    setSearchQuery(q);
    fetchCheques(q, filterDate);
  };

  const handleDateFilterChange = (d: string) => {
    setFilterDate(d);
    fetchCheques(searchQuery, d);
  };

  const [editingCheque, setEditingCheque] = useState<ChequeRecord | null>(null);
  const [customerId, setCustomerId] = useState('');
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [sourceChequeId, setSourceChequeId] = useState('');
  const [bankAccountId, setBankAccountId] = useState(initialBankAccounts[0]?.id || '');
  const [chequeNumber, setChequeNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [chequeDate, setChequeDate] = useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');

  const [accountLabel, setAccountLabel] = useState('');
  const [accountBankSelect, setAccountBankSelect] = useState('');
  const [accountBankCustom, setAccountBankCustom] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountBranch, setAccountBranch] = useState('');

  const resolvedAccountBankName = resolveChequeBankName(accountBankSelect, accountBankCustom);

  const incomingCheques = useMemo(
    () => cheques.filter((c) => c.direction === 'INCOMING'),
    [cheques]
  );
  const companyCheques = useMemo(
    () =>
      incomingCheques.filter(
        (c) =>
          (Boolean(c.bankAccount) || Boolean(c.bankAccountId)) &&
          !c.customer &&
          !c.customerId
      ),
    [incomingCheques]
  );
  const customerCheques = useMemo(
    () =>
      incomingCheques.filter(
        (c) =>
          Boolean(c.customer) ||
          Boolean(c.customerId) ||
          (!c.bankAccount && !c.bankAccountId)
      ),
    [incomingCheques]
  );
  const outgoingCheques = useMemo(
    () => cheques.filter((c) => c.direction === 'OUTGOING'),
    [cheques]
  );
  const issuedCheques = useMemo(
    () => outgoingCheques.filter((c) => Boolean(c.bankAccount) || Boolean(c.bankAccountId)),
    [outgoingCheques]
  );
  const supplierPartyCheques = useMemo(
    () => outgoingCheques.filter((c) => !c.bankAccount && !c.bankAccountId),
    [outgoingCheques]
  );
  const passableCheques = useMemo(
    () => incomingCheques.filter((c) => c.status === 'IN_HAND'),
    [incomingCheques]
  );

  const showNotification = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const resetForm = () => {
    setEditingCheque(null);
    setCustomerId('');
    setSupplierId(suppliers[0]?.id || '');
    setSourceChequeId('');
    setBankAccountId(bankAccounts[0]?.id || '');
    setChequeNumber('');
    setAmount('');
    setChequeDate(new Date().toISOString().split('T')[0]);
    setNotes('');
  };

  const handleEditCheque = (cheque: ChequeRecord) => {
    setEditingCheque(cheque);
    setChequeNumber(cheque.chequeNumber);
    setChequeDate(formatDate(cheque.chequeDate));
    setBankAccountId(cheque.bankAccount?.id || cheque.bankAccountId || bankAccounts[0]?.id || '');
    setAmount(String(cheque.amount));
    setNotes(cheque.notes || '');
    setActiveTab('COMPANY');
    setShowModal(true);
  };

  const handleDeleteCheque = async (cheque: ChequeRecord) => {
    if (!(await confirmAction({ title: `Are you sure you want to delete company cheque #${cheque.chequeNumber}?`, tone: 'danger', confirmLabel: 'Delete' }))) {
      return;
    }
    try {
      const res = await fetch(`/api/cheques/${cheque.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        void refreshCashDrawerCache().catch(console.error);
        setCheques((prev) => prev.filter((c) => c.id !== cheque.id));
        showNotification(`Deleted company cheque ${cheque.chequeNumber}`);
      } else {
        toast.error(data.error || 'Failed to delete cheque');
      }
    } catch (err: any) {
      toast.error('Error deleting cheque: ' + err.message);
    }
  };

  const resetBankForm = () => {
    setAccountLabel('');
    setAccountBankSelect('');
    setAccountBankCustom('');
    setAccountNumber('');
    setAccountBranch('');
  };

  const openModal = (tab: TabId) => {
    setActiveTab(tab);
    resetForm();
    setShowModal(true);
  };

  const handleSourceChequeChange = (id: string) => {
    setSourceChequeId(id);
    const source = passableCheques.find((c) => c.id === id);
    if (!source) return;
    setChequeNumber(source.chequeNumber);
    if (source.bankAccount?.id) setBankAccountId(source.bankAccount.id);
    setAmount(String(source.amount));
    setChequeDate(formatDate(source.chequeDate));
  };

  const handleAddBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountLabel.trim() || !resolvedAccountBankName) return;
    setIsSavingBank(true);
    try {
      const res = await fetch('/api/bank-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: accountLabel,
          bankName: resolvedAccountBankName,
          accountNumber: accountNumber,
          branchName: accountBranch,
        }),
      });
      const data = await res.json();
      if (data.success) {
        const next = [...bankAccounts, data.account].sort((a, b) =>
          a.bankName.localeCompare(b.bankName)
        );
        setBankAccounts(next);
        setBankAccountId(data.account.id);
        setShowBankModal(false);
        resetBankForm();
        showNotification(`Added bank account "${data.account.label}"`);
      } else {
        toast.error(data.error || 'Failed to add bank account');
      }
    } catch (err: any) {
      toast.error('Error: ' + err.message);
    } finally {
      setIsSavingBank(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      if (editingCheque) {
        const res = await fetch(`/api/cheques/${editingCheque.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chequeNumber,
            bankAccountId,
            amount,
            chequeDate,
            notes,
          }),
        });
        const data = await res.json();
        if (data.success) {
          void refreshCashDrawerCache().catch(console.error);
          setCheques((prev) =>
            prev.map((c) =>
              c.id === editingCheque.id
                ? {
                  ...c,
                  ...data.cheque,
                  chequeDate: data.cheque.chequeDate,
                  clearedDate: data.cheque.clearedDate,
                  bankAccount: data.cheque.bankAccount
                    ? {
                      id: data.cheque.bankAccount.id,
                      label: data.cheque.bankAccount.label,
                      bankName: data.cheque.bankAccount.bankName,
                      accountNumber: data.cheque.bankAccount.accountNumber,
                      branchName: data.cheque.bankAccount.branchName,
                    }
                    : null,
                }
                : c
            )
          );
          setShowModal(false);
          resetForm();
          showNotification(`Updated company cheque ${data.cheque.chequeNumber}`);
        } else {
          toast.error(data.error || 'Failed to update cheque');
        }
      } else {
        const res = await fetch('/api/cheques', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            direction: activeTab === 'CUSTOMER' || activeTab === 'COMPANY' ? 'INCOMING' : 'OUTGOING',
            customerId: activeTab === 'CUSTOMER' ? customerId || undefined : undefined,
            supplierId: activeTab === 'ISSUED' || activeTab === 'SUPPLIER' ? supplierId : undefined,
            sourceChequeId: activeTab === 'SUPPLIER' && sourceChequeId ? sourceChequeId : undefined,
            chequeNumber,
            bankAccountId,
            amount,
            chequeDate,
            notes,
            applyCustomerCredit: false,
            deductMainCash: false,
          }),
        });
        const data = await res.json();

        if (data.success) {
          void refreshCashDrawerCache().catch(console.error);
          setCheques((prev) => [
            {
              ...data.cheque,
              chequeDate: data.cheque.chequeDate,
              clearedDate: data.cheque.clearedDate,
              bankAccount: data.cheque.bankAccount
                ? {
                  id: data.cheque.bankAccount.id,
                  label: data.cheque.bankAccount.label,
                  bankName: data.cheque.bankAccount.bankName,
                  accountNumber: data.cheque.bankAccount.accountNumber,
                  branchName: data.cheque.bankAccount.branchName,
                }
                : null,
            },
            ...prev.map((c) =>
              activeTab === 'SUPPLIER' && sourceChequeId && c.id === sourceChequeId
                ? { ...c, status: 'PASSED' }
                : c
            ),
          ]);
          setShowModal(false);
          resetForm();
          showNotification(
            activeTab === 'CUSTOMER'
              ? `Added customer cheque ${data.cheque.chequeNumber}`
              : activeTab === 'COMPANY'
                ? `Added company cheque ${data.cheque.chequeNumber}`
                : activeTab === 'ISSUED'
                  ? `Issued cheque ${data.cheque.chequeNumber} from company bank account`
                  : `Issued party cheque to supplier`
          );
        } else {
          toast.error(data.error || 'Failed to save cheque');
        }
      }
    } catch (err: any) {
      toast.error('Error saving cheque: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/cheques/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (data.success) {
        void refreshCashDrawerCache().catch(console.error);
        setCheques((prev) => prev.map((c) => (c.id === id ? { ...c, ...data.cheque } : c)));
        showNotification(
          status === 'CLEARED'
            ? data.cheque?.direction === 'OUTGOING'
              ? 'Cheque cleared and deducted from Main Cash'
              : 'Cheque deposited'
            : status === 'BOUNCED'
              ? 'Cheque bounced'
              : 'Cheque updated'
        );
      } else {
        toast.error(data.error || 'Failed to update status');
      }
    } catch (err: any) {
      toast.error('Error updating cheque: ' + err.message);
    } finally {
      setUpdatingId(null);
    }
  };



  return (
    <div className="space-y-5">
      <PageHeader
        title="Cheque register"
        subtitle="Track cheques received from wholesale customers and party cheques issued to suppliers"
        actions={
          <Button size="sm" onClick={() => openModal('COMPANY')}>
            <Plus className="w-4 h-4" />
            Add company cheque
          </Button>
        }
      />

      {toastMessage && (
        <div className="bg-surface border border-border border-l-[3px] border-l-ok text-text-primary text-xs font-semibold px-4 py-3 rounded-md flex items-center gap-2 [&>svg]:text-ok">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Landmark className="w-4 h-4 text-text-secondary" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Company bank accounts</h2>
              <p className="text-2xs text-text-tertiary">
                Accounts you deposit customer cheques into
              </p>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setShowBankModal(true)}>
            <Plus className="w-4 h-4" /> Add account
          </Button>
        </div>
        {bankAccounts.length === 0 ? (
          <p className="p-6 text-xs text-text-tertiary">
            No bank accounts yet. Add one before recording cheques or using cheque payment at wholesale POS.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-xs">
              <thead className="text-text-secondary bg-canvas">
                <tr>
                  <th className="text-left py-2 px-4 font-medium">Label</th>
                  <th className="text-left py-2 px-4 font-medium">Bank</th>
                  <th className="text-left py-2 px-4 font-medium">Account no.</th>
                  <th className="text-left py-2 px-4 font-medium">Branch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {bankAccounts.map((a) => (
                  <tr key={a.id} className="hover:bg-surface-hover">
                    <td data-label="Label" className="py-2 px-4 font-medium text-text-primary">{a.label}</td>
                    <td data-label="Bank" className="py-2 px-4 text-text-secondary">{a.bankName}</td>
                    <td data-label="Account no." className="py-2 px-4 font-mono text-text-secondary">{a.accountNumber || '—'}</td>
                    <td data-label="Branch" className="py-2 px-4 text-text-secondary">{a.branchName || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <ServerSearchBar
          value={searchQuery}
          onSearch={handleSearch}
          isLoading={isSearching}
          placeholder="Search cheques by cheque #, bank, customer, or supplier..."
          itemCount={
            activeTab === 'CUSTOMER'
              ? customerCheques.length
              : activeTab === 'COMPANY'
                ? companyCheques.length
                : activeTab === 'ISSUED'
                  ? issuedCheques.length
                  : supplierPartyCheques.length
          }
          itemLabel="cheques"
        >
          <div className="relative shrink-0 flex items-center">
            <input aria-label="Filter by cheque date"
              type="date"
              value={filterDate}
              onChange={(e) => handleDateFilterChange(e.target.value)}
              className="h-8 pl-8 pr-7 bg-surface border border-border rounded-sm text-xs text-text-primary outline-none transition-colors focus:border-accent cursor-pointer"
              title="Filter by cheque date"
            />
            <Calendar className="w-3.5 h-3.5 text-text-tertiary absolute left-2.5 pointer-events-none" />
            {filterDate && (
              <button
                type="button"
                onClick={() => handleDateFilterChange('')}
                className="absolute right-2 text-text-tertiary hover:text-text-primary p-0.5 rounded-sm transition-colors"
                title="Clear date filter"
                aria-label="Clear date filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </ServerSearchBar>
      </Card>

      <div className="flex gap-2 border-b border-border overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('CUSTOMER')}
          className={cn(
            'px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 whitespace-nowrap',
            activeTab === 'CUSTOMER'
              ? 'border-accent text-accent'
              : 'border-transparent text-text-secondary hover:text-text-primary'
          )}
        >
          <Users className="w-4 h-4" /> Customer cheques
          <span className="text-2xs font-mono bg-canvas border border-border px-1.5 py-0.5 rounded-sm">
            {customerCheques.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('COMPANY')}
          className={cn(
            'px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 whitespace-nowrap',
            activeTab === 'COMPANY'
              ? 'border-accent text-accent'
              : 'border-transparent text-text-secondary hover:text-text-primary'
          )}
        >
          <Building2 className="w-4 h-4" /> Company cheques
          <span className="text-2xs font-mono bg-canvas border border-border px-1.5 py-0.5 rounded-sm">
            {companyCheques.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ISSUED')}
          className={cn(
            'px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 whitespace-nowrap',
            activeTab === 'ISSUED'
              ? 'border-accent text-accent'
              : 'border-transparent text-text-secondary hover:text-text-primary'
          )}
        >
          <Landmark className="w-4 h-4" /> Issued cheques
          <span className="text-2xs font-mono bg-canvas border border-border px-1.5 py-0.5 rounded-sm">
            {issuedCheques.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('SUPPLIER')}
          className={cn(
            'px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 whitespace-nowrap',
            activeTab === 'SUPPLIER'
              ? 'border-accent text-accent'
              : 'border-transparent text-text-secondary hover:text-text-primary'
          )}
        >
          <Briefcase className="w-4 h-4" /> Supplier party cheques
          <span className="text-2xs font-mono bg-canvas border border-border px-1.5 py-0.5 rounded-sm">
            {supplierPartyCheques.length}
          </span>
        </button>
      </div>

      {activeTab === 'CUSTOMER' ? (
        <ChequeTable rows={customerCheques} type="CUSTOMER" updateStatus={updateStatus} updatingId={updatingId} />
      ) : activeTab === 'COMPANY' ? (
        <ChequeTable
          rows={companyCheques}
          type="COMPANY"
          updateStatus={updateStatus}
          updatingId={updatingId}
          onEdit={handleEditCheque}
          onDelete={handleDeleteCheque}
        />
      ) : activeTab === 'ISSUED' ? (
        <ChequeTable rows={issuedCheques} type="ISSUED" updateStatus={updateStatus} updatingId={updatingId} />
      ) : (
        <ChequeTable rows={supplierPartyCheques} type="SUPPLIER" updateStatus={updateStatus} updatingId={updatingId} />
      )}

      {showModal && (
        <ModalFrame title="Cheque" onClose={() => setShowModal(false)} className="md:max-w-lg">
          <div className="p-4 md:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-accent" />
                {editingCheque
                  ? `Edit company cheque #${editingCheque.chequeNumber}`
                  : activeTab === 'CUSTOMER'
                    ? 'Add a customer cheque'
                    : activeTab === 'COMPANY'
                      ? 'Add company cheque'
                      : activeTab === 'ISSUED'
                        ? 'Issue cheque from company bank account'
                        : 'Issue supplier party cheque'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 text-sm">
              {activeTab === 'CUSTOMER' && customers.length > 0 && (
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Customer (optional)</label>
                  <Select aria-label="Customer (optional)" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                    <option value="">No customer / General</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {(activeTab === 'ISSUED' || activeTab === 'SUPPLIER') && (
                <>
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Supplier *</label>
                    <Select aria-label="Supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  {activeTab === 'SUPPLIER' && (
                    <div>
                      <label className="text-2xs text-text-secondary block mb-1">Pass customer cheque (optional)</label>
                      <Select aria-label="Pass customer cheque (optional)" value={sourceChequeId} onChange={(e) => handleSourceChequeChange(e.target.value)}>
                        <option value="">New / own cheque — not from customer</option>
                        {passableCheques.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.chequeNumber} — {c.customer?.businessName || c.customer?.name} ({formatCurrency(c.amount)})
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                </>
              )}

              {activeTab === 'CUSTOMER' && (
                <p className="text-2xs text-text-tertiary leading-relaxed">
                  Record cheques received from customers to deposit into company bank accounts.
                  Cheques are held in-hand until cleared or passed to a supplier.
                </p>
              )}

              {activeTab === 'COMPANY' && (
                <p className="text-2xs text-text-tertiary leading-relaxed">
                  Record a cheque created from a company bank account. Held in-hand until deposited or passed to a supplier.
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Cheque number *</label>
                  <Input aria-label="Cheque number"
                    value={chequeNumber}
                    onChange={(e) => setChequeNumber(e.target.value)}
                    disabled={Boolean(sourceChequeId)}
                    required
                  />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Cheque date *</label>
                  <Input aria-label="Cheque date"
                    type="date"
                    value={chequeDate}
                    onChange={(e) => setChequeDate(e.target.value)}
                    disabled={Boolean(sourceChequeId)}
                    required
                  />
                  <p className="text-3xs text-text-tertiary mt-1">Future dates allowed for post-dated cheques.</p>
                </div>
              </div>

              <div>
                <label className="text-2xs text-text-secondary block mb-1">{activeTab === 'CUSTOMER' ? 'Deposit to account *' : 'Company bank account *'}</label>
                {bankAccounts.length === 0 ? (
                  <p className="text-xs text-text-tertiary">Add a company bank account above first.</p>
                ) : (
                  <Select aria-label="Bank account"
                    value={bankAccountId}
                    onChange={(e) => setBankAccountId(e.target.value)}
                    required
                  >
                    {bankAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {formatBankAccountOption(a)}
                      </option>
                    ))}
                  </Select>
                )}
              </div>

              <div>
                <label className="text-2xs text-text-secondary block mb-1">Amount *</label>
                <Input aria-label="Amount"
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  disabled={Boolean(sourceChequeId)}
                  required
                />
                {sourceChequeId && (
                  <p className="text-3xs text-text-tertiary mt-1">
                    Amount is locked to the selected customer cheque face value.
                  </p>
                )}
              </div>

              <div>
                <label className="text-2xs text-text-secondary block mb-1">Notes</label>
                <Input aria-label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={() => setShowModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting || bankAccounts.length === 0 || !bankAccountId}>
                  {isSubmitting ? 'Saving…' : editingCheque ? 'Update cheque' : 'Save cheque'}
                </Button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {showBankModal && (
        <ModalFrame title="Add bank account" onClose={() => setShowBankModal(false)} className="md:max-w-md">
          <div className="p-0">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <h2 className="text-sm font-semibold text-text-primary">Add bank account</h2>
              <button type="button" onClick={() => setShowBankModal(false)} className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddBankAccount} className="p-5 space-y-3">
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Account label *</label>
                <Input aria-label="Account label"
                  value={accountLabel}
                  onChange={(e) => setAccountLabel(e.target.value)}
                  placeholder="e.g. Main operating account"
                  required
                  autoFocus
                />
              </div>
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Bank *</label>
                <Select aria-label="Bank"
                  value={accountBankSelect}
                  onChange={(e) => setAccountBankSelect(e.target.value)}
                  required
                >
                  <option value="">Select bank…</option>
                  {CHEQUE_BANK_OPTIONS.map((bank) => (
                    <option key={bank} value={bank}>
                      {bank}
                    </option>
                  ))}
                  <option value={CHEQUE_BANK_OTHER}>Other (type below)</option>
                </Select>
              </div>
              {accountBankSelect === CHEQUE_BANK_OTHER && (
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Bank name *</label>
                  <Input aria-label="Bank name"
                    value={accountBankCustom}
                    onChange={(e) => setAccountBankCustom(e.target.value)}
                    placeholder="Enter bank name"
                    required
                  />
                </div>
              )}
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Account number</label>
                <Input aria-label="Account number"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Branch</label>
                <Input aria-label="Branch"
                  value={accountBranch}
                  onChange={(e) => setAccountBranch(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={() => setShowBankModal(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingBank || !accountLabel.trim() || !resolvedAccountBankName}
                >
                  {isSavingBank ? 'Saving…' : 'Add account'}
                </Button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}
