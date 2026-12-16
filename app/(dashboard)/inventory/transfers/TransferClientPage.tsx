'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  ArrowRight,
  Search,
  CheckCircle,
  Building2,
  ShoppingCart,
  Warehouse,
  History,
  X,
  Package,
} from 'lucide-react';
import { StockTransferRecord, StockLocation } from '@/types';
import { formatCurrency } from '@/lib/pricing-engine';
import { variantCatalogPrice, variantWholesalePrice } from '@/lib/variant-catalog-price';
import { INVENTORY_LAYERS, getStockLocationFullLabel } from '@/lib/inventory-labels';
import { InventoryFlowLegend } from '@/components/inventory/InventoryFlowLegend';
import { StockLocationBadge } from '@/components/inventory/InventoryLocationBadge';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { ServerSearchBar } from '@/components/ui/ServerSearchBar';
import { usePagination } from '@/hooks/use-pagination';

import { toast } from '@/lib/toast';
import { ModalFrame } from '@/components/ui/ModalFrame';
interface VariantItem {
  id: string;
  sku: string;
  color: string;
  size: string;
  retailPrice: number;
  wholesalePrice: number;
  costPrice: number;
  centralStock: number;
  retailStock: number;
  wholesaleStock: number;
  stockQuantity: number;
  product: {
    name: string;
    sourceType?: string;
  };
}

interface TransferClientPageProps {
  initialVariants: VariantItem[];
  initialTransfers: StockTransferRecord[];
}

function stockAtLocation(variant: VariantItem | undefined, loc: StockLocation): number {
  if (!variant) return 0;
  if (loc === 'CENTRAL') return variant.centralStock;
  if (loc === 'RETAIL') return variant.retailStock;
  return variant.wholesaleStock;
}

/** Suggested qty when opening or changing source — never above what is in the pool. */
function defaultTransferQuantity(available: number): number {
  if (available <= 0) return 0;
  return Math.min(5, available);
}

export function TransferClientPage({
  initialVariants,
  initialTransfers,
}: TransferClientPageProps) {
  const [variants, setVariants] = useState<VariantItem[]>(initialVariants);
  const [transfers, setTransfers] = useState<StockTransferRecord[]>(initialTransfers);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    setIsSearching(true);
    try {
      const res = await fetch(`/api/inventory/transfer?search=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        setTransfers(data.transfers || []);
      }
    } catch (err) {
      console.error('Failed to search stock transfers:', err);
    } finally {
      setIsSearching(false);
    }
  };

  // Form State
  const [selectedVariantId, setSelectedVariantId] = useState<string>(variants[0]?.id || '');
  const [sourceLoc, setSourceLoc] = useState<StockLocation>('CENTRAL');
  const [destLoc, setDestLoc] = useState<StockLocation>('RETAIL');
  const [quantity, setQuantity] = useState<number>(() =>
    defaultTransferQuantity(stockAtLocation(initialVariants[0], 'CENTRAL'))
  );
  const [notes, setNotes] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showNotification = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const selectedVariantObj = variants.find((v) => v.id === selectedVariantId);

  const availableSourceStock = stockAtLocation(selectedVariantObj, sourceLoc);

  useEffect(() => {
    if (!showTransferModal) return;
    setQuantity((prev) => {
      const suggested = defaultTransferQuantity(availableSourceStock);
      if (availableSourceStock <= 0) return 0;
      if (prev > availableSourceStock || prev < 1) return suggested;
      return prev;
    });
  }, [showTransferModal, selectedVariantId, sourceLoc, availableSourceStock]);

  const totalCentralUnits = variants.reduce((acc, v) => acc + v.centralStock, 0);
  const totalRetailUnits = variants.reduce((acc, v) => acc + v.retailStock, 0);
  const totalWholesaleUnits = variants.reduce((acc, v) => acc + v.wholesaleStock, 0);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedTransfers,
  } = usePagination(transfers, { initialPageSize: 15 });

  const handleOpenModal = () => {
    const first = variants[0];
    if (first) {
      setSelectedVariantId(first.id);
      setQuantity(defaultTransferQuantity(stockAtLocation(first, 'CENTRAL')));
    } else {
      setQuantity(0);
    }
    setSourceLoc('CENTRAL');
    setDestLoc('RETAIL');
    setNotes('');
    setShowTransferModal(true);
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVariantId || quantity <= 0) return;

    if (sourceLoc === destLoc) {
      toast.error('Source and destination locations must be different');
      return;
    }

    if (quantity > availableSourceStock) {
      toast.error(`Insufficient stock in ${sourceLoc}. Max available: ${availableSourceStock}`);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/inventory/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variantId: selectedVariantId,
          sourceLocation: sourceLoc,
          destinationLocation: destLoc,
          quantity,
          notes,
          transferredBy: 'Admin',
        }),
      });

      const data = await res.json();
      if (data.success) {
        // Update local variant stock state
        setVariants((prev) =>
          prev.map((v) => (v.id === data.updatedVariant.id ? { ...v, ...data.updatedVariant } : v))
        );
        setTransfers((prev) => [data.transfer, ...prev]);
        setShowTransferModal(false);
        showNotification(
          `Successfully transferred ${quantity} units of ${data.transfer.variant.product.name} from ${sourceLoc} to ${destLoc}.`
        );
      } else {
        toast.error(data.error || 'Failed to complete stock transfer');
      }
    } catch (err: any) {
      toast.error('Error transferring stock: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Stock Transfers"
        subtitle="Move finished products from product inventory (central) into retail or wholesale dealer stock"
        actions={
          <Button onClick={handleOpenModal} size="sm">
            <ArrowRightLeft className="w-4 h-4" /> Transfer Stock
          </Button>
        }
      />

      <InventoryFlowLegend compact />

      {toastMessage && (
        <div className="bg-surface border border-border border-l-[3px] border-l-ok text-text-primary text-xs font-semibold px-4 py-3 rounded-md flex items-center gap-2 [&>svg]:text-ok animate-fadeIn">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* KPI Overview Cards for 3 Inventories */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label={INVENTORY_LAYERS.CENTRAL.shortLabel}
          value={`${totalCentralUnits.toLocaleString()} units`}
          subValue={INVENTORY_LAYERS.CENTRAL.description}
          icon={Warehouse}
          tone="central"        />
        <StatCard
          label={INVENTORY_LAYERS.RETAIL.shortLabel}
          value={`${totalRetailUnits.toLocaleString()} units`}
          subValue={INVENTORY_LAYERS.RETAIL.description}
          icon={ShoppingCart}
          tone="retail"
        />
        <StatCard
          label={INVENTORY_LAYERS.WHOLESALE.shortLabel}
          value={`${totalWholesaleUnits.toLocaleString()} units`}
          subValue={INVENTORY_LAYERS.WHOLESALE.description}
          icon={Building2}
          tone="wholesale"
        />
      </div>

      {/* Stock Breakdown per Product Variant */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm text-text-primary flex items-center gap-2">
            <Package className="w-4 h-4 text-accent" /> Stock Pool Distribution across Products
          </h2>
          <span className="text-2xs text-text-tertiary">Real-time inventory levels</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {variants.map((v) => (
            <div key={v.id} className="p-3 rounded-md border border-border bg-canvas space-y-2 text-xs">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="font-medium text-text-primary leading-snug">{v.product.name}</h4>
                  <p className="text-2xs text-text-secondary mt-0.5">
                    {v.color} / {v.size} • <span className="font-mono">{v.sku}</span>
                  </p>
                </div>
                <Badge variant="neutral" className="shrink-0 font-mono">
                  {v.stockQuantity} total
                </Badge>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-1 text-center text-2xs">
                <div className="bg-surface p-1.5 rounded-sm border border-border border-t-2 border-t-central">
                  <span className="text-text-tertiary block">Product Inv.</span>
                  <span className="font-semibold text-text-primary tabular-nums">{v.centralStock}</span>
                </div>
                <div className="bg-surface p-1.5 rounded-sm border border-border border-t-2 border-t-retail">
                  <span className="text-text-tertiary block">Retail</span>
                  <span className="font-semibold text-text-primary tabular-nums">{v.retailStock}</span>
                  <span className="text-3xs text-text-secondary block tabular-nums mt-0.5">
                    {formatCurrency(variantCatalogPrice(v))}
                  </span>
                </div>
                <div className="bg-surface p-1.5 rounded-sm border border-border border-t-2 border-t-wholesale">
                  <span className="text-text-tertiary block">Wholesale</span>
                  <span className="font-semibold text-text-primary tabular-nums">{v.wholesaleStock}</span>
                  <span className="text-3xs text-accent font-medium block tabular-nums mt-0.5">
                    {formatCurrency(variantWholesalePrice(v))}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Transfer History Audit Log */}
      <Card className="space-y-3 p-4">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          <h2 className="font-semibold text-sm text-text-primary flex items-center gap-2">
            <History className="w-4 h-4 text-text-secondary" /> Stock Transfer History Log
          </h2>

          <div className="w-full md:w-80">
            <ServerSearchBar
              value={searchQuery}
              onSearch={handleSearch}
              isLoading={isSearching}
              placeholder="Search transfer log..."
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-border rounded-md">
          <table className="data-table w-full text-left text-xs">
            <thead className="bg-surface-hover border-b border-border text-text-tertiary font-medium uppercase tracking-wider text-3xs">
              <tr>
                <th className="p-3">Transfer / date</th>
                <th className="p-3">Product Variant</th>
                <th className="p-3">Route</th>
                <th className="p-3 text-center">Quantity</th>
                <th className="p-3">Transferred By</th>
                <th className="p-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {transfers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-text-tertiary">
                    {searchQuery.trim()
                      ? 'No stock transfers match your search query.'
                      : 'No stock transfers recorded yet.'}
                  </td>
                </tr>
              ) : (
                paginatedTransfers.map((t) => (
                  <tr key={t.id} className="hover:bg-surface-hover/50 transition-colors">
                    <td data-label="Transfer / date" className="p-3">
                      <div className="font-mono font-semibold text-text-primary">{t.transferNumber}</div>
                      <div className="mt-0.5 whitespace-nowrap text-xs font-normal text-text-tertiary">{new Date(t.createdAt).toLocaleDateString()} {new Date(t.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                    </td>
                    <td data-label="Product Variant" className="p-3">
                      <div className="font-medium text-text-primary">{t.variant.product.name}</div>
                      <div className="text-2xs text-text-tertiary">
                        {t.variant.color} / {t.variant.size} • <span className="font-mono">{t.variant.sku}</span>
                      </div>
                    </td>
                    <td data-label="Route" className="p-3">
                      <div className="flex items-center gap-1.5 text-2xs font-semibold flex-wrap">
                        <StockLocationBadge location={t.sourceLocation} />
                        <ArrowRight className="w-3 h-3 text-text-tertiary shrink-0" />
                        <StockLocationBadge location={t.destinationLocation} />
                      </div>
                    </td>
                    <td data-label="Quantity" className="p-3 text-center font-semibold text-text-primary tabular-nums">
                      {t.quantity} units
                    </td>
                    <td data-label="Transferred By" className="p-3 text-text-secondary">{t.transferredBy || 'Admin'}</td>
                    <td data-label="Notes" className="p-3 text-text-tertiary">
                      <div className="md:line-clamp-2 md:min-w-44 md:max-w-64" title={t.notes || undefined}>{t.notes || '—'}</div>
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
          itemLabel="transfers"
        />
      </Card>

      {/* TRANSFER MODAL */}
      {showTransferModal && (
        <ModalFrame title="Transfer stock" onClose={() => setShowTransferModal(false)} className="md:max-w-lg">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <h2 className="text-sm font-semibold text-text-primary">Transfer Stock Between Inventories</h2>
              <button onClick={() => setShowTransferModal(false)} className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleTransferSubmit} className="p-5 space-y-4">
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Select Product Variant *</label>
                <Select aria-label="Select Product Variant"
                  value={selectedVariantId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedVariantId(id);
                    const variant = variants.find((v) => v.id === id);
                    setQuantity(defaultTransferQuantity(stockAtLocation(variant, sourceLoc)));
                  }}
                >
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.product.name} ({v.color}/{v.size}) • SKU: {v.sku}
                    </option>
                  ))}
                </Select>
              </div>

              {selectedVariantObj && (
                <div className="grid grid-cols-3 gap-2 bg-canvas p-3 rounded-md border border-border text-2xs text-center">
                  <div>
                    <span className="text-text-tertiary block">Product Inventory</span>
                    <span className="font-semibold text-accent text-sm tabular-nums">
                      {selectedVariantObj.centralStock}
                    </span>
                  </div>
                  <div>
                    <span className="text-text-tertiary block">Retail Inventory</span>
                    <span className="font-semibold text-success text-sm tabular-nums">
                      {selectedVariantObj.retailStock}
                    </span>
                    <span className="text-3xs text-text-secondary block tabular-nums mt-0.5">
                      {formatCurrency(variantCatalogPrice(selectedVariantObj))}
                    </span>
                  </div>
                  <div>
                    <span className="text-text-tertiary block">Wholesale Inventory</span>
                    <span className="font-semibold text-text-primary text-sm tabular-nums">
                      {selectedVariantObj.wholesaleStock}
                    </span>
                    <span className="text-3xs text-accent font-medium block tabular-nums mt-0.5">
                      {formatCurrency(variantWholesalePrice(selectedVariantObj))}
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Source Inventory Pool</label>
                  <Select aria-label="Source Inventory Pool"
                    value={sourceLoc}
                    onChange={(e) => {
                      const loc = e.target.value as StockLocation;
                      setSourceLoc(loc);
                      setQuantity(
                        defaultTransferQuantity(stockAtLocation(selectedVariantObj, loc))
                      );
                    }}
                  >
                    <option value="CENTRAL">{getStockLocationFullLabel('CENTRAL')}</option>
                    <option value="RETAIL">{getStockLocationFullLabel('RETAIL')}</option>
                    <option value="WHOLESALE">{getStockLocationFullLabel('WHOLESALE')}</option>
                  </Select>
                </div>

                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Destination Inventory Pool</label>
                  <Select aria-label="Destination Inventory Pool"
                    value={destLoc}
                    onChange={(e) => setDestLoc(e.target.value as StockLocation)}
                  >
                    <option value="RETAIL">{getStockLocationFullLabel('RETAIL')}</option>
                    <option value="WHOLESALE">{getStockLocationFullLabel('WHOLESALE')}</option>
                    <option value="CENTRAL">{getStockLocationFullLabel('CENTRAL')}</option>
                  </Select>
                </div>
              </div>

              <div>
                <label className="text-2xs text-text-secondary block mb-1">
                  Quantity to Transfer (Max available in {sourceLoc}: {availableSourceStock}) *
                </label>
                <Input aria-label="Quantity to transfer"
                  type="number"
                  value={quantity}
                  onChange={(e) => {
                    const raw = parseInt(e.target.value, 10);
                    if (Number.isNaN(raw)) {
                      setQuantity(0);
                      return;
                    }
                    if (availableSourceStock <= 0) {
                      setQuantity(0);
                      return;
                    }
                    setQuantity(Math.min(availableSourceStock, Math.max(1, raw)));
                  }}
                  min={availableSourceStock > 0 ? 1 : 0}
                  max={availableSourceStock}
                  required
                  disabled={availableSourceStock <= 0}
                />
              </div>

              <div>
                <label className="text-2xs text-text-secondary block mb-1">Notes / Reason</label>
                <Input aria-label="Notes / Reason"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Transferring stock for weekend promotion"
                />
              </div>

              <div className="pt-2 border-t border-border flex justify-end gap-2">
                <Button variant="ghost" type="button" onClick={() => setShowTransferModal(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    availableSourceStock <= 0 ||
                    quantity <= 0 ||
                    quantity > availableSourceStock
                  }
                >
                  {isSubmitting ? 'Transferring…' : 'Confirm Transfer'}
                </Button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}
