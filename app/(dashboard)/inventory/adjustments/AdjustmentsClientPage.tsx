'use client';

import React, { useMemo, useState } from 'react';
import { ShieldAlert, Plus, CheckCircle, Warehouse, ShoppingCart, Building2 } from 'lucide-react';
import { StockAdjustmentType, StockLocation } from '@/types';
import { INVENTORY_LAYERS, getStockLocationFullLabel } from '@/lib/inventory-labels';
import { StockLocationBadge } from '@/components/inventory/InventoryLocationBadge';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';

import { toast } from '@/lib/toast';
interface VariantItem {
  id: string;
  sku: string;
  color: string;
  size: string;
  centralStock: number;
  retailStock: number;
  wholesaleStock: number;
  product: { name: string };
}

interface AdjustmentRecord {
  id: string;
  location: StockLocation;
  type: StockAdjustmentType;
  quantity: number;
  reason: string;
  createdAt: string | Date;
  variant: VariantItem;
  user?: { name: string } | null;
}

interface AdjustmentsClientPageProps {
  initialVariants: VariantItem[];
  initialAdjustments: AdjustmentRecord[];
}

const LOCATION_OPTIONS: Array<{ id: StockLocation; icon: typeof Warehouse }> = [
  { id: 'CENTRAL', icon: Warehouse },
  { id: 'RETAIL', icon: ShoppingCart },
  { id: 'WHOLESALE', icon: Building2 },
];

function getPoolStock(variant: VariantItem, location: StockLocation) {
  if (location === 'CENTRAL') return variant.centralStock;
  if (location === 'RETAIL') return variant.retailStock;
  return variant.wholesaleStock;
}

function formatDate(value: string | Date) {
  const date = new Date(value);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function typeBadgeVariant(type: StockAdjustmentType) {
  if (type === 'IN' || type === 'RETURN') return 'success';
  if (type === 'OUT' || type === 'DAMAGE') return 'danger';
  return 'neutral';
}

export function AdjustmentsClientPage({
  initialVariants,
  initialAdjustments,
}: AdjustmentsClientPageProps) {
  const [variants, setVariants] = useState<VariantItem[]>(initialVariants);
  const [adjustments, setAdjustments] = useState<AdjustmentRecord[]>(initialAdjustments);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedAdjustments,
  } = usePagination(adjustments, { initialPageSize: 15 });

  const [variantId, setVariantId] = useState(initialVariants[0]?.id || '');
  const [location, setLocation] = useState<StockLocation>('CENTRAL');
  const [type, setType] = useState<StockAdjustmentType>('CORRECTION');
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const selectedVariant = variants.find((v) => v.id === variantId);
  const availableAtLocation = selectedVariant ? getPoolStock(selectedVariant, location) : 0;

  const showNotification = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const quantityHint = useMemo(() => {
    if (type === 'CORRECTION') return 'Use + or − for audit corrections';
    if (type === 'OUT' || type === 'DAMAGE') return 'Stock will be removed from the selected inventory';
    return 'Stock will be added to the selected inventory';
  }, [type]);

  const handleAddAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variantId || !reason.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/inventory/adjustments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variantId,
          location,
          type,
          quantity,
          reason,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setAdjustments((prev) => [data.adjustment, ...prev]);
        if (data.updatedVariant) {
          setVariants((prev) =>
            prev.map((v) =>
              v.id === data.updatedVariant.id
                ? {
                    ...v,
                    centralStock: data.updatedVariant.centralStock,
                    retailStock: data.updatedVariant.retailStock,
                    wholesaleStock: data.updatedVariant.wholesaleStock,
                  }
                : v
            )
          );
        }
        setReason('');
        showNotification(
          `Adjusted ${getStockLocationFullLabel(location)} for ${data.adjustment.variant.sku}`
        );
      } else {
        toast.error(data.error || 'Failed to save adjustment');
      }
    } catch (err: any) {
      toast.error('Error: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Stock adjustments"
        subtitle="Record corrections, damage, returns and manual stock updates against a specific inventory pool"
      />

      {toastMessage && (
        <div className="bg-surface border border-border border-l-[3px] border-l-ok text-text-primary text-xs font-semibold px-4 py-3 rounded-md flex items-center gap-2 [&>svg]:text-ok">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="p-5 space-y-4">
          <h2 className="font-semibold text-sm text-text-primary flex items-center gap-2 border-b border-border pb-3">
            <Plus className="w-4 h-4 text-text-secondary" /> New adjustment entry
          </h2>

          <form onSubmit={handleAddAdjustment} className="space-y-4 text-sm">
            <div>
              <label className="text-text-secondary block mb-1 text-xs font-medium">Inventory pool *</label>
              <Select aria-label="Inventory pool"
                value={location}
                onChange={(e) => setLocation(e.target.value as StockLocation)}
              >
                {LOCATION_OPTIONS.map(({ id }) => (
                  <option key={id} value={id}>
                    {INVENTORY_LAYERS[id].label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="text-text-secondary block mb-1 text-xs font-medium">Product variant *</label>
              <Select aria-label="Product variant" value={variantId} onChange={(e) => setVariantId(e.target.value)} required>
                {variants.length === 0 ? (
                  <option value="">No variants available</option>
                ) : (
                  variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.sku} — {v.product.name} ({v.color}/{v.size})
                    </option>
                  ))
                )}
              </Select>
              {selectedVariant && (
                <p className="text-2xs text-text-tertiary mt-1.5">
                  Available in {INVENTORY_LAYERS[location].shortLabel}:{' '}
                  <span className="font-semibold text-text-primary tabular-nums">{availableAtLocation} pcs</span>
                </p>
              )}
            </div>

            <div>
              <label className="text-text-secondary block mb-1 text-xs font-medium">Adjustment type *</label>
              <Select aria-label="Adjustment type" value={type} onChange={(e) => setType(e.target.value as StockAdjustmentType)}>
                <option value="IN">Stock IN (+) Add stock</option>
                <option value="OUT">Stock OUT (−) Remove stock</option>
                <option value="CORRECTION">Audit count correction (+/−)</option>
                <option value="DAMAGE">Damaged / defective (−)</option>
                <option value="RETURN">Customer return (+)</option>
              </Select>
            </div>

            <div>
              <label className="text-text-secondary block mb-1 text-xs font-medium">Quantity *</label>
              <input aria-label="Quantity"
                type="number"
                value={quantity}
                onChange={(e) => setQuantity(parseInt(e.target.value, 10) || 0)}
                min={type === 'CORRECTION' ? undefined : 1}
                className="w-full rounded-sm border border-border bg-surface px-3 py-2 text-sm tabular-nums text-text-primary outline-none transition-colors focus:border-accent focus:ring-1 focus:ring-accent"
              />
              <p className="text-2xs text-text-tertiary mt-1">{quantityHint}</p>
            </div>

            <div>
              <label className="text-text-secondary block mb-1 text-xs font-medium">Audit reason / justification *</label>
              <textarea aria-label="Audit reason / justification"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                required
                placeholder="e.g. Physical inventory discrepancy found during weekly audit"
                className="w-full rounded-sm border border-border bg-surface p-3 text-sm text-text-primary outline-none transition-colors focus:border-accent focus:ring-1 focus:ring-accent"
              />
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting || !variantId}>
              <CheckCircle className="w-4 h-4" /> {isSubmitting ? 'Saving…' : 'Save stock adjustment'}
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-2 overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h2 className="font-semibold text-sm text-text-primary flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-text-secondary" /> Recent adjustment history
            </h2>
            <span className="text-xs text-text-secondary">{adjustments.length} records</span>
          </div>

          <div className="overflow-x-auto">
            <table className="data-table w-full text-sm text-left">
              <thead className="bg-canvas text-text-secondary text-xs border-b border-border">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Date / time</th>
                  <th className="py-2.5 px-4 font-medium">Inventory</th>
                  <th className="py-2.5 px-4 font-medium">SKU / item</th>
                  <th className="py-2.5 px-4 font-medium text-center">Type</th>
                  <th className="py-2.5 px-4 font-medium text-center">Qty delta</th>
                  <th className="py-2.5 px-4 font-medium">Reason</th>
                  <th className="py-2.5 px-4 font-medium">Staff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {adjustments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-text-tertiary text-xs">
                      No stock adjustments recorded yet.
                    </td>
                  </tr>
                ) : (
                  paginatedAdjustments.map((a) => (
                    <tr key={a.id} className="hover:bg-surface-hover transition-colors">
                      <td data-label="Date / time" className="py-2.5 px-4 text-text-secondary whitespace-nowrap">
                        {formatDate(a.createdAt)}
                      </td>
                      <td data-label="Inventory" className="py-2.5 px-4">
                        <StockLocationBadge location={a.location} />
                      </td>
                      <td data-label="SKU / item" className="py-2.5 px-4">
                        <div className="font-mono text-text-primary">{a.variant.sku}</div>
                        <div className="text-xs text-text-secondary">{a.variant.product.name}</div>
                      </td>
                      <td data-label="Type" className="py-2.5 px-4 text-center">
                        <Badge variant={typeBadgeVariant(a.type)}>{a.type}</Badge>
                      </td>
                      <td data-label="Qty delta" className="py-2.5 px-4 text-center tabular-nums font-medium">
                        <span className={a.quantity > 0 ? 'text-success' : 'text-danger'}>
                          {a.quantity > 0 ? `+${a.quantity}` : a.quantity}
                        </span>
                      </td>
                      <td data-label="Reason" className="py-2.5 px-4 text-text-secondary">{a.reason}</td>
                      <td data-label="Staff" className="py-2.5 px-4 text-text-secondary">{a.user?.name || '—'}</td>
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
            itemLabel="records"
          />
        </Card>
      </div>
    </div>
  );
}
