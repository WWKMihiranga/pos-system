'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  Mail,
  Phone,
  MapPin,
  X,
  CheckCircle,
  ArrowRight,
  Wallet,
  Edit,
  Trash2,
  Search,
  LayoutGrid,
  List,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/lib/pricing-engine';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { ServerSearchBar } from '@/components/ui/ServerSearchBar';

export interface SupplierItem {
  id: string;
  name: string;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  taxId: string | null;
  notes: string | null;
  totalOrders: number;
  totalSpend: number;
  balanceToPay: number;
  totalReceived: number;
  totalPaid: number;
}

interface SuppliersClientPageProps {
  initialSuppliers: SupplierItem[];
}

export function SuppliersClientPage({ initialSuppliers }: SuppliersClientPageProps) {
  const [suppliers, setSuppliers] = useState<SupplierItem[]>(initialSuppliers);
  const [search, setSearch] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleSearch = (q: string) => {
    setSearch(q);
    setIsSearching(true);
    const url = q.trim() ? `/api/suppliers?search=${encodeURIComponent(q.trim())}` : '/api/suppliers';
    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setSuppliers(data.suppliers);
        }
      })
      .finally(() => setIsSearching(false));
  };

  const {
    paginatedItems: paginatedSuppliers,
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
  } = usePagination(suppliers, { initialPageSize: 10 });

  const [formName, setFormName] = useState('');
  const [formContact, setFormContact] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formTaxId, setFormTaxId] = useState('');
  const [formNotes, setFormNotes] = useState('');

  const showNotification = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const resetForm = () => {
    setFormName('');
    setFormContact('');
    setFormEmail('');
    setFormPhone('');
    setFormAddress('');
    setFormTaxId('');
    setFormNotes('');
  };

  const openAddModal = () => {
    resetForm();
    setEditingSupplier(null);
    setShowFormModal(true);
  };

  const openEditModal = (supplier: SupplierItem) => {
    setEditingSupplier(supplier);
    setFormName(supplier.name);
    setFormContact(supplier.contactPerson || '');
    setFormEmail(supplier.email || '');
    setFormPhone(supplier.phone || '');
    setFormAddress(supplier.address || '');
    setFormTaxId(supplier.taxId || '');
    setFormNotes(supplier.notes || '');
    setShowFormModal(true);
  };

  const closeFormModal = () => {
    setShowFormModal(false);
    setEditingSupplier(null);
    resetForm();
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    setIsSubmitting(true);
    const payload = {
      name: formName,
      contactPerson: formContact,
      email: formEmail,
      phone: formPhone,
      address: formAddress,
      taxId: formTaxId,
      notes: formNotes,
    };

    try {
      const res = await fetch(
        editingSupplier ? `/api/suppliers/${editingSupplier.id}` : '/api/suppliers',
        {
          method: editingSupplier ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();

      if (data.success) {
        if (editingSupplier) {
          setSuppliers((prev) =>
            prev
              .map((s) =>
                s.id === editingSupplier.id
                  ? {
                      ...s,
                      name: data.supplier.name,
                      contactPerson: data.supplier.contactPerson,
                      email: data.supplier.email,
                      phone: data.supplier.phone,
                      address: data.supplier.address,
                      taxId: data.supplier.taxId,
                      notes: data.supplier.notes,
                    }
                  : s
              )
              .sort((a, b) => a.name.localeCompare(b.name))
          );
          showNotification(`Updated supplier "${data.supplier.name}"`);
        } else {
          setSuppliers((prev) =>
            [...prev, data.supplier].sort((a, b) => a.name.localeCompare(b.name))
          );
          showNotification(`Added supplier "${data.supplier.name}"`);
        }
        closeFormModal();
      } else {
        alert(data.error || `Failed to ${editingSupplier ? 'update' : 'add'} supplier`);
      }
    } catch (err: unknown) {
      alert(
        `Error ${editingSupplier ? 'updating' : 'adding'} supplier: ` +
          (err instanceof Error ? err.message : 'Unknown error')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteSupplier = async (supplier: SupplierItem) => {
    const confirmed = window.confirm(
      `Delete supplier "${supplier.name}"? This cannot be undone.`
    );
    if (!confirmed) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/suppliers/${supplier.id}`, { method: 'DELETE' });
      const data = await res.json();

      if (data.success) {
        setSuppliers((prev) => prev.filter((s) => s.id !== supplier.id));
        showNotification(`Deleted supplier "${supplier.name}"`);
      } else {
        alert(data.error || 'Failed to delete supplier');
      }
    } catch (err: unknown) {
      alert(
        'Error deleting supplier: ' + (err instanceof Error ? err.message : 'Unknown error')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Supplier directory"
        subtitle="Vendors for finished products and raw materials used in production"
        actions={
          <Button size="sm" onClick={openAddModal}>
            <Plus className="w-4 h-4" /> Add supplier
          </Button>
        }
      />

      {toastMessage && (
        <div className="bg-success-soft border border-success-soft-border text-success text-xs font-semibold px-4 py-3 rounded-sm flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex-1 max-w-md">
          <ServerSearchBar
            value={search}
            onSearch={handleSearch}
            isLoading={isSearching}
            placeholder="Search suppliers by name, contact or phone..."
            itemCount={suppliers.length}
            itemLabel="suppliers"
          />
        </div>

        <div className="flex items-center gap-1 bg-surface-hover p-1 rounded-sm border border-border shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={cn(
              'p-1.5 rounded-xs transition-colors',
              viewMode === 'grid'
                ? 'bg-surface text-text-primary shadow-xs font-medium'
                : 'text-text-tertiary hover:text-text-secondary'
            )}
            title="Grid view"
            aria-label="Grid view"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={cn(
              'p-1.5 rounded-xs transition-colors',
              viewMode === 'list'
                ? 'bg-surface text-text-primary shadow-xs font-medium'
                : 'text-text-tertiary hover:text-text-secondary'
            )}
            title="List view"
            aria-label="List view"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {suppliers.length === 0 ? (
        <Card className="p-8 text-center text-sm text-text-secondary">
          {search.trim()
            ? `No suppliers found matching "${search}"`
            : 'No suppliers yet. Click "Add supplier" to register your first vendor.'}
        </Card>
      ) : (
        <div className="space-y-4">
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {paginatedSuppliers.map((sup) => (
              <Card
                key={sup.id}
                className="p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm text-text-primary truncate">{sup.name}</h3>
                    {sup.contactPerson && (
                      <p className="text-xs text-text-secondary mt-0.5">Contact: {sup.contactPerson}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {sup.taxId && (
                      <Badge variant="neutral" className="font-mono">
                        {sup.taxId}
                      </Badge>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(sup)}
                      className="p-1.5 rounded-sm hover:bg-surface-hover text-text-secondary"
                      title="Edit supplier"
                      disabled={isSubmitting}
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSupplier(sup)}
                      className="p-1.5 rounded-sm hover:bg-surface-hover text-text-secondary hover:text-danger"
                      title="Delete supplier"
                      disabled={isSubmitting}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  {sup.email && (
                    <div className="flex items-center gap-2 text-text-secondary">
                      <Mail className="w-4 h-4 text-text-tertiary shrink-0" />
                      <span className="truncate">{sup.email}</span>
                    </div>
                  )}
                  {sup.phone && (
                    <div className="flex items-center gap-2 text-text-secondary">
                      <Phone className="w-4 h-4 text-text-tertiary shrink-0" />
                      <span>{sup.phone}</span>
                    </div>
                  )}
                  {sup.address && (
                    <div className="col-span-2 flex items-center gap-2 text-text-secondary">
                      <MapPin className="w-4 h-4 text-text-tertiary shrink-0" />
                      <span>{sup.address}</span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-border grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-text-tertiary block text-2xs">Total purchase orders</span>
                    <span className="font-medium text-text-primary tabular-nums">
                      {sup.totalOrders} POs placed
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-text-tertiary block text-2xs">PO order value</span>
                    <span className="font-semibold text-text-primary tabular-nums">
                      {formatCurrency(sup.totalSpend)}
                    </span>
                  </div>
                  <div>
                    <span className="text-text-tertiary block text-2xs flex items-center gap-1">
                      <Wallet className="w-3 h-3" /> Amount to pay
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        (sup.balanceToPay ?? 0) > 0.01 ? 'text-danger' : 'text-text-primary'
                      }`}
                    >
                      {formatCurrency(sup.balanceToPay ?? 0)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-text-tertiary block text-2xs">Received / paid</span>
                    <span className="font-medium text-text-secondary tabular-nums">
                      {formatCurrency(sup.totalReceived ?? 0)} / {formatCurrency(sup.totalPaid ?? 0)}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-border flex justify-end">
                  <Link href={`/purchasing/suppliers/${sup.id}`}>
                    <Button variant="secondary" size="sm">
                      View supplier ledger <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-hover border-b border-border text-text-tertiary font-medium uppercase tracking-wider text-3xs">
                  <tr>
                    <th className="p-3">Supplier</th>
                    <th className="p-3">Contact Details</th>
                    <th className="p-3">Tax / Reg ID</th>
                    <th className="p-3 text-right">POs Placed</th>
                    <th className="p-3 text-right">PO Order Value</th>
                    <th className="p-3 text-right">Amount to Pay</th>
                    <th className="p-3 text-right">Received / Paid</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedSuppliers.map((sup) => (
                    <tr key={sup.id} className="hover:bg-surface-hover/50 transition-colors">
                      <td className="p-3">
                        <span className="font-semibold text-text-primary block">{sup.name}</span>
                        {sup.contactPerson && (
                          <span className="text-2xs text-text-secondary">Contact: {sup.contactPerson}</span>
                        )}
                      </td>
                      <td className="p-3 text-text-secondary">
                        <div className="space-y-0.5">
                          {sup.phone && (
                            <div className="flex items-center gap-1.5">
                              <Phone className="w-3 h-3 text-text-tertiary shrink-0" />
                              <span>{sup.phone}</span>
                            </div>
                          )}
                          {sup.email && (
                            <div className="flex items-center gap-1.5">
                              <Mail className="w-3 h-3 text-text-tertiary shrink-0" />
                              <span>{sup.email}</span>
                            </div>
                          )}
                          {!sup.phone && !sup.email && <span className="text-text-tertiary">—</span>}
                        </div>
                      </td>
                      <td className="p-3">
                        {sup.taxId ? (
                          <Badge variant="neutral" className="font-mono text-2xs">
                            {sup.taxId}
                          </Badge>
                        ) : (
                          <span className="text-text-tertiary">—</span>
                        )}
                      </td>
                      <td className="p-3 text-right font-medium text-text-primary tabular-nums">
                        {sup.totalOrders}
                      </td>
                      <td className="p-3 text-right font-semibold text-text-primary tabular-nums">
                        {formatCurrency(sup.totalSpend)}
                      </td>
                      <td className="p-3 text-right">
                        <span
                          className={`font-semibold tabular-nums ${
                            (sup.balanceToPay ?? 0) > 0.01 ? 'text-danger' : 'text-text-primary'
                          }`}
                        >
                          {formatCurrency(sup.balanceToPay ?? 0)}
                        </span>
                      </td>
                      <td className="p-3 text-right text-text-secondary tabular-nums whitespace-nowrap">
                        {formatCurrency(sup.totalReceived ?? 0)} / {formatCurrency(sup.totalPaid ?? 0)}
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(sup)}
                            className="p-1.5 rounded-sm hover:bg-surface-hover text-text-secondary"
                            title="Edit supplier"
                            disabled={isSubmitting}
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSupplier(sup)}
                            className="p-1.5 rounded-sm hover:bg-surface-hover text-text-secondary hover:text-danger"
                            title="Delete supplier"
                            disabled={isSubmitting}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <Link href={`/purchasing/suppliers/${sup.id}`}>
                            <Button variant="secondary" size="sm">
                              Ledger <ArrowRight className="w-3 h-3" />
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        <Card className="overflow-hidden">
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
            itemLabel="suppliers"
          />
        </Card>
      </div>
    )}

      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <Card className="w-full max-w-lg p-6 space-y-4 rounded-lg shadow-float">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-text-primary">
                {editingSupplier ? 'Edit supplier' : 'Add supplier'}
              </h2>
              <button
                type="button"
                onClick={closeFormModal}
                className="text-text-tertiary hover:text-text-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="space-y-3 text-sm">
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Supplier name *</label>
                <Input value={formName} onChange={(e) => setFormName(e.target.value)} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Contact person</label>
                  <Input value={formContact} onChange={(e) => setFormContact(e.target.value)} />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Tax ID</label>
                  <Input value={formTaxId} onChange={(e) => setFormTaxId(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Email</label>
                  <Input type="email" value={formEmail} onChange={(e) => setFormEmail(e.target.value)} />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Phone</label>
                  <Input value={formPhone} onChange={(e) => setFormPhone(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Address</label>
                <Input value={formAddress} onChange={(e) => setFormAddress(e.target.value)} />
              </div>
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Notes</label>
                <Input value={formNotes} onChange={(e) => setFormNotes(e.target.value)} />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={closeFormModal}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving…' : editingSupplier ? 'Save changes' : 'Save supplier'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
