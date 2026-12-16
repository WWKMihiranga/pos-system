'use client';

import React, { useState } from 'react';
import { X, Building2, PlusCircle, Save } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ModalFrame } from '@/components/ui/ModalFrame';

export interface WholesaleDealerRecord {
  id: string;
  name: string;
  businessName?: string | null;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  taxId?: string | null;
  creditLimit: number;
  currentBalance: number;
  wholesaleDiscountPercent?: number;
  notes?: string | null;
}

type DealerAccountModalProps = {
  onClose: () => void;
  /** When set, modal edits this dealer instead of creating a new one. */
  customer?: WholesaleDealerRecord | null;
  showCreditFields?: boolean;
  onCustomerCreated?: (customer: WholesaleDealerRecord) => void;
  onCustomerUpdated?: (customer: WholesaleDealerRecord) => void;
};

export function DealerAccountModal({
  onClose,
  customer,
  showCreditFields = false,
  onCustomerCreated,
  onCustomerUpdated,
}: DealerAccountModalProps) {
  const isEdit = Boolean(customer?.id);

  const [businessName, setBusinessName] = useState(
    () => customer?.businessName || customer?.name || ''
  );
  const [contactPerson, setContactPerson] = useState(() => customer?.contactPerson || '');
  const [phone, setPhone] = useState(() => customer?.phone || '');
  const [email, setEmail] = useState(() => customer?.email || '');
  const [address, setAddress] = useState(() => customer?.address || '');
  const [taxId, setTaxId] = useState(() => customer?.taxId || '');
  const [creditLimit, setCreditLimit] = useState(() =>
    customer ? String(customer.creditLimit ?? 0) : '500000'
  );
  const [wholesaleDiscountPercent, setWholesaleDiscountPercent] = useState(() =>
    customer ? String(customer.wholesaleDiscountPercent ?? 0) : ''
  );
  const [notes, setNotes] = useState(() => customer?.notes || '');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) {
      setErrorMessage('Business name is required.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    const payload: Record<string, unknown> = {
      name: businessName.trim(),
      businessName: businessName.trim(),
      contactPerson: contactPerson.trim() || null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      address: address.trim() || null,
      taxId: taxId.trim() || null,
      notes: notes.trim() || null,
    };

    if (showCreditFields || !isEdit) {
      payload.creditLimit = parseFloat(creditLimit) || 0;
    }
    if (showCreditFields && wholesaleDiscountPercent !== '') {
      payload.wholesaleDiscountPercent = parseFloat(wholesaleDiscountPercent) || 0;
    }

    try {
      const res = await fetch(
        isEdit ? `/api/customers/${customer!.id}` : '/api/customers',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            isEdit
              ? payload
              : {
                  customerType: 'WHOLESALE',
                  ...payload,
                }
          ),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Failed to ${isEdit ? 'update' : 'create'} dealer account`);
      }

      const saved: WholesaleDealerRecord = data.customer ?? data;
      if (!saved?.id) {
        throw new Error('Invalid response from server');
      }

      if (isEdit) {
        onCustomerUpdated?.(saved);
      } else {
        onCustomerCreated?.(saved);
      }
      onClose();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : `Failed to ${isEdit ? 'update' : 'create'} dealer account`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalFrame
      title={isEdit ? 'Edit wholesale dealer' : 'Add wholesale dealer account'}
      onClose={onClose}
      className="md:max-w-lg"
    >
        <div className="flex min-h-0 flex-col">
          <div className="p-4 border-b border-border flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-accent" />
              <h2 className="text-base font-semibold text-text-primary">
                {isEdit ? 'Edit wholesale dealer' : 'Add wholesale dealer account'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-sm hover:bg-surface-hover text-text-tertiary hover:text-text-primary flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
            {errorMessage && (
              <div className="bg-danger-soft border border-danger-soft-border text-danger text-xs p-2.5 rounded-sm">
                {errorMessage}
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1">
                Business / Company Name <span className="text-danger">*</span>
              </label>
              <input aria-label="Business / Company Name"
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Apex Motors (Pvt) Ltd"
                className="w-full rounded-md border border-border-strong bg-surface px-3 py-2.5 text-sm text-text-primary outline-none focus:border-ink focus:ring-3 focus:ring-ink/10"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-text-secondary block mb-1">
                  Contact Person
                </label>
                <input aria-label="Contact Person"
                  type="text"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className="w-full rounded-md border border-border-strong bg-surface px-3 py-2.5 text-sm text-text-primary outline-none focus:border-ink focus:ring-3 focus:ring-ink/10"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-text-secondary block mb-1">Phone</label>
                <input aria-label="Phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-md border border-border-strong bg-surface px-3 py-2.5 text-sm text-text-primary outline-none focus:border-ink focus:ring-3 focus:ring-ink/10"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-text-secondary block mb-1">Email</label>
                <input aria-label="Email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-md border border-border-strong bg-surface px-3 py-2.5 text-sm text-text-primary outline-none focus:border-ink focus:ring-3 focus:ring-ink/10"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-text-secondary block mb-1">Tax / VAT ID</label>
                <input aria-label="Tax / VAT ID"
                  type="text"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  className="w-full rounded-md border border-border-strong bg-surface px-3 py-2.5 text-sm text-text-primary outline-none focus:border-ink focus:ring-3 focus:ring-ink/10"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1">Address</label>
              <input aria-label="Address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-md border border-border-strong bg-surface px-3 py-2.5 text-sm text-text-primary outline-none focus:border-ink focus:ring-3 focus:ring-ink/10"
              />
            </div>

            {(showCreditFields || !isEdit) && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-text-secondary block mb-1">
                    Credit limit (Rs.)
                  </label>
                  <input aria-label="Credit limit (Rs.)"
                    type="number"
                    min={0}
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                    className="w-full bg-canvas border border-border text-xs text-text-primary px-3 py-2 rounded-sm outline-none focus:border-accent tabular-nums"
                  />
                </div>
                {showCreditFields && (
                  <div>
                    <label className="text-xs font-medium text-text-secondary block mb-1">
                      Wholesale discount (%)
                    </label>
                    <input aria-label="Wholesale discount (%)"
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      value={wholesaleDiscountPercent}
                      onChange={(e) => setWholesaleDiscountPercent(e.target.value)}
                      className="w-full bg-canvas border border-border text-xs text-text-primary px-3 py-2 rounded-sm outline-none focus:border-accent tabular-nums"
                    />
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-text-secondary block mb-1">Notes</label>
              <input aria-label="Notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-md border border-border-strong bg-surface px-3 py-2.5 text-sm text-text-primary outline-none focus:border-ink focus:ring-3 focus:ring-ink/10"
              />
            </div>

            <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isEdit ? <Save className="w-4 h-4" /> : <PlusCircle className="w-4 h-4" />}
                {isSubmitting ? 'Saving…' : isEdit ? 'Save changes' : 'Create dealer account'}
              </Button>
            </div>
          </form>
        </div>
    </ModalFrame>
  );
}
