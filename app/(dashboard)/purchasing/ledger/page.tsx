'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, ExternalLink } from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { ServerSearchBar } from '@/components/ui/ServerSearchBar';
import { cn } from '@/lib/utils';
import { formatDateOnly, formatDateTime } from '@/lib/datetime';
import { LedgerDisplayControls } from '@/components/ledger/LedgerDisplayControls';
import { sortLedgerRows, type LedgerSortOrder } from '@/lib/ledger-display';

interface PurchaseRow {
  id: string;
  poNumber: string;
  supplierName: string;
  status: string;
  totalAmount: number;
  createdAt: string;
  expectedDate: string | null;
  receivedDate: string | null;
  itemsCount: number;
  productLines: number;
  materialLines: number;
  hasProduct: boolean;
  hasMaterial: boolean;
}

const STATUS_FILTERS = ['ALL', 'ORDERED', 'RECEIVED', 'DRAFT'] as const;
const TYPE_FILTERS = ['ALL', 'PRODUCT', 'MATERIAL'] as const;

function statusBadgeVariant(status: string): 'success' | 'warning' | 'neutral' | 'danger' {
  if (status === 'RECEIVED') return 'success';
  if (status === 'ORDERED') return 'warning';
  if (status === 'CANCELLED') return 'danger';
  return 'neutral';
}

function purchaseKind(row: PurchaseRow): string {
  if (row.hasProduct && row.hasMaterial) return 'Mixed';
  if (row.hasMaterial) return 'Materials';
  if (row.hasProduct) return 'Products';
  return '—';
}

export default function PurchaseLedgerPage() {
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<LedgerSortOrder>('newest');
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (searchQuery.trim()) params.set('search', searchQuery.trim());

    const url = params.toString() ? `/api/purchase-ledger?${params.toString()}` : '/api/purchase-ledger';

    setLoading(true);
    setLoadError(null);

    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (!data.success) {
          throw new Error(data.error || 'Failed to load purchase ledger');
        }
        setPurchases(data.purchases);
      })
      .catch((err: Error) => {
        setLoadError(err.message);
        setPurchases([]);
      })
      .finally(() => setLoading(false));
  }, [statusFilter, searchQuery]);

  const filteredPurchases = useMemo(() => {
    return purchases.filter((row) => {
      if (typeFilter === 'PRODUCT') return row.hasProduct;
      if (typeFilter === 'MATERIAL') return row.hasMaterial;
      return true;
    });
  }, [purchases, typeFilter]);

  const displayedPurchases = useMemo(
    () =>
      sortLedgerRows(filteredPurchases, sortOrder, {
        date: (row) => row.createdAt,
        amount: (row) => row.totalAmount,
      }),
    [filteredPurchases, sortOrder]
  );

  const {
    paginatedItems: paginatedPurchases,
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
  } = usePagination(displayedPurchases, { initialPageSize: 15 });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Purchase ledger"
        subtitle="Complete record of supplier purchase orders — products and raw materials"
        actions={
          <Link href="/purchasing/orders">
            <Button size="sm" variant="secondary">
              <ExternalLink className="w-4 h-4" /> Manage purchase orders
            </Button>
          </Link>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-2xs font-medium text-text-tertiary uppercase tracking-wide mr-1">Status</span>
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={cn(
                'px-3 py-1.5 rounded-sm font-medium text-xs whitespace-nowrap transition-colors border',
                statusFilter === status
                  ? 'bg-accent text-white border-accent'
                  : 'bg-surface text-text-secondary border-border hover:text-text-primary'
              )}
            >
              {status === 'ALL' ? 'All' : status.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 flex-wrap sm:ml-auto">
          <span className="text-2xs font-medium text-text-tertiary uppercase tracking-wide mr-1">Type</span>
          {TYPE_FILTERS.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setTypeFilter(type)}
              className={cn(
                'px-3 py-1.5 rounded-sm font-medium text-xs whitespace-nowrap transition-colors border',
                typeFilter === type
                  ? 'bg-accent text-white border-accent'
                  : 'bg-surface text-text-secondary border-border hover:text-text-primary'
              )}
            >
              {type === 'ALL' ? 'All lines' : type === 'PRODUCT' ? 'Products' : 'Materials'}
            </button>
          ))}
        </div>
      </div>

      {loadError && (
        <div className="bg-danger-soft border border-danger-soft-border text-danger text-xs p-3 rounded-sm">
          {loadError}
        </div>
      )}

      <Card className="p-4">
        <ServerSearchBar
          value={searchQuery}
          onSearch={setSearchQuery}
          isLoading={loading}
          placeholder="Search purchase orders by PO #, supplier name, notes..."
          itemCount={displayedPurchases.length}
          itemLabel="orders"
        />
      </Card>

      <Card className="overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-sm text-text-primary flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-text-secondary" /> Recorded purchase orders
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <LedgerDisplayControls sortOrder={sortOrder} onSortOrderChange={setSortOrder} />
            <span className="text-xs text-text-secondary">
              {loading ? 'Loading…' : `${displayedPurchases.length} orders`}
            </span>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-text-secondary">Loading purchase ledger…</div>
        ) : displayedPurchases.length === 0 ? (
          <div className="py-8 space-y-4">
            <EmptyState
              icon={BookOpen}
              title="No purchase orders found"
              description="Create a purchase order to see it in the ledger."
            />
            <div className="flex justify-center">
              <Link href="/purchasing/orders">
                <Button size="sm">Go to purchase orders</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-sm text-left">
              <thead className="bg-canvas text-text-secondary text-xs border-b border-border">
                <tr>
                  <th className="py-2.5 px-4 font-medium">PO / created</th>
                  <th className="py-2.5 px-4 font-medium">Supplier</th>
                  <th className="py-2.5 px-4 font-medium text-center">Kind</th>
                  <th className="py-2.5 px-4 font-medium text-center">Status</th>
                  <th className="py-2.5 px-4 font-medium">Expected</th>
                  <th className="py-2.5 px-4 font-medium">Received</th>
                  <th className="py-2.5 px-4 font-medium text-right">Total cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginatedPurchases.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-hover transition-colors">
                    <td data-label="PO / created" className="py-2.5 px-4">
                      <div className="font-mono text-xs text-text-primary">{row.poNumber}</div>
                      <div className="mt-0.5 whitespace-nowrap text-xs font-normal text-text-tertiary">{formatDateTime(row.createdAt)}</div>
                    </td>
                    <td data-label="Supplier" className="py-2.5 px-4 text-text-secondary text-xs">
                      <div className="md:line-clamp-2 md:min-w-44 md:max-w-64" title={row.supplierName}>{row.supplierName}</div>
                    </td>
                    <td data-label="Kind" className="py-2.5 px-4 text-center">
                      <Badge variant="neutral">{purchaseKind(row)}</Badge>
                    </td>
                    <td data-label="Status" className="py-2.5 px-4 text-center">
                      <Badge variant={statusBadgeVariant(row.status)}>{row.status}</Badge>
                    </td>
                    <td data-label="Expected" className="py-2.5 px-4 text-text-secondary text-xs whitespace-nowrap">
                      {formatDateOnly(row.expectedDate)}
                    </td>
                    <td data-label="Received" className="py-2.5 px-4 text-text-secondary text-xs whitespace-nowrap">
                      {row.receivedDate ? formatDateOnly(row.receivedDate) : '—'}
                    </td>
                    <td data-label="Total cost" className="py-2.5 px-4 text-right tabular-nums font-medium text-text-primary">
                      {formatCurrency(row.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && displayedPurchases.length > 0 && (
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
            itemLabel="orders"
          />
        )}
      </Card>
    </div>
  );
}
