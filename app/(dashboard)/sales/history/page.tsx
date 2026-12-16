'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useAppRole } from '@/hooks/use-app-role';
import { Eye, Printer, Receipt } from 'lucide-react';
import { ThermalReceipt } from '@/components/print/ThermalReceipt';
import { A4Invoice } from '@/components/print/A4Invoice';
import {
  mapSaleToA4Invoice,
  mapSaleToThermalReceipt,
  type ApiSaleForPrint,
} from '@/lib/map-sale-for-print';
import { SaleInvoiceViewModal } from '@/components/sales/SaleInvoiceViewModal';
import type { ReceiptPreviewSale } from '@/components/pos/ReceiptPreview';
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
import { formatDateTime } from '@/lib/datetime';
import { LedgerDisplayControls } from '@/components/ledger/LedgerDisplayControls';
import { sortLedgerRows, type LedgerSortOrder } from '@/lib/ledger-display';

import { ChannelTag } from '@/components/ui/ChannelTag';
interface SaleRow {
  id: string;
  invoiceNumber: string;
  saleType: string;
  customerName?: string;
  createdAt: string;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  paymentMethod: string;
  status: string;
  itemsCount: number;
}

export default function SalesHistoryPage() {
  const { role, isLoading: roleLoading } = useAppRole();
  const isRetailOnly = role === 'CASHIER';
  const isWholesaleOnly = role === 'WHOLESALE_STAFF';

  const [filterType, setFilterType] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<LedgerSortOrder>('newest');
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [loadingSales, setLoadingSales] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewSale, setViewSale] = useState<ReceiptPreviewSale | null>(null);
  const [viewMode, setViewMode] = useState<'RETAIL' | 'WHOLESALE'>('RETAIL');
  const [viewLoadingId, setViewLoadingId] = useState<string | null>(null);
  const [printLoadingId, setPrintLoadingId] = useState<string | null>(null);
  const [viewError, setViewError] = useState<string | null>(null);
  const [printPayload, setPrintPayload] = useState<
    { mode: 'RETAIL' | 'WHOLESALE'; sale: ApiSaleForPrint } | null
  >(null);

  async function fetchSaleDetails(saleId: string): Promise<ApiSaleForPrint> {
    const res = await fetch(`/api/sales/${saleId}`);
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Could not load invoice');
    }
    return data.sale as ApiSaleForPrint;
  }

  const openInvoiceView = async (saleId: string) => {
    setViewLoadingId(saleId);
    setViewError(null);

    try {
      const sale = await fetchSaleDetails(saleId);
      setViewMode(sale.saleType === 'WHOLESALE' ? 'WHOLESALE' : 'RETAIL');
      setViewSale({
        invoiceNumber: sale.invoiceNumber,
        createdAt: sale.createdAt,
        customer: sale.customer,
        items: sale.items,
        subtotal: sale.subtotal,
        discountAmount: sale.discountAmount,
        taxAmount: sale.taxAmount,
        grandTotal: sale.grandTotal,
        paidAmount: sale.paidAmount,
        balanceDue: sale.balanceDue,
        paymentMethod: sale.paymentMethod,
        notes: sale.notes,
        dueDate: sale.dueDate,
        cashierName: sale.user ? `${sale.user.name} / ${sale.user.role}` : sale.cashierName || undefined,
      });
    } catch (err: any) {
      setViewError(err.message || 'Could not load invoice');
    } finally {
      setViewLoadingId(null);
    }
  };

  const printInvoice = async (saleId: string, saleType: string) => {
    setPrintLoadingId(saleId);
    setViewError(null);

    try {
      const sale = await fetchSaleDetails(saleId);
      const mode = saleType === 'WHOLESALE' ? 'WHOLESALE' : 'RETAIL';
      setPrintPayload({ mode, sale });
    } catch (err: any) {
      setViewError(err.message || 'Could not load invoice for printing');
    } finally {
      setPrintLoadingId(null);
    }
  };

  useEffect(() => {
    if (!printPayload) return;

    const onAfterPrint = () => setPrintPayload(null);
    window.addEventListener('afterprint', onAfterPrint);

    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => window.print());
    });

    return () => {
      window.removeEventListener('afterprint', onAfterPrint);
      window.cancelAnimationFrame(frame);
    };
  }, [printPayload]);

  const activeFilterType = isRetailOnly ? 'RETAIL' : isWholesaleOnly ? 'WHOLESALE' : filterType;

  useEffect(() => {
    if (roleLoading || !role) return;

    const saleTypeParam =
      isRetailOnly ? 'RETAIL' : isWholesaleOnly ? 'WHOLESALE' : activeFilterType === 'ALL' ? '' : activeFilterType;

    const params = new URLSearchParams();
    if (saleTypeParam) params.set('saleType', saleTypeParam);
    if (searchQuery.trim()) params.set('search', searchQuery.trim());

    const url = params.toString() ? `/api/sales?${params.toString()}` : '/api/sales';

    setLoadingSales(true);
    setLoadError(null);

    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (!data.success) {
          throw new Error(data.error || 'Failed to load sales');
        }
        setSales(data.sales);
      })
      .catch((err: Error) => {
        setLoadError(err.message);
        setSales([]);
      })
      .finally(() => setLoadingSales(false));
  }, [role, roleLoading, isRetailOnly, isWholesaleOnly, activeFilterType, searchQuery]);

  const filteredSales = sales.filter((s) => {
    if (isRetailOnly) return s.saleType === 'RETAIL';
    if (isWholesaleOnly) return s.saleType === 'WHOLESALE';
    return activeFilterType === 'ALL' || s.saleType === activeFilterType;
  });

  const displayedSales = useMemo(
    () =>
      sortLedgerRows(filteredSales, sortOrder, {
        date: (sale) => sale.createdAt,
        amount: (sale) => sale.grandTotal,
      }),
    [filteredSales, sortOrder]
  );

  const {
    paginatedItems: paginatedSales,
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
  } = usePagination(displayedSales, { initialPageSize: 20 });

  if (roleLoading || !role) {
    return (
      <div className="p-6 text-sm text-text-secondary">Loading sales history...</div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          isRetailOnly
            ? 'Retail sales ledger'
            : isWholesaleOnly
            ? 'Wholesale sales ledger'
            : 'Sales history'
        }
        subtitle={
          isRetailOnly
            ? 'Retail POS invoices from the last 30 days'
            : isWholesaleOnly
            ? 'Wholesale dealer invoices from the last 30 days'
            : 'Retail and wholesale invoices from the last 30 days'
        }
      />

      {!isRetailOnly && !isWholesaleOnly && (
        <div role="tablist" aria-label="Sale type" className="grid grid-cols-3 gap-1 rounded-lg bg-chrome-100 p-1 sm:inline-grid sm:w-auto">
          {['ALL', 'RETAIL', 'WHOLESALE'].map((type) => (
            <button
              key={type}
              type="button"
              role="tab"
              aria-selected={activeFilterType === type}
              onClick={() => setFilterType(type)}
              className={cn(
                'h-10 truncate rounded-md px-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:px-4 sm:text-sm',
                activeFilterType === type
                  ? 'bg-surface font-semibold text-ink shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              )}
            >
              {type === 'ALL' ? (
                <>
                  <span className="sm:hidden">All</span>
                  <span className="hidden sm:inline">All transactions</span>
                </>
              ) : (
                <>
                  <span className="sm:hidden">{type === 'RETAIL' ? 'Retail' : 'Wholesale'}</span>
                  <span className="hidden sm:inline">{type === 'RETAIL' ? 'Retail POS' : 'Wholesale POS'}</span>
                </>
              )}
            </button>
          ))}
        </div>
      )}

      {loadError && (
        <div className="bg-danger-soft border border-danger-soft-border text-danger text-xs p-3 rounded-sm">
          {loadError}
        </div>
      )}

      {viewError && (
        <div className="bg-danger-soft border border-danger-soft-border text-danger text-xs p-3 rounded-sm">
          {viewError}
        </div>
      )}

      {viewSale && (
        <SaleInvoiceViewModal
          mode={viewMode}
          sale={viewSale}
          onClose={() => setViewSale(null)}
        />
      )}

      <Card className="p-4">
        <ServerSearchBar
          value={searchQuery}
          onSearch={setSearchQuery}
          isLoading={loadingSales}
          placeholder="Search all invoices by Invoice #, customer name, payment method..."
          itemCount={displayedSales.length}
          itemLabel="invoices"
        />
      </Card>

      <Card className="overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-sm text-text-primary flex items-center gap-2">
            <Receipt className="w-4 h-4 text-text-secondary" /> Recorded invoices
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <LedgerDisplayControls sortOrder={sortOrder} onSortOrderChange={setSortOrder} />
            <span className="text-xs text-text-secondary">
              {loadingSales ? 'Loading…' : `${displayedSales.length} invoices · last 30 days`}
            </span>
          </div>
        </div>

        {loadingSales ? (
          <div className="p-8 text-center text-sm text-text-secondary">Loading sales ledger…</div>
        ) : filteredSales.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No invoices found"
            description="Complete a sale at the POS to see it here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-sm text-left">
              <thead className="bg-canvas text-text-secondary text-xs border-b border-border">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Invoice / date</th>
                  <th className="py-2.5 px-4 font-medium">{isRetailOnly ? 'Sale type' : 'Sale type / customer'}</th>
                  <th className="py-2.5 px-4 font-medium text-center">Status / payment</th>
                  <th className="py-2.5 px-4 font-medium text-right">Grand total</th>
                  <th className="py-2.5 px-4 font-medium text-right">Paid</th>
                  <th className="py-2.5 px-4 font-medium text-right">Balance due</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginatedSales.map((s) => (
                  <tr key={s.id} className="hover:bg-surface-hover transition-colors">
                    <td data-label="Invoice" className="py-2.5 px-4">
                      <div className="font-mono text-xs font-medium text-text-primary">{s.invoiceNumber}</div>
                      <div className="mt-0.5 whitespace-nowrap text-xs text-text-tertiary">{formatDateTime(s.createdAt)}</div>
                    </td>
                    <td data-label={isRetailOnly ? 'Sale type' : 'Sale type / customer'} className="py-2.5 px-4">
                      <ChannelTag channel={s.saleType === 'WHOLESALE' ? 'WHOLESALE' : 'RETAIL'} />
                      {!isRetailOnly && s.saleType === 'WHOLESALE' && s.customerName && (
                        <div className="mt-1 text-xs text-text-secondary md:line-clamp-2 md:max-w-40" title={s.customerName}>
                          {s.customerName}
                        </div>
                      )}
                    </td>
                    <td data-label="Status / payment" className="py-2.5 px-4 text-center">
                      <Badge variant={s.status === 'COMPLETED' ? 'success' : 'warning'}>{s.status}</Badge>
                      <div className="mt-1 text-2xs uppercase tracking-wide text-text-tertiary">
                        {s.paymentMethod.replace(/_/g, ' ')}
                      </div>
                    </td>
                    <td data-label="Grand total" className="py-2.5 px-4 text-right tabular-nums font-medium text-text-primary">
                      {formatCurrency(s.grandTotal)}
                    </td>
                    <td data-label="Paid" className="py-2.5 px-4 text-right tabular-nums text-success">
                      {formatCurrency(s.paidAmount)}
                    </td>
                    <td data-label="Balance due" className="py-2.5 px-4 text-right tabular-nums text-danger">
                      {s.balanceDue > 0 ? formatCurrency(s.balanceDue) : '-'}
                    </td>
                    <td data-label="" data-cell="actions" className="py-2.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={viewLoadingId === s.id || printLoadingId === s.id}
                          onClick={() => openInvoiceView(s.id)}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {viewLoadingId === s.id ? 'Loading…' : 'View'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={viewLoadingId === s.id || printLoadingId === s.id}
                          onClick={() => printInvoice(s.id, s.saleType)}
                          title={
                            s.saleType === 'WHOLESALE'
                              ? 'Print wholesale invoice'
                              : 'Print retail receipt'
                          }
                          aria-label={s.saleType === 'WHOLESALE' ? 'Print wholesale invoice' : 'Print retail receipt'}
                          className="max-md:px-3 md:w-9 md:px-0"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span className="md:sr-only">{printLoadingId === s.id ? 'Loading…' : 'Print'}</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loadingSales && displayedSales.length > 0 && (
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
            itemLabel="invoices"
          />
        )}
      </Card>

      {printPayload?.mode === 'RETAIL' && (
        <ThermalReceipt sale={mapSaleToThermalReceipt(printPayload.sale)} />
      )}
      {printPayload?.mode === 'WHOLESALE' && (
        <A4Invoice sale={mapSaleToA4Invoice(printPayload.sale)} />
      )}
    </div>
  );
}
