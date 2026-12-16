import React from 'react';
import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { db } from '@/lib/db';
import { authOptions } from '@/lib/auth-options';
import { maybeRunScheduledBackupForAdmin } from '@/lib/backup';
import { formatCurrency } from '@/lib/pricing-engine';
import {
  currentShopMonthKey,
  formatShopMonthLabel,
  parseYearMonth,
  shopMonthRangeUtc,
} from '@/lib/analytics-date';
import { channelSummary, loadSalesAnalytics } from '@/lib/sales-analytics';
import {
  ShoppingCart,
  Building2,
  ReceiptText,
  Package,
  AlertTriangle,
  Factory,
  Boxes,
  Warehouse,
  ArrowRightLeft,
  ChevronRight,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export const revalidate = 0;

export default async function ExecutiveDashboardPage() {
  const session = await getServerSession(authOptions);
  await maybeRunScheduledBackupForAdmin(session?.user?.role);

  const monthKey = currentShopMonthKey();
  const ym = parseYearMonth(monthKey)!;
  const monthLabel = formatShopMonthLabel(ym.year, ym.month);
  const monthRange = shopMonthRangeUtc(ym.year, ym.month);

  // Stock pools (live snapshot)
  const variants = await db.productVariant.findMany({
    include: { product: true },
  });

  // Same rule as Reports: selling pools at or below reorder point, out of stock included.
  const lowStockPoolCount = variants
    .filter((v) => v.product.isActive)
    .reduce(
      (acc, v) =>
        acc + (v.retailStock <= v.reorderPoint ? 1 : 0) + (v.wholesaleStock <= v.reorderPoint ? 1 : 0),
      0
    );

  const totalCentralUnits = variants.reduce((acc, v) => acc + (v.centralStock || 0), 0);
  const totalRetailUnits = variants.reduce((acc, v) => acc + (v.retailStock || 0), 0);
  const totalWholesaleUnits = variants.reduce((acc, v) => acc + (v.wholesaleStock || 0), 0);
  const totalProductInventoryCost = variants.reduce(
    (acc, v) => acc + v.costPrice * (v.centralStock + v.retailStock + v.wholesaleStock),
    0
  );

  // Raw Materials Aggregation
  const materials = await db.material.findMany();
  const totalMaterialCostValuation = materials.reduce((acc, m) => acc + m.stockQuantity * m.unitCost, 0);
  const lowMaterialCount = materials.filter((m) => m.stockQuantity <= m.reorderPoint).length;

  // Wholesale Credit
  const wholesaleCredit = await db.customer.aggregate({
    where: { customerType: 'WHOLESALE' },
    _sum: { currentBalance: true },
    _count: { _all: true },
  });
  const totalWholesaleCreditBalance = wholesaleCredit._sum.currentBalance ?? 0;

  // Sales this month: net of returns and discounts, cancelled invoices excluded (matches Reports)
  const monthSales = await loadSalesAnalytics(monthRange);
  const retail = channelSummary(monthSales.channelTotals.RETAIL);
  const wholesale = channelSummary(monthSales.channelTotals.WHOLESALE);
  const totalRevenue = retail.revenue + wholesale.revenue;
  const totalReturns = retail.returns + wholesale.returns;
  const topProducts = monthSales.topProducts(4);

  // Production
  const activeLines = await db.productionLine.findMany({
    where: { status: { in: ['PLANNED', 'IN_PRODUCTION'] } },
    include: { items: true, outputs: true },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });
  const recentCompletedLines = await db.productionLine.findMany({
    where: { status: 'COMPLETED' },
    orderBy: { completedAt: 'desc' },
    take: 3,
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Admin Control Panel & Analytics"
        subtitle="Live Retail POS, Wholesale orders, Raw Materials, Production Lines & Multi-Inventory status"
        actions={
          <div className="flex items-center gap-2">
            <Link href="/inventory/production">
              <Button variant="secondary" size="sm">
                <Factory className="w-4 h-4" /> Production
              </Button>
            </Link>
            <Link href="/inventory">
              <Button size="sm">
                <Package className="w-4 h-4" /> Product Inventory
              </Button>
            </Link>
          </div>
        }
      />

      {/* KPI Summary Cards */}
      <div className="stagger-rise grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4">
        <StatCard
          label={`Net sales · ${monthLabel}`}
          value={formatCurrency(totalRevenue)}
          subValue={`${retail.orders + wholesale.orders} invoices · ${formatCurrency(totalReturns)} returned`}
          icon={ReceiptText}
        />
        <StatCard
          label="Wholesale dealer credit"
          value={formatCurrency(totalWholesaleCreditBalance)}
          subValue={`Outstanding across ${wholesaleCredit._count._all} dealers`}
          icon={Building2}
          tone="wholesale"
        />
        <StatCard
          label="Finished goods valuation"
          value={formatCurrency(totalProductInventoryCost)}
          subValue={
            <StatusLine tone={lowStockPoolCount > 0 ? 'danger' : 'ok'}>
              {lowStockPoolCount > 0
                ? `${lowStockPoolCount} selling pool line${lowStockPoolCount === 1 ? '' : 's'} low or out of stock`
                : 'All selling pools above reorder point'}
            </StatusLine>
          }
          icon={Package}
        />
        <StatCard
          label="Raw material valuation"
          value={formatCurrency(totalMaterialCostValuation)}
          subValue={
            <StatusLine tone={lowMaterialCount > 0 ? 'danger' : 'ok'}>
              {`${materials.length} SKUs tracked · ${lowMaterialCount} at or below reorder`}
            </StatusLine>
          }
          icon={Boxes}
        />
      </div>

      {/* Retail vs Wholesale Performance & Multi-Inventory Breakdown */}
      <div className="stagger-rise grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-5">
        <Card className="lg:col-span-2 p-4 md:p-5 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-semibold text-sm text-text-primary">
                Retail vs. Wholesale Channel Analytics
              </h2>
              <p className="text-xs text-text-secondary mt-0.5">
                {monthLabel} · net sales after returns, gross margin and orders per channel
              </p>
            </div>
            <Link
              href="/reports"
              className="-my-1.5 inline-flex h-9 shrink-0 items-center gap-1 rounded-md px-2.5 text-xs font-semibold text-text-primary hover:bg-surface-hover"
            >
              Detailed Reports <ChevronRight className="w-3.5 h-3.5 text-text-tertiary" />
            </Link>
          </div>

          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            <div className="rounded-md border border-border border-l-[3px] border-l-retail bg-surface p-4 space-y-1">
              <span className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
                <ShoppingCart className="w-3.5 h-3.5 text-retail" /> Retail Channel
              </span>
              <p className="text-xl font-semibold text-text-primary tabular-nums">
                {formatCurrency(retail.revenue)}
              </p>
              <p className="text-2xs text-text-tertiary">
                {retail.orders} orders · {retail.marginPercent.toFixed(1)}% gross margin
              </p>
            </div>

            <div className="rounded-md border border-border border-l-[3px] border-l-wholesale bg-surface p-4 space-y-1">
              <span className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-wholesale" /> Wholesale Channel
              </span>
              <p className="text-xl font-semibold text-text-primary tabular-nums">
                {formatCurrency(wholesale.revenue)}
              </p>
              <p className="text-2xs text-text-tertiary">
                {wholesale.orders} invoices · {wholesale.marginPercent.toFixed(1)}% gross margin
              </p>
            </div>
          </div>

          {monthSales.zeroCostLineCount > 0 && (
            <p className="rounded-md border border-border border-l-[3px] border-l-warn-dot bg-surface px-3 py-2 text-2xs text-text-primary flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-warn" />
              {monthSales.zeroCostLineCount} sold line{monthSales.zeroCostLineCount === 1 ? ' has' : 's have'} no
              cost price, so margins above are overstated.
            </p>
          )}

          {/* Multi-Inventory Pools Breakdown */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
              <Warehouse className="w-4 h-4 text-text-tertiary" /> Multi-Inventory Stock Distribution
            </h3>

            <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2 md:gap-3 text-xs">
              {(
                [
                  { label: 'Central Factory Pool', units: totalCentralUnits, note: 'Finished goods deposit', edge: 'border-t-central', tint: 'bg-central-soft' },
                  { label: 'Retail POS Pool', units: totalRetailUnits, note: 'Store counter stock', edge: 'border-t-retail', tint: 'bg-retail-soft' },
                  { label: 'Wholesale Pool', units: totalWholesaleUnits, note: 'Dealer warehouse stock', edge: 'border-t-wholesale', tint: 'bg-wholesale-soft' },
                ] as const
              ).map((pool) => (
                <div
                  key={pool.label}
                  className={`flex items-center justify-between gap-2 rounded-md border border-border border-t-[3px] bg-surface p-3 min-[420px]:block ${pool.edge}`}
                >
                  <span className={`inline-block rounded-sm px-1.5 py-0.5 text-2xs font-medium text-text-primary min-[420px]:mb-1 ${pool.tint}`}>
                    {pool.label}
                  </span>
                  <span className="text-base font-semibold text-text-primary tabular-nums min-[420px]:block">
                    {pool.units.toLocaleString()} units
                  </span>
                  <span className="text-3xs text-text-secondary mt-0.5 hidden min-[420px]:block">{pool.note}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Top Selling Products */}
          <div>
            <h3 className="text-xs font-semibold text-text-secondary mb-2">
              Top Performing Products · {monthLabel}
            </h3>
            <div className="divide-y divide-border rounded-md border border-border">
              {topProducts.length === 0 ? (
                <p className="text-xs text-text-tertiary p-3">No sales recorded this month yet.</p>
              ) : (
                topProducts.map((prod, i) => (
                  <div key={i} className="px-3 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`size-6 rounded-md font-semibold flex items-center justify-center text-2xs shrink-0 tabular-nums ${
                          i === 0 ? 'bg-ink text-white' : 'border border-border bg-surface text-text-secondary'
                        }`}
                      >
                        {i + 1}
                      </span>
                      <div className="min-w-0">
                        <h4 className="font-medium text-text-primary truncate">{prod.name}</h4>
                        <p className="text-2xs text-text-tertiary">{prod.category}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-semibold text-text-primary tabular-nums">
                        {formatCurrency(prod.revenue)}
                      </span>
                      <span className="text-2xs text-text-tertiary block">{prod.units} sold</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>

        {/* Manufacturing & Active Production Widget */}
        <Card className="p-4 md:p-5 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-semibold text-sm text-text-primary flex items-center gap-2">
                <Factory className="w-4 h-4 text-text-tertiary" /> Active Production Lines
              </h2>
              <Link
                href="/inventory/production"
                className="-my-1.5 inline-flex h-9 shrink-0 items-center gap-1 rounded-md px-2.5 text-2xs font-semibold text-text-primary hover:bg-surface-hover"
              >
                Manage Lines <ChevronRight className="w-3.5 h-3.5 text-text-tertiary" />
              </Link>
            </div>

            <div className="space-y-2">
              {activeLines.length === 0 ? (
                <p className="text-xs text-text-tertiary rounded-md border border-dashed border-border p-3">
                  No planned or in-progress production lines.
                </p>
              ) : (
                activeLines.map((line) => {
                  // Line-level plannedQuantity stays 0 until completion; plans live on the outputs.
                  const plannedUnits = line.outputs.reduce((acc, o) => acc + o.plannedQuantity, 0);
                  const estimatedCost =
                    line.items.reduce((acc, i) => acc + i.quantityRequired * i.unitCost, 0) +
                    line.laborOverheadCost;
                  return (
                    <div key={line.id} className="p-3 rounded-md border border-border space-y-1 bg-surface">
                      <div className="flex justify-between items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-text-primary">{line.lineCode}</span>
                        <Badge variant={line.status === 'IN_PRODUCTION' ? 'warning' : 'neutral'}>
                          {line.status.replace('_', ' ')}
                        </Badge>
                      </div>
                      <p className="text-2xs font-medium text-text-secondary truncate">{line.name}</p>
                      <div className="flex flex-wrap justify-between items-center gap-x-2 text-3xs text-text-tertiary pt-1">
                        <span>Planned: {plannedUnits} units</span>
                        <span className="font-semibold text-text-primary">
                          Est. {formatCurrency(estimatedCost)} run cost
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {recentCompletedLines.length > 0 && (
              <div className="mt-4 space-y-1.5">
                <h3 className="text-2xs font-semibold text-text-secondary">Recently completed</h3>
                {recentCompletedLines.map((line) => (
                  <div
                    key={line.id}
                    className="flex justify-between items-center gap-2 text-3xs text-text-tertiary border-b border-border pb-1.5 last:border-0"
                  >
                    <span className="truncate">
                      <span className="font-mono text-text-primary">{line.lineCode}</span> · {line.completedQuantity} units
                    </span>
                    <span className="font-semibold text-text-primary shrink-0">
                      {formatCurrency(line.unitProductionCost)} / unit
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-3 rounded-md bg-canvas border border-border text-xs text-text-secondary space-y-1">
            <p className="font-semibold text-text-primary flex items-center gap-1.5">
              <ArrowRightLeft className="w-3.5 h-3.5 text-central" /> Direct Stock Allocation
            </p>
            <p className="text-2xs">
              Finished goods from completed production runs deposit into Central Inventory. Admin can move products into Retail &amp; Wholesale inventories anytime.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}

/** Status sub-line for a stat card: the words sit on a soft status tint; text stays ink. */
function StatusLine({ tone, children }: { tone: 'ok' | 'danger'; children: React.ReactNode }) {
  return (
    <span
      className={`inline-block rounded-sm border px-1.5 py-0.5 text-text-primary ${
        tone === 'ok' ? 'border-ok-border bg-ok-soft' : 'border-danger-soft-border bg-danger-soft'
      }`}
    >
      {children}
    </span>
  );
}
