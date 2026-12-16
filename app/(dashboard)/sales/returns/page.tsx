'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useAppRole } from '@/hooks/use-app-role';
import {
  RotateCcw,
  Search,
  CheckCircle2,
  DollarSign,
  TrendingDown,
  Building2,
  Store,
  Plus,
  FileText,
} from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { ServerSearchBar } from '@/components/ui/ServerSearchBar';
import { cn } from '@/lib/utils';
import { refreshCashDrawerCache } from '@/lib/cash-drawer';

import { toast } from '@/lib/toast';
export default function ReturnsPage() {
  const { role, isLoading: roleLoading } = useAppRole();
  const isRetailOnly = role === 'CASHIER';
  const isWholesaleOnly = role === 'WHOLESALE_STAFF';
  const canProcessNewReturn = isRetailOnly || isWholesaleOnly;

  const [activeTab, setActiveTab] = useState<'HISTORY' | 'CREATE'>('HISTORY');
  const [returnsList, setReturnsList] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');

  // Process Return Form State
  const [invoiceQuery, setInvoiceQuery] = useState('');
  const [foundSale, setFoundSale] = useState<any | null>(null);
  const [returnReason, setReturnReason] = useState('Customer helmet size exchange');
  const refundMethod = 'CASH';
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLookingUpInvoice, setIsLookingUpInvoice] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fetchReturnsHistory = async (query?: string) => {
    try {
      setIsLoading(true);
      const url = query && query.trim() ? `/api/returns?search=${encodeURIComponent(query.trim())}` : '/api/returns';
      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        setReturnsList(data.returns || []);
      }
    } catch (err) {
      console.error('Failed to fetch returns history', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReturnsHistory();
  }, []);

  const showNotification = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const scopedReturns = useMemo(() => {
    if (isRetailOnly) {
      return returnsList.filter((r) => (r.sale?.saleType || 'RETAIL') === 'RETAIL');
    }
    if (isWholesaleOnly) {
      return returnsList.filter((r) => r.sale?.saleType === 'WHOLESALE');
    }
    return returnsList;
  }, [returnsList, isRetailOnly, isWholesaleOnly]);

  const filteredReturns = scopedReturns.filter((r) => {
    if (!searchQuery) return true;

    const query = searchQuery.toLowerCase();
    return (
      r.returnNumber.toLowerCase().includes(query) ||
      r.sale?.invoiceNumber.toLowerCase().includes(query) ||
      (r.sale?.customer?.name && r.sale.customer.name.toLowerCase().includes(query)) ||
      r.reason.toLowerCase().includes(query) ||
      (r.items &&
        r.items.some((i: any) =>
          i.saleItem?.variant?.product?.name.toLowerCase().includes(query)
        ))
    );
  });

  const {
    paginatedItems: paginatedReturns,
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
  } = usePagination(filteredReturns, { initialPageSize: 15 });

  const totalRefundAmount = scopedReturns.reduce((acc, r) => acc + (r.refundAmount || 0), 0);
  const retailReturnsCount = scopedReturns.filter((r) => (r.sale?.saleType || 'RETAIL') === 'RETAIL').length;
  const wholesaleReturnsCount = scopedReturns.filter((r) => r.sale?.saleType === 'WHOLESALE').length;
  const cashRefundsTotal = scopedReturns
    .filter((r) => r.refundMethod === 'CASH')
    .reduce((acc, r) => acc + (r.refundAmount || 0), 0);

  const handleInvoiceSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceQuery.trim()) return;

    const invoice = invoiceQuery.trim().toUpperCase();
    const isWholesaleInvoice = invoice.includes('WHL') || invoice.includes('WHS');

    if (isRetailOnly && isWholesaleInvoice) {
      toast.error('Only retail invoices can be processed here.');
      return;
    }
    if (isWholesaleOnly && !isWholesaleInvoice) {
      toast.error('Only wholesale invoices can be processed here.');
      return;
    }

    setIsLookingUpInvoice(true);
    setFoundSale(null);
    try {
      const res = await fetch(`/api/returns/lookup?invoice=${encodeURIComponent(invoice)}`);
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error || 'Invoice not found');
        return;
      }

      if (isRetailOnly && data.sale.saleType !== 'RETAIL') {
        toast.error('Only retail invoices can be processed here.');
        return;
      }
      if (isWholesaleOnly && data.sale.saleType !== 'WHOLESALE') {
        toast.error('Only wholesale invoices can be processed here.');
        return;
      }

      setFoundSale(data.sale);
    } catch {
      toast.error('Could not look up invoice. Try again.');
    } finally {
      setIsLookingUpInvoice(false);
    }
  };

  const handleProcessReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!foundSale) return;

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceNumber: foundSale.invoiceNumber,
          refundMethod,
          reason: returnReason,
          items: foundSale.items.map((i: any) => ({
            saleItemId: i.id,
            variantId: i.variantId,
            quantity: i.quantity,
            refundPrice: i.refundPrice,
          })),
        }),
      });

      const data = await res.json();
      if (data.success) {
        if (refundMethod === 'CASH') {
          try {
            await refreshCashDrawerCache();
          } catch {
            /* header pill may lag; refund still recorded server-side */
          }
        }
        showNotification(`Successfully processed return ${data.saleReturn.returnNumber} for ${formatCurrency(data.saleReturn.refundAmount)}`);
        setFoundSale(null);
        setInvoiceQuery('');
        fetchReturnsHistory();
        setActiveTab('HISTORY');
      } else {
        toast.error(data.error || 'Failed to process return');
      }
    } catch (err: any) {
      toast.error('Error processing return: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getRefundMethodBadge = () => (
    <Badge variant="neutral" className="font-semibold">
      Cash Refund
    </Badge>
  );

  if (roleLoading || !role) {
    return (
      <div className="p-6 text-sm text-text-secondary">Loading returns...</div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          isRetailOnly
            ? 'Retail Returns & Refunds'
            : isWholesaleOnly
            ? 'Wholesale Returns & Refunds'
            : 'Returns & Refunds History'
        }
        subtitle={
          isRetailOnly
            ? 'Retail customer returns, restocks, and refund transactions'
            : isWholesaleOnly
            ? 'Wholesale dealer returns, restocks, and refund transactions'
            : 'Audit logs of customer product returns, restock movements, and refund transactions'
        }
        actions={
          canProcessNewReturn ? (
            <div className="flex items-center gap-2">
              <Button
                variant={activeTab === 'HISTORY' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setActiveTab('HISTORY')}
              >
                <FileText className="w-4 h-4" /> Returns History
              </Button>
              <Button
                variant={activeTab === 'CREATE' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setActiveTab('CREATE')}
              >
                <Plus className="w-4 h-4" /> Process New Return
              </Button>
            </div>
          ) : undefined
        }
      />

      {toastMessage && (
        <div className="bg-success-soft border border-success-soft-border text-success text-xs font-semibold px-4 py-3 rounded-sm flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div
        className={cn(
          'grid grid-cols-1 gap-4',
          isRetailOnly || isWholesaleOnly ? 'md:grid-cols-2' : 'md:grid-cols-4'
        )}
      >
        <StatCard
          label="Total Refunded Amount"
          value={formatCurrency(totalRefundAmount)}
          subValue={`${scopedReturns.length} return records`}
          icon={TrendingDown}
          tone="danger"
        />
        {!isWholesaleOnly && (
          <StatCard
            label="Retail Returns"
            value={`${retailReturnsCount} Returns`}
            subValue="Walk-in customer returns"
            icon={Store}
            tone="accent"
          />
        )}
        {!isRetailOnly && (
          <StatCard
            label="Wholesale Returns"
            value={`${wholesaleReturnsCount} Returns`}
            subValue="Bulk dealer claims & exchanges"
            icon={Building2}
            tone="accent"
          />
        )}
        <StatCard
          label="Cash Refunds Paid"
          value={formatCurrency(cashRefundsTotal)}
          subValue={isRetailOnly ? 'Deducted from retail cash tray' : 'Deducted from cash trays'}
          icon={DollarSign}
          tone="success"
        />
      </div>

      {activeTab === 'HISTORY' && (
        <>
          {/* Server Search Bar */}
          <Card className="p-4">
            <ServerSearchBar
              value={searchQuery}
              onSearch={(query) => {
                setSearchQuery(query);
                fetchReturnsHistory(query);
              }}
              isLoading={isLoading}
              placeholder="Search returns by Return #, Invoice #, Customer, product, or reason..."
              itemCount={scopedReturns.length}
              itemLabel="returns"
            />
          </Card>

          {/* Returns Audit Table */}
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="data-table w-full text-left text-xs">
                <thead className="bg-surface-hover border-b border-border text-text-tertiary font-medium uppercase tracking-wider text-3xs">
                  <tr>
                    <th className="p-3">Return #</th>
                    <th className="p-3">Date &amp; Time</th>
                    <th className="p-3">Invoice &amp; Channel</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Returned Product Items</th>
                    <th className="p-3 text-right">Refund Amount</th>
                    <th className="p-3">Refund Method</th>
                    <th className="p-3">Return Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredReturns.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-text-tertiary">
                        No returns or refunds history found.
                      </td>
                    </tr>
                  ) : (
                    paginatedReturns.map((ret) => {
                      const saleType = ret.sale?.saleType || 'RETAIL';
                      const custName = ret.sale?.customer?.name || 'Walk-in Customer';

                      return (
                        <tr key={ret.id} className="hover:bg-surface-hover/50 transition-colors">
                          <td data-label="Return #" className="p-3 font-mono font-semibold text-text-primary">
                            {ret.returnNumber}
                          </td>
                          <td data-label="Date & Time" className="p-3 text-text-secondary whitespace-nowrap">
                            {new Date(ret.createdAt).toLocaleString('en-US', {
                              month: 'short',
                              day: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td data-label="Invoice & Channel" className="p-3">
                            <div className="font-mono font-medium text-text-primary">
                              {ret.sale?.invoiceNumber || '—'}
                            </div>
                            {!isRetailOnly && !isWholesaleOnly && (
                              <Badge
                                variant="neutral"
                                className={cn(
                                  'text-3xs px-1 py-0.2 font-semibold mt-0.5',
                                  saleType === 'WHOLESALE'
                                    ? 'border-wholesale-border text-wholesale'
                                    : 'border-retail-border text-retail'
                                )}
                              >
                                {saleType}
                              </Badge>
                            )}
                          </td>
                          <td data-label="Customer" className="p-3 font-medium text-text-primary">
                            {custName}
                          </td>
                          <td data-label="Returned Product Items" className="p-3">
                            {ret.items && ret.items.length > 0 ? (
                              <div className="space-y-1">
                                {ret.items.map((item: any) => {
                                  const v = item.saleItem?.variant;
                                  return (
                                    <div key={item.id} className="text-2xs text-text-primary">
                                      • <span className="font-semibold">{v?.product?.name || 'Item'}</span> ({v?.color}/{v?.size}) —{' '}
                                      <span className="font-semibold text-danger">{item.quantity} returned</span>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-text-tertiary">Product returned</span>
                            )}
                          </td>
                          <td data-label="Refund Amount" className="p-3 text-right font-bold text-danger tabular-nums">
                            {formatCurrency(ret.refundAmount)}
                          </td>
                          <td data-label="Refund Method" className="p-3">
                            {getRefundMethodBadge()}
                          </td>
                          <td data-label="Return Reason" className="p-3 text-text-secondary max-w-xs truncate">
                            {ret.reason}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredReturns.length > 0 && (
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
                itemLabel="returns"
              />
            )}
          </Card>
        </>
      )}

      {canProcessNewReturn && activeTab === 'CREATE' && (
        <Card className="p-5 max-w-3xl space-y-4">
          <div className="border-b border-border pb-3">
            <h2 className="font-bold text-sm text-text-primary flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-accent" /> Process New Return &amp; Restock
            </h2>
            <p className="text-2xs text-text-secondary">
              {isRetailOnly
                ? 'Search by retail invoice number to process customer returns and restock retail inventory'
                : isWholesaleOnly
                ? 'Search by wholesale invoice number to process dealer returns and restock wholesale inventory'
                : 'Search by invoice number to process customer exchanges, returns, and inventory restocking'}
            </p>
          </div>

          <form onSubmit={handleInvoiceSearch} className="flex gap-2">
            <Input aria-label="Invoice number"
              type="text"
              value={invoiceQuery}
              onChange={(e) => setInvoiceQuery(e.target.value)}
              placeholder={
                isWholesaleOnly
                  ? 'Enter wholesale invoice (e.g. INV-WHS-2026-0101)...'
                  : 'Enter invoice number (e.g. INV-RET-2026-0101)...'
              }
              className="flex-1 font-mono text-xs"
              required
            />
            <Button type="submit" size="sm" disabled={isLookingUpInvoice}>
              <Search className="w-4 h-4" />{' '}
              {isLookingUpInvoice ? 'Looking up…' : 'Lookup Invoice'}
            </Button>
          </form>

          {foundSale && (
            <form onSubmit={handleProcessReturnSubmit} className="space-y-4 pt-2 border-t border-border">
              <div className="bg-canvas border border-border p-3.5 rounded-md flex justify-between items-center text-xs">
                <div>
                  <span className="text-3xs font-mono text-accent uppercase block">Invoice: {foundSale.invoiceNumber}</span>
                  <span className="font-semibold text-text-primary text-sm">{foundSale.customerName}</span>
                </div>
                {!isRetailOnly && !isWholesaleOnly && (
                  <Badge variant="neutral" className="font-mono text-xs font-semibold">
                    Channel: {foundSale.saleType}
                  </Badge>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-text-primary">Items to Return &amp; Restock</h3>
                {foundSale.items.map((item: any) => (
                  <div key={item.id} className="bg-surface border border-border p-3 rounded flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-text-primary">{item.productName}</div>
                      <div className="text-2xs text-text-secondary">{item.variantSpec} • SKU: {item.sku}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="text-2xs text-text-tertiary block">Refund Price</span>
                        <span className="font-semibold text-text-primary tabular-nums">{formatCurrency(item.refundPrice)}</span>
                      </div>
                      <div className="w-20">
                        <span className="text-3xs text-text-tertiary block mb-0.5">Return Qty</span>
                        <Input aria-label="Return quantity"
                          type="number"
                          min={1}
                          max={item.quantitySold}
                          value={item.quantity}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 1;
                            setFoundSale((prev: any) => ({
                              ...prev,
                              items: prev.items.map((i: any) => (i.id === item.id ? { ...i, quantity: val } : i)),
                            }));
                          }}
                          className="text-center py-1 font-semibold"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Refund Method</label>
                  <div className="rounded-sm border border-border bg-canvas px-3 py-2.5 text-sm font-semibold text-ok">
                    Cash Refund
                  </div>
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Return Reason *</label>
                  <Input aria-label="Return Reason"
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    placeholder="e.g. Size exchange / Damaged shield in shipping"
                    required
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-between">
                <div>
                  <span className="text-2xs text-text-tertiary block">Total Refund Payable</span>
                  <span className="text-lg font-bold text-danger tabular-nums">
                    {formatCurrency(
                      foundSale.items.reduce((acc: number, i: any) => acc + i.quantity * i.refundPrice, 0)
                    )}
                  </span>
                </div>

                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Processing…' : 'Confirm Return & Restock Inventory'}
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}
    </div>
  );
}
