'use client';

import React, { useEffect, useState } from 'react';
import { Store, CheckCircle, Percent } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAppRole } from '@/hooks/use-app-role';
import { hasPermission } from '@/lib/permissions';
import { DEFAULT_STORE_PROFILE } from '@/lib/store-settings';

type StoreSettingsPayload = {
  storeName?: string | null;
  storePhone?: string | null;
  storeAddress?: string | null;
  storeTaxId?: string | null;
  defaultWholesaleDiscountPercent?: number;
};

export default function StoreSettingsPage() {
  const { role, isLoading: roleLoading } = useAppRole();
  const canManageWholesaleDefaults = role ? hasPermission(role, 'canManageCreditLimits') : false;

  const [storeName, setStoreName] = useState(DEFAULT_STORE_PROFILE.storeName);
  const [phone, setPhone] = useState(DEFAULT_STORE_PROFILE.storePhone);
  const [address, setAddress] = useState(DEFAULT_STORE_PROFILE.storeAddress);
  const [taxId, setTaxId] = useState('');

  const [defaultWholesaleDiscount, setDefaultWholesaleDiscount] = useState('20');
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingDiscount, setSavingDiscount] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [discountToast, setDiscountToast] = useState<string | null>(null);
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [profileToast, setProfileToast] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/settings/store')
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          const s = data.settings as StoreSettingsPayload;
          setStoreName(s.storeName ?? '');
          setPhone(s.storePhone ?? '');
          setAddress(s.storeAddress ?? '');
          setTaxId(s.storeTaxId ?? '');
          setDefaultWholesaleDiscount(String(s.defaultWholesaleDiscountPercent ?? 20));
        }
      })
      .finally(() => setLoadingSettings(false));
  }, []);

  const handleSaveDefaultDiscount = async () => {
    const value = parseFloat(defaultWholesaleDiscount);
    if (Number.isNaN(value) || value < 0 || value > 100) {
      setDiscountError('Default discount must be between 0 and 100.');
      return;
    }

    setSavingDiscount(true);
    setDiscountError(null);
    setDiscountToast(null);

    try {
      const res = await fetch('/api/settings/store', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultWholesaleDiscountPercent: value }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save default discount');
      }

      setDefaultWholesaleDiscount(String(data.settings.defaultWholesaleDiscountPercent));
      setDiscountToast(`Default wholesale discount set to ${value}%`);
    } catch (err: unknown) {
      setDiscountError(
        err instanceof Error ? err.message : 'Failed to save default discount'
      );
    } finally {
      setSavingDiscount(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!storeName.trim()) {
      setProfileError('Store / company name is required.');
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    setProfileToast(null);

    try {
      const res = await fetch('/api/settings/store', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeName: storeName.trim(),
          storePhone: phone.trim(),
          storeAddress: address.trim(),
          storeTaxId: taxId.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save business profile');
      }

      const s = data.settings as StoreSettingsPayload;
      setStoreName(s.storeName ?? '');
      setPhone(s.storePhone ?? '');
      setAddress(s.storeAddress ?? '');
      setTaxId(s.storeTaxId ?? '');
      setProfileToast('Business profile saved.');
    } catch (err: unknown) {
      setProfileError(err instanceof Error ? err.message : 'Failed to save business profile');
    } finally {
      setSavingProfile(false);
    }
  };

  if (roleLoading || !role || loadingSettings) {
    return <div className="p-6 text-sm text-text-secondary">Loading store settings...</div>;
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader
        title="Store configuration"
        subtitle="Business profile and wholesale defaults"
      />

      {canManageWholesaleDefaults && (
        <Card className="p-5 space-y-4">
          <h2 className="font-semibold text-sm text-text-primary border-b border-border pb-3 flex items-center gap-2">
            <Percent className="w-4 h-4 text-text-secondary" /> Wholesale defaults
          </h2>

          <p className="text-xs text-text-secondary">
            New wholesale dealer accounts automatically receive this discount percentage.
            You can still override the discount on each customer&apos;s account page.
          </p>

          {discountError && (
            <div className="bg-danger-soft border border-danger-soft-border text-danger text-xs p-2.5 rounded-sm">
              {discountError}
            </div>
          )}

          {discountToast && (
            <div className="bg-success-soft border border-success-soft-border text-success text-xs p-2.5 rounded-sm">
              {discountToast}
            </div>
          )}

          <div className="max-w-xs">
            <label className="text-xs text-text-secondary block mb-1 font-medium">
              Default wholesale discount (%)
            </label>
            <Input aria-label="Default wholesale discount (%)"
              type="number"
              min={0}
              max={100}
              step={0.1}
              value={defaultWholesaleDiscount}
              onChange={(e) => setDefaultWholesaleDiscount(e.target.value)}
              className="font-mono"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <Button onClick={handleSaveDefaultDiscount} disabled={savingDiscount}>
              <CheckCircle className="w-4 h-4" />
              {savingDiscount ? 'Saving...' : 'Save wholesale default'}
            </Button>
          </div>
        </Card>
      )}

      <Card className="p-5 space-y-5">
        <h2 className="font-semibold text-sm text-text-primary border-b border-border pb-3 flex items-center gap-2">
          <Store className="w-4 h-4 text-text-secondary" /> Business profile
        </h2>

        {profileError && (
          <div className="bg-danger-soft border border-danger-soft-border text-danger text-xs p-2.5 rounded-sm">
            {profileError}
          </div>
        )}

        {profileToast && (
          <div className="bg-success-soft border border-success-soft-border text-success text-xs p-2.5 rounded-sm">
            {profileToast}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-text-secondary block mb-1 font-medium">
              Store / company name *
            </label>
            <Input aria-label="Store / company name" type="text" value={storeName} onChange={(e) => setStoreName(e.target.value)} />
          </div>

          <div>
            <label className="text-xs text-text-secondary block mb-1 font-medium">
              Tax ID / VAT reg. number
            </label>
            <Input aria-label="Tax ID / VAT reg. number"
              type="text"
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
              className="font-mono"
            />
          </div>

          <div>
            <label className="text-xs text-text-secondary block mb-1 font-medium">
              Telephone hotline
            </label>
            <Input aria-label="Telephone hotline" type="text" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>

          <div>
            <label className="text-xs text-text-secondary block mb-1 font-medium">
              Physical store address
            </label>
            <Input aria-label="Physical store address" type="text" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
        </div>

        <div className="pt-4 flex justify-end">
          <Button onClick={handleSaveProfile} disabled={savingProfile}>
            <CheckCircle className="w-4 h-4" />
            {savingProfile ? 'Saving…' : 'Save configuration'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
