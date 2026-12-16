'use client';

import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  DollarSign,
  Package,
  CreditCard,
  Factory,
  ShoppingCart,
  Building2,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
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

/** Compact axis label that stays readable for small and negative values. */
function compactAmount(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (abs >= 1000) return `${(value / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return String(Math.round(value));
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

const COLORS = {
  retail: '#16a34a',
  wholesale: '#2563eb',
  cogs: '#dc2626',
  profit: '#059669',
  neutral: '#64748b',
  pie: ['#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#be123c'],
};

function ChartTooltipValue({ value }: { value: number }) {
  return <span className="tabular-nums font-medium">{formatCurrency(value)}</span>;
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="h-64 flex items-center justify-center text-xs text-text-tertiary border border-dashed border-border rounded-md">
      {message}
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
        <table className="w-full text-xs">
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
                <td className="py-2 px-4 text-text-primary">{p.name}</td>
                <td className="py-2 px-4">
                  <Badge variant="neutral">{p.category}</Badge>
                </td>
                <td className="py-2 px-4 text-right tabular-nums">{p.units}</td>
                <td className="py-2 px-4 text-right tabular-nums font-medium">{formatCurrency(p.revenue)}</td>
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
        <table className="w-full text-xs">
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
                <td className="py-2 px-4 font-mono">{row.sku}</td>
                <td className="py-2 px-4">{row.productName}</td>
                <td className="py-2 px-4">{row.pool}</td>
                <td
                  className={cn(
                    'py-2 px-4 text-right tabular-nums font-medium',
                    row.quantity <= 0 ? 'text-danger' : 'text-warning'
                  )}
                >
                  {row.quantity <= 0 ? 'Out of stock' : row.quantity}
                </td>
                <td className="py-2 px-4 text-right tabular-nums">{row.reorderPoint}</td>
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
    { id: 'SALES' as const, name: 'Sales', icon: TrendingUp },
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
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <Select
              value={rangeMode}
              onChange={(e) => setRangeMode(e.target.value as 'month' | 'all')}
              className="text-xs w-[108px]"
              aria-label="Report range"
            >
              <option value="month">By month</option>
              <option value="all">All time</option>
            </Select>
            {rangeMode === 'month' && (
              <>
                <Select
                  value={String(selectedMonth)}
                  onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
                  className="text-xs min-w-[120px]"
                  aria-label="Month"
                >
                  {MONTH_NAMES.map((name, index) => (
                    <option key={name} value={String(index + 1)}>
                      {name}
                    </option>
                  ))}
                </Select>
                <Select
                  value={String(selectedYear)}
                  onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
                  className="text-xs w-[88px]"
                  aria-label="Year"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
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
        <Card className="p-4 border-danger-soft-border bg-danger-soft text-sm text-danger">{error}</Card>
      )}

      {!isLoading && analytics && analytics.channels.summary.zeroCostLineCount > 0 && (
        <Card className="p-3 border-warning-soft-border bg-warning-soft text-xs text-text-primary flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <span>
            {analytics.channels.summary.zeroCostLineCount} sold line
            {analytics.channels.summary.zeroCostLineCount === 1 ? ' has' : 's have'} no cost price recorded, so
            COGS is understated and gross profit is overstated for this period. Set cost prices on those variants
            (manufactured items now get theirs automatically when a production run completes).
          </span>
        </Card>
      )}

      {isLoading && (
        <Card className="p-8 text-center text-sm text-text-secondary">Loading analytics…</Card>
      )}

      {!isLoading && analytics && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label={`Net revenue · ${periodLabel}`}
              value={formatCurrency(summary?.totalRevenue ?? 0)}
              subValue={`${summary?.totalOrders ?? 0} invoices · ${formatCurrency(summary?.totalReturns ?? 0)} returned`}
              icon={TrendingUp}
              tone="success"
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
              subValue={`Low stock alerts: ${analytics.inventoryPools.lowStockVariantPools} pool lines`}
              icon={Package}
              tone={analytics.inventoryPools.lowStockVariantPools > 0 ? 'accent' : 'neutral'}
            />
            <StatCard
              label="Wholesale outstanding"
              value={formatCurrency(analytics.credit.totalOutstanding)}
              subValue={`${analytics.credit.dealerCount} dealers · ${analytics.credit.creditUtilizationPercent.toFixed(0)}% of limits used`}
              icon={Building2}
              tone="accent"
            />
          </div>

          <div className="flex items-center gap-1.5 border-b border-border pb-3 overflow-x-auto print:hidden">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeReportTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveReportTab(tab.id)}
                  className={cn(
                    'px-3.5 py-2 rounded-sm font-medium text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors border',
                    isActive
                      ? 'bg-accent text-white border-accent'
                      : 'bg-surface text-text-secondary border-border hover:text-text-primary'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" /> {tab.name}
                </button>
              );
            })}
          </div>

          {activeReportTab === 'SALES' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <Card className="lg:col-span-2 p-4">
                  <h3 className="text-sm font-semibold text-text-primary mb-1">Revenue trend</h3>
                  <p className="text-2xs text-text-tertiary mb-4">{trendCaption}</p>
                  {analytics.salesTrend.some((d) => d.retail !== 0 || d.wholesale !== 0) ? (
                    <ResponsiveContainer width="100%" height={280}>
                      <LineChart data={analytics.salesTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border, #e2e8f0)" />
                        <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                        <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => compactAmount(Number(v))} />
                        <Tooltip
                          formatter={(value) => formatCurrency(Number(value ?? 0))}
                          labelFormatter={(_, payload) => {
                            const row = payload?.[0]?.payload as { date?: string } | undefined;
                            return row?.date ?? '';
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Line type="monotone" dataKey="retail" name="Retail" stroke={COLORS.retail} strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="wholesale" name="Wholesale" stroke={COLORS.wholesale} strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart message="No sales in the selected period yet." />
                  )}
                </Card>

                <Card className="p-4">
                  <h3 className="text-sm font-semibold text-text-primary mb-4">Channel mix</h3>
                  {channelPie.length > 0 && channelPie.every((c) => c.value >= 0) && channelPie.some((c) => c.value > 0) ? (
                    <ResponsiveContainer width="100%" height={280}>
                      <PieChart>
                        <Pie data={channelPie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={88} paddingAngle={2}>
                          {channelPie.map((_, i) => (
                            <Cell key={i} fill={i === 0 ? COLORS.retail : COLORS.wholesale} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart message="No revenue recorded yet." />
                  )}
                </Card>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard
                  label="Retail POS"
                  value={formatCurrency(retail?.revenue ?? 0)}
                  subValue={`${retail?.orders ?? 0} orders · avg ${retail && retail.orders > 0 ? formatCurrency(retail.grossRevenue / retail.orders) : formatCurrency(0)} · ${formatCurrency(retail?.returns ?? 0)} returned`}
                  icon={ShoppingCart}
                  tone="success"
                />
                <StatCard
                  label="Wholesale"
                  value={formatCurrency(wholesale?.revenue ?? 0)}
                  subValue={`${wholesale?.orders ?? 0} dealer invoices · ${formatCurrency(wholesale?.returns ?? 0)} returned`}
                  icon={Building2}
                  tone="accent"
                />
                <StatCard
                  label={`Returns · ${periodLabel}`}
                  value={formatCurrency(analytics.returns.totalRefunds)}
                  subValue={`${analytics.returns.totalCount} return${analytics.returns.totalCount === 1 ? '' : 's'}`}
                  icon={RotateCcw}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Card className="p-4">
                  <h3 className="text-sm font-semibold text-text-primary mb-1">Payments collected</h3>
                  <p className="text-2xs text-text-tertiary mb-4">
                    {formatCurrency(analytics.totalCollected)} received in the period (retail change excluded, wholesale
                    credit settlements included) · unpaid credit is not shown here
                  </p>
                  {analytics.paymentBreakdown.length > 0 ? (
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={analytics.paymentBreakdown} layout="vertical" margin={{ left: 8, right: 16 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                        <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(v) => compactAmount(Number(v))} />
                        <YAxis type="category" dataKey="method" width={100} tick={{ fontSize: 10 }} />
                        <Tooltip content={({ active, payload }) => {
                          const row = payload?.[0]?.payload as { share?: number } | undefined;
                          return active && payload?.[0] ? (
                            <div className="bg-surface border border-border rounded px-2 py-1 text-xs shadow-float">
                              <ChartTooltipValue value={payload[0].value as number} />
                              <span className="text-text-tertiary"> · {(row?.share ?? 0).toFixed(1)}%</span>
                            </div>
                          ) : null;
                        }} />
                        <Bar dataKey="amount" fill={COLORS.wholesale} radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart message="No payment data yet." />
                  )}
                </Card>

                <Card className="p-4">
                  <h3 className="text-sm font-semibold text-text-primary mb-4">Revenue by category</h3>
                  {analytics.topCategories.length > 0 ? (
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={analytics.topCategories}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" tick={{ fontSize: 9 }} interval={0} angle={-25} textAnchor="end" height={56} />
                        <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => compactAmount(Number(v))} />
                        <Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} />
                        <Bar dataKey="revenue" fill={COLORS.retail} radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart message="No category sales yet." />
                  )}
                </Card>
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
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard label="Revenue" value={formatCurrency(summary?.totalRevenue ?? 0)} icon={TrendingUp} />
                <StatCard label="COGS" value={formatCurrency(summary?.totalCogs ?? 0)} icon={DollarSign} tone="danger" />
                <StatCard
                  label="Gross profit"
                  value={formatCurrency(summary?.grossProfit ?? 0)}
                  subValue={`${(summary?.grossMarginPercent ?? 0).toFixed(1)}% blended margin`}
                  icon={DollarSign}
                  tone="success"
                />
              </div>

              <Card className="p-4">
                <h3 className="text-sm font-semibold text-text-primary mb-4">Revenue vs COGS by channel</h3>
                {marginBar.length > 0 && (retail?.revenue ?? 0) + (wholesale?.revenue ?? 0) > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={marginBar}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="channel" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => compactAmount(Number(v))} />
                      <Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="revenue" name="Revenue" fill={COLORS.wholesale} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="cogs" name="COGS" fill={COLORS.cogs} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="profit" name="Gross profit" fill={COLORS.profit} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyChart message="Complete sales to see margin breakdown." />
                )}
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                    <ShoppingCart className="w-4 h-4 text-success" /> Retail margin
                  </div>
                  <p className="text-2xl font-semibold tabular-nums text-success">
                    {(retail?.marginPercent ?? 0).toFixed(1)}%
                  </p>
                  <p className="text-xs text-text-secondary">
                    Profit {formatCurrency(retail?.profit ?? 0)} on {formatCurrency(retail?.revenue ?? 0)} revenue
                  </p>
                </Card>
                <Card className="p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                    <Building2 className="w-4 h-4 text-accent" /> Wholesale margin
                  </div>
                  <p className="text-2xl font-semibold tabular-nums text-accent">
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
            <div className="space-y-4">
              <p className="text-xs text-text-tertiary">
                Stock pools and valuations are a live snapshot (not filtered by the month selector).
              </p>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <StatCard
                  label="Central (factory)"
                  value={`${analytics.inventoryPools.central.units} units`}
                  subValue={formatCurrency(analytics.inventoryPools.central.valuation)}
                  icon={Package}
                />
                <StatCard
                  label="Retail pool"
                  value={`${analytics.inventoryPools.retail.units} units`}
                  subValue={formatCurrency(analytics.inventoryPools.retail.valuation)}
                  icon={ShoppingCart}
                  tone="success"
                />
                <StatCard
                  label="Wholesale pool"
                  value={`${analytics.inventoryPools.wholesale.units} units`}
                  subValue={formatCurrency(analytics.inventoryPools.wholesale.valuation)}
                  icon={Building2}
                  tone="accent"
                />
                <StatCard
                  label="Raw materials"
                  value={formatCurrency(analytics.inventoryPools.materials.valuation)}
                  subValue={`${analytics.inventoryPools.materials.count} SKUs · ${analytics.inventoryPools.materials.lowStockCount} low`}
                  icon={Factory}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Card className="p-4">
                  <h3 className="text-sm font-semibold text-text-primary mb-4">Units by stock pool</h3>
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={inventoryUnits}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="pool" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="units" fill={COLORS.neutral} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
                <Card className="p-4">
                  <h3 className="text-sm font-semibold text-text-primary mb-4">Cost valuation by pool</h3>
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={inventoryValue}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="pool" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => compactAmount(Number(v))} />
                      <Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} />
                      <Bar dataKey="value" fill={COLORS.wholesale} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
              </div>

              {analytics.inventoryPools.lowStockItems.length > 0 && (
                <Card className="overflow-hidden border-warning-soft-border">
                  <div className="p-4 border-b border-border flex items-center gap-2 bg-warning-soft/30">
                    <AlertTriangle className="w-4 h-4 text-warning" />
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
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard
                  label="Active / planned lines"
                  value={String(analytics.production.activeCount)}
                  subValue="Current, not filtered by period"
                  icon={Factory}
                  tone="accent"
                />
                <StatCard
                  label={`Completed runs · ${periodLabel}`}
                  value={String(analytics.production.completedCount)}
                  subValue={`${analytics.production.unitsProduced} finished units`}
                  icon={Factory}
                  tone="success"
                />
                <StatCard
                  label={`Production cost · ${periodLabel}`}
                  value={formatCurrency(analytics.production.totalSpend)}
                  subValue={`Materials + labour · ${formatCurrency(analytics.production.laborSpend)} labour paid from Main Cash`}
                  icon={DollarSign}
                />
              </div>
              <Card className="p-4">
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
            <div className="space-y-4">
              <p className="text-xs text-text-tertiary">
                Dealer limits and balances are current (not filtered by the month selector).
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                  tone="danger"
                />
                <StatCard
                  label="Available headroom"
                  value={formatCurrency(
                    Math.max(0, analytics.credit.totalCreditLimit - analytics.credit.totalOutstanding)
                  )}
                  icon={TrendingUp}
                  tone="success"
                />
              </div>

              <Card className="p-4">
                <h3 className="text-sm font-semibold text-text-primary mb-4">Top outstanding dealer balances</h3>
                {analytics.credit.topDealersByBalance.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart
                      data={analytics.credit.topDealersByBalance.map((d) => ({
                        name: d.name.length > 18 ? `${d.name.slice(0, 18)}…` : d.name,
                        balance: d.balance,
                        limit: d.creditLimit,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 9 }} interval={0} angle={-20} textAnchor="end" height={64} />
                      <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => compactAmount(Number(v))} />
                      <Tooltip formatter={(value) => formatCurrency(Number(value ?? 0))} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="balance" name="Outstanding" fill={COLORS.cogs} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="limit" name="Credit limit" fill={COLORS.neutral} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyChart message="No outstanding wholesale balances." />
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
