'use client';

import React, { useMemo, useState } from 'react';
import { BadgePercent, Plus, Pencil, Trash2, X, CheckCircle } from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { formatPromoLabel } from '@/lib/promo-codes';

import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ModalFrame } from '@/components/ui/ModalFrame';
export interface PromoCodeRecord {
  id: string;
  code: string;
  description: string | null;
  discountType: string;
  discountValue: number;
  isActive: boolean;
  validFrom: string | null;
  validUntil: string | null;
  maxUses: number | null;
  usedCount: number;
  minOrderAmount: number;
  createdAt: string;
}

interface PromoCodesClientPageProps {
  initialPromoCodes: PromoCodeRecord[];
}

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Date(value).toISOString().split('T')[0];
}

function emptyForm() {
  return {
    code: '',
    description: '',
    discountType: 'PERCENT',
    discountValue: '10',
    isActive: true,
    validFrom: '',
    validUntil: '',
    maxUses: '',
    minOrderAmount: '0',
  };
}

export function PromoCodesClientPage({ initialPromoCodes }: PromoCodesClientPageProps) {
  const confirmAction = useConfirm();
  const [promoCodes, setPromoCodes] = useState<PromoCodeRecord[]>(initialPromoCodes);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeCount = useMemo(
    () => promoCodes.filter((promo) => promo.isActive).length,
    [promoCodes]
  );

  const {
    paginatedItems: paginatedPromoCodes,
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
  } = usePagination(promoCodes, { initialPageSize: 10 });

  const showNotification = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm(emptyForm());
    setErrorMessage(null);
    setShowModal(true);
  };

  const openEditModal = (promo: PromoCodeRecord) => {
    setEditingId(promo.id);
    setForm({
      code: promo.code,
      description: promo.description || '',
      discountType: promo.discountType,
      discountValue: String(promo.discountValue),
      isActive: promo.isActive,
      validFrom: promo.validFrom ? promo.validFrom.split('T')[0] : '',
      validUntil: promo.validUntil ? promo.validUntil.split('T')[0] : '',
      maxUses: promo.maxUses !== null ? String(promo.maxUses) : '',
      minOrderAmount: String(promo.minOrderAmount),
    });
    setErrorMessage(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    const payload = {
      code: form.code,
      description: form.description || null,
      discountType: form.discountType,
      discountValue: parseFloat(form.discountValue),
      isActive: form.isActive,
      validFrom: form.validFrom || null,
      validUntil: form.validUntil || null,
      maxUses: form.maxUses ? parseInt(form.maxUses, 10) : null,
      minOrderAmount: parseFloat(form.minOrderAmount) || 0,
    };

    try {
      const res = await fetch(editingId ? `/api/promo-codes/${editingId}` : '/api/promo-codes', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save promo code');
      }

      const saved: PromoCodeRecord = {
        ...data.promoCode,
        validFrom: data.promoCode.validFrom ? new Date(data.promoCode.validFrom).toISOString() : null,
        validUntil: data.promoCode.validUntil ? new Date(data.promoCode.validUntil).toISOString() : null,
        createdAt: data.promoCode.createdAt
          ? new Date(data.promoCode.createdAt).toISOString()
          : new Date().toISOString(),
      };

      setPromoCodes((prev) =>
        editingId ? prev.map((promo) => (promo.id === editingId ? saved : promo)) : [saved, ...prev]
      );
      setShowModal(false);
      showNotification(editingId ? 'Promo code updated' : 'Promo code created');
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save promo code');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (promo: PromoCodeRecord) => {
    if (!(await confirmAction({ title: `Delete promo code ${promo.code}?`, tone: 'danger', confirmLabel: 'Delete' }))) return;

    try {
      const res = await fetch(`/api/promo-codes/${promo.id}`, { method: 'DELETE' });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete promo code');
      }

      setPromoCodes((prev) => prev.filter((item) => item.id !== promo.id));
      showNotification(`Deleted ${promo.code}`);
    } catch (err: any) {
      showNotification(err.message || 'Failed to delete promo code');
    }
  };

  const toggleActive = async (promo: PromoCodeRecord) => {
    try {
      const res = await fetch(`/api/promo-codes/${promo.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !promo.isActive }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update promo code');
      }

      setPromoCodes((prev) =>
        prev.map((item) =>
          item.id === promo.id ? { ...item, isActive: data.promoCode.isActive } : item
        )
      );
    } catch (err: any) {
      showNotification(err.message || 'Failed to update promo code');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Promo codes"
        subtitle="Create retail discount codes that cashiers can apply at checkout"
        actions={
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="w-4 h-4" /> Add promo code
          </Button>
        }
      />

      {toastMessage && (
        <div className="bg-surface border border-border border-l-[3px] border-l-ok text-text-primary text-xs p-2.5 rounded-md flex items-center gap-2 [&>svg]:text-ok">
          <CheckCircle className="w-4 h-4 shrink-0" />
          {toastMessage}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-4">
          <p className="text-2xs text-text-tertiary uppercase tracking-wide">Total codes</p>
          <p className="text-2xl font-semibold text-text-primary tabular-nums">{promoCodes.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-2xs text-text-tertiary uppercase tracking-wide">Active</p>
          <p className="text-2xl font-semibold text-success tabular-nums">{activeCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-2xs text-text-tertiary uppercase tracking-wide">Total redemptions</p>
          <p className="text-2xl font-semibold text-text-primary tabular-nums">
            {promoCodes.reduce((sum, promo) => sum + promo.usedCount, 0)}
          </p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table w-full text-xs">
            <thead className="bg-canvas border-b border-border text-text-secondary">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Code</th>
                <th className="text-left px-4 py-3 font-medium">Discount</th>
                <th className="text-left px-4 py-3 font-medium">Validity</th>
                <th className="text-left px-4 py-3 font-medium">Usage</th>
                <th className="text-left px-4 py-3 font-medium">Min order</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {promoCodes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-text-secondary">
                    No promo codes yet. Create one for retail checkout.
                  </td>
                </tr>
              ) : (
                paginatedPromoCodes.map((promo) => (
                  <tr key={promo.id} className="border-b border-border last:border-b-0">
                    <td data-label="Code" className="px-4 py-3">
                      <div className="font-mono font-semibold text-text-primary">{promo.code}</div>
                      {promo.description && (
                        <div className="text-2xs text-text-secondary mt-0.5">{promo.description}</div>
                      )}
                    </td>
                    <td data-label="Discount" className="px-4 py-3 text-text-primary md:whitespace-nowrap">
                      {formatPromoLabel(promo)}
                    </td>
                    <td data-label="Validity" className="px-4 py-3 text-text-secondary md:whitespace-nowrap">
                      {promo.validFrom || promo.validUntil ? (
                        <>
                          {formatDate(promo.validFrom)} → {formatDate(promo.validUntil)}
                        </>
                      ) : (
                        'No expiry'
                      )}
                    </td>
                    <td data-label="Usage" className="px-4 py-3 text-text-secondary tabular-nums">
                      {promo.usedCount}
                      {promo.maxUses !== null ? ` / ${promo.maxUses}` : ' / ∞'}
                    </td>
                    <td data-label="Min order" className="px-4 py-3 text-text-secondary tabular-nums">
                      {promo.minOrderAmount > 0 ? formatCurrency(promo.minOrderAmount) : '—'}
                    </td>
                    <td data-label="Status" className="px-4 py-3">
                      <button onClick={() => toggleActive(promo)}>
                        {promo.isActive ? (
                          <Badge variant="success">Active</Badge>
                        ) : (
                          <Badge variant="neutral">Inactive</Badge>
                        )}
                      </button>
                    </td>
                    <td data-label="" data-cell="actions" className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => openEditModal(promo)}
                          className="inline-flex size-9 items-center justify-center rounded-md hover:bg-surface-hover text-text-secondary"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(promo)}
                          className="inline-flex size-9 items-center justify-center rounded-md hover:bg-danger-soft text-text-secondary hover:text-danger"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {promoCodes.length > 0 && (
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
            itemLabel="codes"
          />
        )}
      </Card>

      {showModal && (
        <ModalFrame title="Promo code" onClose={() => setShowModal(false)} className="md:max-w-lg">
          <div>
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BadgePercent className="w-5 h-5 text-accent" />
                <h2 className="text-base font-semibold text-text-primary">
                  {editingId ? 'Edit promo code' : 'Add promo code'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close"
                className="-mr-2 size-10 rounded-md hover:bg-surface-hover text-text-tertiary hover:text-text-primary flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {errorMessage && (
                <div className="bg-danger-soft border border-danger-soft-border text-danger text-xs p-2.5 rounded-sm">
                  {errorMessage}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="text-xs font-medium text-text-secondary block mb-1">
                    Code <span className="text-danger">*</span>
                  </label>
                  <Input aria-label="Code"
                    value={form.code}
                    onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))}
                    placeholder="e.g. WELCOME10"
                    className="font-mono uppercase"
                    required
                  />
                </div>

                <div className="col-span-2">
                  <label className="text-xs font-medium text-text-secondary block mb-1">Description</label>
                  <Input aria-label="Description"
                    value={form.description}
                    onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder="Optional note for admins"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1">Discount type</label>
                  <Select aria-label="Discount type"
                    value={form.discountType}
                    onChange={(e) => setForm((prev) => ({ ...prev, discountType: e.target.value }))}
                  >
                    <option value="PERCENT">Percentage (%)</option>
                    <option value="FLAT">Flat amount (Rs.)</option>
                  </Select>
                </div>

                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1">
                    {form.discountType === 'PERCENT' ? 'Discount (%)' : 'Discount amount (Rs.)'}
                  </label>
                  <Input
                    type="number"
                    min={form.discountType === 'PERCENT' ? 0.1 : 1}
                    step={form.discountType === 'PERCENT' ? 0.1 : 1}
                    max={form.discountType === 'PERCENT' ? 100 : undefined}
                    value={form.discountValue}
                    onChange={(e) => setForm((prev) => ({ ...prev, discountValue: e.target.value }))}
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1">Valid from</label>
                  <Input aria-label="Valid from"
                    type="date"
                    value={form.validFrom}
                    onChange={(e) => setForm((prev) => ({ ...prev, validFrom: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1">Valid until</label>
                  <Input aria-label="Valid until"
                    type="date"
                    value={form.validUntil}
                    onChange={(e) => setForm((prev) => ({ ...prev, validUntil: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1">Max uses</label>
                  <Input aria-label="Max uses"
                    type="number"
                    min={1}
                    value={form.maxUses}
                    onChange={(e) => setForm((prev) => ({ ...prev, maxUses: e.target.value }))}
                    placeholder="Unlimited"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1">Min order (Rs.)</label>
                  <Input aria-label="Min order (Rs.)"
                    type="number"
                    min={0}
                    step={1}
                    value={form.minOrderAmount}
                    onChange={(e) => setForm((prev) => ({ ...prev, minOrderAmount: e.target.value }))}
                  />
                </div>

                <div className="col-span-2">
                  <label className="flex items-center gap-2 text-xs text-text-secondary">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                    />
                    Active for retail checkout
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setShowModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving…' : editingId ? 'Save changes' : 'Create promo code'}
                </Button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}
