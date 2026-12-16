'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ReceiptText,
  Gauge,
  DollarSign,
  Package,
  CreditCard,
  Factory,
  ShoppingCart,
  Building2,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import { formatCurrency } from '@/lib/pricing-engine';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { cn } from '@/lib/utils';
import { SHOP_TIME_ZONE } from '@/lib/datetime';
import { ANALYTICS_START_YEAR } from '@/lib/analytics-date';
import { ChannelTag } from '@/components/ui/ChannelTag';

function currentShopMonthKey(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: SHOP_TIME_ZONE }).slice(0, 7);
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function parseShopMonthKey(key: string): { year: number; month: number } {
  const [y, m] = key.split('-');
  return { year: parseInt(y, 10), month: parseInt(m, 10) };
}

function buildYearOptions(monthKeys: string[], selectedYear: number): number[] {
  const currentYear = parseInt(currentShopMonthKey().slice(0, 4), 10);
  const years = new Set<number>();
  for (let y = currentYear; y >= ANALYTICS_START_YEAR; y--) years.add(y);
  for (const key of monthKeys) {
    const y = parseInt(key.slice(0, 4), 10);
    if (y >= ANALYTICS_START_YEAR) years.add(y);
  }
  if (selectedYear >= ANALYTICS_START_YEAR) years.add(selectedYear);
  return [...years].filter((y) => y >= ANALYTICS_START_YEAR).sort((a, b) => b - a);
}

type ReportTab = 'SALES' | 'PROFIT' | 'INVENTORY' | 'PRODUCTION' | 'CREDIT';

interface ChannelStats {
  grossRevenue: number;
  returns: number;
  revenue: number;
  orders: number;
  cogs: number;
  profit: number;
  marginPercent: number;
}

export interface AnalyticsPayload {
  meta: {
    periodMode: 'month' | 'all';
    month: string | null;
    periodLabel: string;
    trendDays: number;
    trendCaption: string;
    selectableMonths: string[];
  };
  channels: {
    retail: ChannelStats;
    wholesale: ChannelStats;
    summary: {
      grossRevenue: number;
      totalReturns: number;
      totalRevenue: number;
      totalOrders: number;
      totalCogs: number;
      grossProfit: number;
      grossMarginPercent: number;
      zeroCostLineCount: number;
    };
  };
  salesTrend: Array<{ date: string; label: string; retail: number; wholesale: number; total: number }>;
  paymentBreakdown: Array<{ method: string; amount: number; share: number }>;
  totalCollected: number;
  topProducts: Array<{ name: string; category: string; units: number; revenue: number }>;
  topCategories: Array<{ name: string; revenue: number; units: number }>;
  inventoryPools: {
    central: { units: number; valuation: number };
    retail: { units: number; valuation: number };
    wholesale: { units: number; valuation: number };
    materials: { units: number; valuation: number; count: number; lowStockCount: number };
    lowStockVariantPools: number;
    lowStockItems: Array<{
      sku: string;
      productName: string;
      pool: string;
      quantity: number;
      reorderPoint: number;
    }>;
    finishedGoodsValuation: number;
  };
  production: {
    activeCount: number;
    completedCount: number;
    totalSpend: number;
    laborSpend: number;
    unitsProduced: number;
  };
  credit: {
    totalCreditLimit: number;
    totalOutstanding: number;
    creditUtilizationPercent: number;
    dealerCount: number;
    topDealersByBalance: Array<{
      id: string;
      name: string;
      balance: number;
      creditLimit: number;
    }>;
  };
  returns: { totalRefunds: number; totalCount: number };
}

/** Fixed-height frame for a chart and its skeleton, so lazy loading never shifts layout. */
function ChartFrame({ size = 'md', children }: { size?: 'sm' | 'md' | 'lg'; children: React.ReactNode }) {
  const h =
    size === 'sm' ? 'h-[220px] md:h-[240px]' : size === 'lg' ? 'h-[240px] md:h-[300px]' : 'h-[230px] md:h-[280px]';
  return <div className={cn(h, 'w-full min-w-0')}>{children}</div>;
}

function ChartSkeleton() {
  return <div className="h-full w-full rounded-md animate-shimmer" aria-hidden />;
}

// Recharts is only downloaded when a chart is about to render (PLAN.md §14.2).
const TrendChart = dynamic(() => import('./ReportCharts').then((m) => m.TrendChart), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});
const ChannelMixChart = dynamic(() => import('./ReportCharts').then((m) => m.ChannelMixChart), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});
const PaymentsChart = dynamic(() => import('./ReportCharts').then((m) => m.PaymentsChart), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});
const CategoryChart = dynamic(() => import('./ReportCharts').then((m) => m.CategoryChart), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});
const MarginChart = dynamic(() => import('./ReportCharts').then((m) => m.MarginChart), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});
const InventoryUnitsChart = dynamic(() => import('./ReportCharts').then((m) => m.InventoryUnitsChart), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});
const InventoryValueChart = dynamic(() => import('./ReportCharts').then((m) => m.InventoryValueChart), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});
const DealerBalanceChart = dynamic(() => import('./ReportCharts').then((m) => m.DealerBalanceChart), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});

function EmptyChart({ message, size = 'md' }: { message: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <ChartFrame size={size}>
      <div className="h-full flex items-center justify-center px-4 text-center text-xs text-text-tertiary border border-dashed border-border rounded-md">
        {message}
      </div>
    </ChartFrame>
  );
}

function ChartCard({
  title,
  caption,
  className,
  children,
}: {
  title: string;
  caption?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className={cn('p-4 md:p-5', className)}>
      <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
      {caption ? <p className="text-2xs text-text-tertiary mt-1">{caption}</p> : null}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function ReportsSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading analytics">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i} className="p-4 space-y-3">
            <div className="h-3 w-2/5 rounded-sm animate-shimmer" />
            <div className="h-7 w-3/5 rounded-sm animate-shimmer" />
            <div className="h-3 w-4/5 rounded-sm animate-shimmer" />
          </Card>
        ))}
      </div>
      <div className="h-10 w-full max-w-xl rounded-lg animate-shimmer" />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 p-4 md:p-5">
          <ChartFrame>
            <ChartSkeleton />
          </ChartFrame>
        </Card>
        <Card className="p-4 md:p-5">
          <ChartFrame>
            <ChartSkeleton />
          </ChartFrame>
        </Card>
      </div>
    </div>
  );
}

function TopProductsTable({
  products,
}: {
  products: Array<{ name: string; category: string; units: number; revenue: number }>;
}) {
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
  } = usePagination(products, { initialPageSize: 10 });

  return (
    <>
      <div className="overflow-x-auto">
        <table className="data-table w-full text-xs">
          <thead className="text-text-secondary bg-canvas">
            <tr>
              <th className="text-left py-2 px-4 font-medium">Product</th>
              <th className="text-left py-2 px-4 font-medium">Category</th>
              <th className="text-right py-2 px-4 font-medium">Units</th>
              <th className="text-right py-2 px-4 font-medium">Revenue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {paginatedItems.map((p, index) => (
              <tr key={`${p.name}-${index}`} className="hover:bg-surface-hover">
                <td data-label="Product" className="py-2.5 px-4 font-medium text-text-primary">{p.name}</td>
                <td data-label="Category" className="py-2.5 px-4">
                  <Badge variant="neutral">{p.category}</Badge>
                </td>
                <td data-label="Units" className="py-2.5 px-4 text-right tabular-nums">{p.units}</td>
                <td data-label="Revenue" className="py-2.5 px-4 text-right tabular-nums font-medium">{formatCurrency(p.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {products.length > 10 && (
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
          itemLabel="products"
        />
      )}
    </>
  );
}

function LowStockTable({
  items,
}: {
  items: Array<{
    sku: string;
    productName: string;
    pool: string;
    quantity: number;
    reorderPoint: number;
  }>;
}) {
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
  } = usePagination(items, { initialPageSize: 10 });

  return (
    <>
      <div className="overflow-x-auto">
        <table className="data-table w-full text-xs">
          <thead className="text-text-secondary bg-canvas">
            <tr>
              <th className="text-left py-2 px-4 font-medium">SKU</th>
              <th className="text-left py-2 px-4 font-medium">Product</th>
              <th className="text-left py-2 px-4 font-medium">Pool</th>
              <th className="text-right py-2 px-4 font-medium">Qty</th>
              <th className="text-right py-2 px-4 font-medium">Reorder</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {paginatedItems.map((row) => (
              <tr key={`${row.sku}-${row.pool}`}>
                <td data-label="SKU" className="py-2.5 px-4 font-mono">{row.sku}</td>
                <td data-label="Product" className="py-2.5 px-4">{row.productName}</td>
                <td data-label="Pool" className="py-2.5 px-4">
                  {row.pool === 'Retail' || row.pool === 'Wholesale' ? (
                    <ChannelTag channel={row.pool === 'Retail' ? 'RETAIL' : 'WHOLESALE'} />
                  ) : (
                    row.pool
                  )}
                </td>
                <td
                  data-label="Qty"
                  className={cn(
                    'py-2.5 px-4 text-right tabular-nums font-medium',
                    row.quantity <= 0 ? 'text-danger' : 'text-warn'
                  )}
                >
                  {row.quantity <= 0 ? 'Out of stock' : row.quantity}
                </td>
                <td data-label="Reorder" className="py-2.5 px-4 text-right tabular-nums">{row.reorderPoint}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {items.length > 10 && (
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
          itemLabel="SKUs"
        />
      )}
    </>
  );
}

export function ReportsDashboard() {
  const [activeReportTab, setActiveReportTab] = useState<ReportTab>('SALES');
  const initial = parseShopMonthKey(currentShopMonthKey());
  const [rangeMode, setRangeMode] = useState<'month' | 'all'>('month');
  const [selectedYear, setSelectedYear] = useState(initial.year);
  const [selectedMonth, setSelectedMonth] = useState(initial.month);
  const [monthKeysFromApi, setMonthKeysFromApi] = useState<string[]>(() => [currentShopMonthKey()]);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const period =
    rangeMode === 'all'
      ? 'all'
      : `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;

  const yearOptions = buildYearOptions(monthKeysFromApi, selectedYear);

  useEffect(() => {
    // Ignore responses for a period the user has already switched away from.
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    const query = period === 'all' ? 'month=all' : `month=${encodeURIComponent(period)}`;
    fetch(`/api/analytics?${query}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.success) {
          setAnalytics(data);
          if (Array.isArray(data.meta?.selectableMonths) && data.meta.selectableMonths.length > 0) {
            setMonthKeysFromApi(data.meta.selectableMonths);
          }
          if (data.meta?.periodMode === 'month' && data.meta.month) {
            const { year, month } = parseShopMonthKey(data.meta.month);
            setSelectedYear(year);
            setSelectedMonth(month);
          }
        } else setError(data.error || 'Failed to load analytics');
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load analytics');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period]);

  const tabs = [
    { id: 'SALES' as const, name: 'Sales', icon: ReceiptText },
    { id: 'PROFIT' as const, name: 'Margins', icon: DollarSign },
    { id: 'INVENTORY' as const, name: 'Inventory', icon: Package },
    { id: 'PRODUCTION' as const, name: 'Production', icon: Factory },
    { id: 'CREDIT' as const, name: 'Wholesale credit', icon: CreditCard },
  ];

  const periodLabel = analytics?.meta.periodLabel ?? 'This month';
  const trendCaption = analytics?.meta.trendCaption ?? '';
  const summary = analytics?.channels.summary;
  const salesPeriodNote =
    analytics?.meta.periodMode === 'all'
      ? 'Sales & margin figures are all-time and net of returns; trend chart shows the last 30 days.'
      : `Sales, margins, production and product rankings are for ${periodLabel}, net of returns.`;
  const retail = analytics?.channels.retail;
  const wholesale = analytics?.channels.wholesale;

  const channelPie =
    summary && summary.totalRevenue > 0
      ? [
          { name: 'Retail POS', value: retail?.revenue ?? 0 },
          { name: 'Wholesale', value: wholesale?.revenue ?? 0 },
        ]
      : [];

  const marginBar = retail && wholesale
    ? [
        {
          channel: 'Retail',
          revenue: retail.revenue,
          cogs: retail.cogs,
          profit: retail.profit,
        },
        {
          channel: 'Wholesale',
          revenue: wholesale.revenue,
          cogs: wholesale.cogs,
          profit: wholesale.profit,
        },
      ]
    : [];

  const inventoryUnits = analytics
    ? [
        { pool: 'Central', units: analytics.inventoryPools.central.units },
        { pool: 'Retail', units: analytics.inventoryPools.retail.units },
        { pool: 'Wholesale', units: analytics.inventoryPools.wholesale.units },
      ]
    : [];

  const inventoryValue = analytics
    ? [
        { pool: 'Central', value: analytics.inventoryPools.central.valuation },
        { pool: 'Retail', value: analytics.inventoryPools.retail.valuation },
        { pool: 'Wholesale', value: analytics.inventoryPools.wholesale.valuation },
        { pool: 'Materials', value: analytics.inventoryPools.materials.valuation },
      ]
    : [];

  return (
    <div className="space-y-5 print:space-y-4">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Filter sales and margins by month · inventory and credit reflect current balances"
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-nowrap sm:items-center sm:justify-end">
            <Select
              value={rangeMode}
              onChange={(e) => setRangeMode(e.target.value as 'month' | 'all')}
              className={cn('text-xs sm:w-[128px]', rangeMode === 'all' && 'col-span-2 sm:col-span-1')}
              aria-label="Report range"
            >
              <option value="month">By month</option>
              <option value="all">All time</option>
            </Select>
            {rangeMode === 'month' && (
              <>
                <Select
                  value={String(selectedYear)}
                  onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
                  className="text-xs sm:order-last sm:w-[100px]"
                  aria-label="Year"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  ))}
                </Select>
                <Select
                  value={String(selectedMonth)}
                  onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
                  className="col-span-2 text-xs sm:col-span-1 sm:w-[148px]"
                  aria-label="Month"
                >
                  {MONTH_NAMES.map((name, index) => (
                    <option key={name} value={String(index + 1)}>
                      {name}
                    </option>
                  ))}
                </Select>
              </>
            )}
          </div>
        }
      />

      {!isLoading && analytics && (
        <p className="text-xs text-text-secondary -mt-2 print:text-text-primary">{salesPeriodNote}</p>
      )}

      {error && (
        <Card className="p-4 border-l-[3px] border-l-danger text-sm text-text-primary flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
          <span>{error}</span>
        </Card>
      )}

      {!isLoading && analytics && analytics.channels.summary.zeroCostLineCount > 0 && (
        <Card className="p-3 border-l-[3px] border-l-warn-dot text-xs text-text-primary flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-warn shrink-0 mt-0.5" />
          <span>
            {analytics.channels.summary.zeroCostLineCount} sold line
            {analytics.channels.summary.zeroCostLineCount === 1 ? ' has' : 's have'} no cost price recorded, so
            COGS is understated and gross profit is overstated for this period. Set cost prices on those variants
            (manufactured items now get theirs automatically when a production run completes).
          </span>
        </Card>
      )}

      {isLoading && <ReportsSkeleton />}

      {!isLoading && analytics && (
        <>
          <div className="stagger-rise grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4">
            <StatCard
              label={`Net revenue · ${periodLabel}`}
              value={formatCurrency(summary?.totalRevenue ?? 0)}
              subValue={`${summary?.totalOrders ?? 0} invoices · ${formatCurrency(summary?.totalReturns ?? 0)} returned`}
              icon={ReceiptText}
            />
            <StatCard
              label={`Gross profit · ${periodLabel}`}
              value={formatCurrency(summary?.grossProfit ?? 0)}
              subValue={`Margin ${(summary?.grossMarginPercent ?? 0).toFixed(1)}%`}
              icon={DollarSign}
            />
            <StatCard
              label="Finished goods (cost value)"
              value={formatCurrency(analytics.inventoryPools.finishedGoodsValuation)}
              subValue={
                <span
                  className={cn(
                    'inline-block rounded-sm border px-1.5 py-0.5 text-text-primary',
                    analytics.inventoryPools.lowStockVariantPools > 0
                      ? 'border-danger-soft-border bg-danger-soft'
                      : 'border-ok-border bg-ok-soft'
                  )}
                >
                  Low stock alerts: {analytics.inventoryPools.lowStockVariantPools} pool lines
                </span>
              }
              icon={Package}
            />
            <StatCard
              label="Wholesale outstanding"
              value={formatCurrency(analytics.credit.totalOutstanding)}
              subValue={`${analytics.credit.dealerCount} dealers · ${analytics.credit.creditUtilizationPercent.toFixed(0)}% of limits used`}
              icon={Building2}
              tone="wholesale"
            />
          </div>

          <div
            role="tablist"
            aria-label="Report"
            className="flex overflow-x-auto scrollbar-none snap-x print:hidden"
          >
            <div className="flex gap-1 rounded-lg bg-chrome-100 p-1">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeReportTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveReportTab(tab.id)}
                    className={cn(
                      'h-10 snap-start px-3.5 rounded-md font-medium text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors',
                      isActive
                        ? 'bg-surface text-ink font-semibold shadow-xs'
                        : 'text-text-secondary hover:text-text-primary'
                    )}
                  >
                    <Icon className={cn('w-3.5 h-3.5', isActive ? 'text-text-secondary' : 'text-text-tertiary')} /> {tab.name}
                  </button>
                );
              })}
            </div>
          </div>

          {activeReportTab === 'SALES' && (
            <div key="SALES" className="stagger-rise space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <ChartCard title="Revenue trend" caption={trendCaption} className="lg:col-span-2">
                  {analytics.salesTrend.some((d) => d.retail !== 0 || d.wholesale !== 0) ? (
                    <ChartFrame>
                      <TrendChart data={analytics.salesTrend} />
                    </ChartFrame>
                  ) : (
                    <EmptyChart message="No sales in the selected period yet." />
                  )}
                </ChartCard>

                <ChartCard title="Channel mix">
                  {channelPie.length > 0 && channelPie.every((c) => c.value >= 0) && channelPie.some((c) => c.value > 0) ? (
                    <ChartFrame>
                      <ChannelMixChart data={channelPie} />
                    </ChartFrame>
                  ) : (
                    <EmptyChart message="No revenue recorded yet." />
                  )}
                </ChartCard>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
                <StatCard
                  label="Retail POS"
                  value={formatCurrency(retail?.revenue ?? 0)}
                  subValue={`${retail?.orders ?? 0} orders · avg ${retail && retail.orders > 0 ? formatCurrency(retail.grossRevenue / retail.orders) : formatCurrency(0)} · ${formatCurrency(retail?.returns ?? 0)} returned`}
                  icon={ShoppingCart}
                  tone="retail"
                />
                <StatCard
                  label="Wholesale"
                  value={formatCurrency(wholesale?.revenue ?? 0)}
                  subValue={`${wholesale?.orders ?? 0} dealer invoices · ${formatCurrency(wholesale?.returns ?? 0)} returned`}
                  icon={Building2}
                  tone="wholesale"
                />
                <StatCard
                  label={`Returns · ${periodLabel}`}
                  value={formatCurrency(analytics.returns.totalRefunds)}
                  subValue={`${analytics.returns.totalCount} return${analytics.returns.totalCount === 1 ? '' : 's'}`}
                  icon={RotateCcw}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ChartCard
                  title="Payments collected"
                  caption={
                    <>
                      {formatCurrency(analytics.totalCollected)} received in the period (retail change excluded, wholesale
                      credit settlements included) · unpaid credit is not shown here
                    </>
                  }
                >
                  {analytics.paymentBreakdown.length > 0 ? (
                    <ChartFrame size="sm">
                      <PaymentsChart data={analytics.paymentBreakdown} />
                    </ChartFrame>
                  ) : (
                    <EmptyChart size="sm" message="No payment data yet." />
                  )}
                </ChartCard>

                <ChartCard title="Revenue by category">
                  {analytics.topCategories.length > 0 ? (
                    <ChartFrame size="sm">
                      <CategoryChart data={analytics.topCategories} />
                    </ChartFrame>
                  ) : (
                    <EmptyChart size="sm" message="No category sales yet." />
                  )}
                </ChartCard>
              </div>

              <Card className="overflow-hidden">
                <div className="p-4 border-b border-border">
                  <h3 className="text-sm font-semibold text-text-primary">Top products by revenue</h3>
                </div>
                {analytics.topProducts.length === 0 ? (
                  <p className="p-6 text-xs text-text-tertiary">No sale line items yet.</p>
                ) : (
                  <TopProductsTable products={analytics.topProducts} />
                )}
              </Card>
            </div>
          )}

          {activeReportTab === 'PROFIT' && (
            <div key="PROFIT" className="stagger-rise space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
                <StatCard label="Revenue" value={formatCurrency(summary?.totalRevenue ?? 0)} icon={ReceiptText} />
                <StatCard label="COGS" value={formatCurrency(summary?.totalCogs ?? 0)} icon={DollarSign} tone="danger" />
                <StatCard
                  label="Gross profit"
                  value={formatCurrency(summary?.grossProfit ?? 0)}
                  subValue={`${(summary?.grossMarginPercent ?? 0).toFixed(1)}% blended margin`}
                  icon={DollarSign}
                  tone="success"
                />
              </div>

              <ChartCard title="Revenue vs COGS by channel">
                {marginBar.length > 0 && (retail?.revenue ?? 0) + (wholesale?.revenue ?? 0) > 0 ? (
                  <ChartFrame size="lg">
                    <MarginChart data={marginBar} />
                  </ChartFrame>
                ) : (
                  <EmptyChart size="lg" message="Complete sales to see margin breakdown." />
                )}
              </ChartCard>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="p-4 md:p-5 space-y-2 border-l-[3px] border-l-retail">
                  <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                    <ShoppingCart className="w-4 h-4 text-retail" /> Retail margin
                  </div>
                  <p className="text-2xl font-semibold tabular-nums text-text-primary">
                    {(retail?.marginPercent ?? 0).toFixed(1)}%
                  </p>
                  <p className="text-xs text-text-secondary">
                    Profit {formatCurrency(retail?.profit ?? 0)} on {formatCurrency(retail?.revenue ?? 0)} revenue
                  </p>
                </Card>
                <Card className="p-4 md:p-5 space-y-2 border-l-[3px] border-l-wholesale">
                  <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                    <Building2 className="w-4 h-4 text-wholesale" /> Wholesale margin
                  </div>
                  <p className="text-2xl font-semibold tabular-nums text-text-primary">
                    {(wholesale?.marginPercent ?? 0).toFixed(1)}%
                  </p>
                  <p className="text-xs text-text-secondary">
                    Profit {formatCurrency(wholesale?.profit ?? 0)} on {formatCurrency(wholesale?.revenue ?? 0)} revenue
                  </p>
                </Card>
              </div>
            </div>
          )}

          {activeReportTab === 'INVENTORY' && (
            <div key="INVENTORY" className="stagger-rise space-y-4">
              <p className="text-xs text-text-tertiary">
                Stock pools and valuations are a live snapshot (not filtered by the month selector).
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4">
                <StatCard
                  label="Central (factory)"
                  value={`${analytics.inventoryPools.central.units} units`}
                  subValue={formatCurrency(analytics.inventoryPools.central.valuation)}
                  icon={Package}
                  tone="central"
                />
                <StatCard
                  label="Retail pool"
                  value={`${analytics.inventoryPools.retail.units} units`}
                  subValue={formatCurrency(analytics.inventoryPools.retail.valuation)}
                  icon={ShoppingCart}
                  tone="retail"
                />
                <StatCard
                  label="Wholesale pool"
                  value={`${analytics.inventoryPools.wholesale.units} units`}
                  subValue={formatCurrency(analytics.inventoryPools.wholesale.valuation)}
                  icon={Building2}
                  tone="wholesale"
                />
                <StatCard
                  label="Raw materials"
                  value={formatCurrency(analytics.inventoryPools.materials.valuation)}
                  subValue={`${analytics.inventoryPools.materials.count} SKUs · ${analytics.inventoryPools.materials.lowStockCount} low`}
                  icon={Factory}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ChartCard title="Units by stock pool">
                  <ChartFrame size="sm">
                    <InventoryUnitsChart data={inventoryUnits} />
                  </ChartFrame>
                </ChartCard>
                <ChartCard title="Cost valuation by pool">
                  <ChartFrame size="sm">
                    <InventoryValueChart data={inventoryValue} />
                  </ChartFrame>
                </ChartCard>
              </div>

              {analytics.inventoryPools.lowStockItems.length > 0 && (
                <Card className="overflow-hidden border-t-[3px] border-t-warn-dot">
                  <div className="p-4 border-b border-border flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-warn shrink-0" />
                    <h3 className="text-sm font-semibold text-text-primary">
                      Low or out of stock in selling pools ({analytics.inventoryPools.lowStockVariantPools})
                    </h3>
                  </div>
                  <LowStockTable items={analytics.inventoryPools.lowStockItems} />
                </Card>
              )}
            </div>
          )}

          {activeReportTab === 'PRODUCTION' && (
            <div key="PRODUCTION" className="stagger-rise space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
                <StatCard
                  label="Active / planned lines"
                  value={String(analytics.production.activeCount)}
                  subValue="Current, not filtered by period"
                  icon={Factory}
                  tone="central"
                />
                <StatCard
                  label={`Completed runs · ${periodLabel}`}
                  value={String(analytics.production.completedCount)}
                  subValue={`${analytics.production.unitsProduced} finished units`}
                  icon={Factory}
                />
                <StatCard
                  label={`Production cost · ${periodLabel}`}
                  value={formatCurrency(analytics.production.totalSpend)}
                  subValue={`Materials + labour · ${formatCurrency(analytics.production.laborSpend)} labour paid from Main Cash`}
                  icon={DollarSign}
                />
              </div>
              <Card className="p-4 md:p-5">
                <h3 className="text-sm font-semibold text-text-primary mb-2">Manufacturing snapshot</h3>
                <p className="text-xs text-text-secondary leading-relaxed max-w-2xl">
                  Tracks in-house production lines tied to manufactured SKUs. Purchased/resold products are stocked via
                  purchase orders and inventory receive — they do not appear on production lines. Use Inventory → Production
                  to manage active runs.
                </p>
              </Card>
            </div>
          )}

          {activeReportTab === 'CREDIT' && (
            <div key="CREDIT" className="stagger-rise space-y-4">
              <p className="text-xs text-text-tertiary">
                Dealer limits and balances are current (not filtered by the month selector).
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
                <StatCard
                  label="Total credit limits"
                  value={formatCurrency(analytics.credit.totalCreditLimit)}
                  subValue={`${analytics.credit.dealerCount} wholesale accounts`}
                  icon={CreditCard}
                />
                <StatCard
                  label="Outstanding balances"
                  value={formatCurrency(analytics.credit.totalOutstanding)}
                  subValue={`${analytics.credit.creditUtilizationPercent.toFixed(1)}% of limits utilized`}
                  icon={Building2}
                  tone="wholesale"
                />
                <StatCard
                  label="Available headroom"
                  value={formatCurrency(
                    Math.max(0, analytics.credit.totalCreditLimit - analytics.credit.totalOutstanding)
                  )}
                  icon={Gauge}
                  tone="success"
                />
              </div>

              <ChartCard title="Top outstanding dealer balances">
                {analytics.credit.topDealersByBalance.length > 0 ? (
                  <ChartFrame>
                    <DealerBalanceChart
                      data={analytics.credit.topDealersByBalance.map((d) => ({
                        name: d.name.length > 18 ? `${d.name.slice(0, 18)}…` : d.name,
                        balance: d.balance,
                        limit: d.creditLimit,
                      }))}
                    />
                  </ChartFrame>
                ) : (
                  <EmptyChart message="No outstanding wholesale balances." />
                )}
              </ChartCard>
            </div>
          )}
        </>
      )}
    </div>
  );
}
