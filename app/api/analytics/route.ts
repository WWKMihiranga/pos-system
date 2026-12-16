import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import {
  ANALYTICS_START_YEAR,
  currentShopMonthKey,
  dayKeysForShopMonth,
  formatShopMonthLabel,
  isInRange,
  lastNDayKeys,
  parseYearMonth,
  recentShopMonthKeys,
  shopDateKey,
  shopMonthKey,
  shopMonthRangeUtc,
} from '@/lib/analytics-date';
import { loadSalesAnalytics } from '@/lib/sales-analytics';

const ALL_TIME_TREND_DAYS = 30;
const LOW_STOCK_LIST_LIMIT = 15;

type PeriodMode = 'month' | 'all';

function resolvePeriod(searchParams: URLSearchParams): {
  mode: PeriodMode;
  monthKey: string | null;
  year: number;
  month: number;
  rangeStart: Date | null;
  rangeEnd: Date | null;
  periodLabel: string;
} {
  const raw = searchParams.get('month');
  if (raw === 'all') {
    return {
      mode: 'all',
      monthKey: null,
      year: 0,
      month: 0,
      rangeStart: null,
      rangeEnd: null,
      periodLabel: 'All time',
    };
  }

  const parsed = raw ? parseYearMonth(raw) : null;
  const current = currentShopMonthKey();
  const monthKey = parsed
    ? `${parsed.year}-${String(parsed.month).padStart(2, '0')}`
    : current;
  const ym = parseYearMonth(monthKey)!;
  const { start, end } = shopMonthRangeUtc(ym.year, ym.month);

  return {
    mode: 'month',
    monthKey,
    year: ym.year,
    month: ym.month,
    rangeStart: start,
    rangeEnd: end,
    periodLabel: formatShopMonthLabel(ym.year, ym.month),
  };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const period = resolvePeriod(searchParams);

    const inPeriod = (date: Date) =>
      period.mode === 'all' || !period.rangeStart || !period.rangeEnd
        ? true
        : isInRange(date, period.rangeStart, period.rangeEnd);

    const salesData = await loadSalesAnalytics(
      period.mode === 'all' || !period.rangeStart || !period.rangeEnd
        ? null
        : { start: period.rangeStart, end: period.rangeEnd }
    );
    const { sales, periodSales, reportableReturns, periodReturns, channelTotals, zeroCostLineCount } =
      salesData;

    let dayKeys: string[] = [];
    const trendByDay: Record<
      string,
      { date: string; label: string; retail: number; wholesale: number; total: number }
    > = {};

    dayKeys =
      period.mode === 'month'
        ? dayKeysForShopMonth(period.year, period.month)
        : lastNDayKeys(ALL_TIME_TREND_DAYS);
    for (const key of dayKeys) {
      const [, month, day] = key.split('-');
      trendByDay[key] = {
        date: key,
        label: `${day}/${month}`,
        retail: 0,
        wholesale: 0,
        total: 0,
      };
    }
    const addToTrend = (date: Date, saleType: string, amount: number) => {
      const bucket = trendByDay[shopDateKey(date)];
      if (!bucket) return;
      if (saleType === 'RETAIL') bucket.retail += amount;
      else bucket.wholesale += amount;
      bucket.total += amount;
    };
    for (const sale of sales) addToTrend(sale.createdAt, sale.saleType, sale.grandTotal);
    for (const ret of reportableReturns) addToTrend(ret.createdAt, ret.sale.saleType, -ret.refundAmount);

    const retailRevenue = channelTotals.RETAIL.gross - channelTotals.RETAIL.returns;
    const wholesaleRevenue = channelTotals.WHOLESALE.gross - channelTotals.WHOLESALE.returns;
    const retailCogs = channelTotals.RETAIL.cogs;
    const wholesaleCogs = channelTotals.WHOLESALE.cogs;
    const retailOrders = channelTotals.RETAIL.orders;
    const wholesaleOrders = channelTotals.WHOLESALE.orders;

    // Money actually received: retail cash tendered is capped at the invoice (the rest was change),
    // wholesale uses dated payment records so later credit settlements land in the right period.
    const paymentTotals: Record<string, number> = {};
    for (const sale of periodSales) {
      if (sale.saleType !== 'RETAIL') continue;
      const collected = Math.min(sale.paidAmount, sale.grandTotal);
      if (collected <= 0) continue;
      paymentTotals[sale.paymentMethod] = (paymentTotals[sale.paymentMethod] || 0) + collected;
    }
    const wholesalePayments = await db.wholesalePayment.findMany({
      where:
        period.mode === 'all' || !period.rangeStart || !period.rangeEnd
          ? undefined
          : { paymentDate: { gte: period.rangeStart, lt: period.rangeEnd } },
      select: { amount: true, paymentMethod: true },
    });
    for (const payment of wholesalePayments) {
      paymentTotals[payment.paymentMethod] =
        (paymentTotals[payment.paymentMethod] || 0) + payment.amount;
    }
    const totalCollected = Object.values(paymentTotals).reduce((acc, v) => acc + v, 0);

    const totalRevenue = retailRevenue + wholesaleRevenue;
    const totalCogs = retailCogs + wholesaleCogs;
    const grossProfit = totalRevenue - totalCogs;
    const grossMarginPercent = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;

    const retailMarginPercent =
      retailRevenue > 0 ? ((retailRevenue - retailCogs) / retailRevenue) * 100 : 0;
    const wholesaleMarginPercent =
      wholesaleRevenue > 0 ? ((wholesaleRevenue - wholesaleCogs) / wholesaleRevenue) * 100 : 0;

    const topProducts = salesData.topProducts(8);
    const topCategories = salesData.topCategories(8);

    const variants = await db.productVariant.findMany({
      include: { product: { include: { category: true } } },
    });

    let centralStockValuation = 0;
    let retailStockValuation = 0;
    let wholesaleStockValuation = 0;
    let totalCentralUnits = 0;
    let totalRetailUnits = 0;
    let totalWholesaleUnits = 0;
    let lowStockCount = 0;

    const lowStockItems: Array<{
      sku: string;
      productName: string;
      pool: string;
      quantity: number;
      reorderPoint: number;
    }> = [];

    for (const v of variants) {
      centralStockValuation += v.costPrice * v.centralStock;
      retailStockValuation += v.costPrice * v.retailStock;
      wholesaleStockValuation += v.costPrice * v.wholesaleStock;
      totalCentralUnits += v.centralStock;
      totalRetailUnits += v.retailStock;
      totalWholesaleUnits += v.wholesaleStock;

      if (!v.product.isActive) continue;

      // Selling pools only; central is a staging pool and is routinely emptied by transfers.
      // Out-of-stock (0) is the most urgent case, so it is included.
      const pools = [
        { pool: 'Retail', quantity: v.retailStock },
        { pool: 'Wholesale', quantity: v.wholesaleStock },
      ] as const;

      for (const p of pools) {
        if (p.quantity <= v.reorderPoint) {
          lowStockCount += 1;
          lowStockItems.push({
            sku: v.sku,
            productName: v.product.name,
            pool: p.pool,
            quantity: p.quantity,
            reorderPoint: v.reorderPoint,
          });
        }
      }
    }

    lowStockItems.sort((a, b) => a.quantity - b.quantity || a.sku.localeCompare(b.sku));
    lowStockItems.splice(LOW_STOCK_LIST_LIMIT);

    const materials = await db.material.findMany();
    let totalMaterialValuation = 0;
    let totalMaterialUnits = 0;
    let lowMaterialCount = 0;

    for (const m of materials) {
      totalMaterialValuation += m.unitCost * m.stockQuantity;
      totalMaterialUnits += m.stockQuantity;
      if (m.stockQuantity <= m.reorderPoint) lowMaterialCount += 1;
    }

    const productionLines = await db.productionLine.findMany({
      orderBy: { createdAt: 'desc' },
    });

    const activeProductionCount = productionLines.filter(
      (p) => p.status === 'IN_PRODUCTION' || p.status === 'PLANNED'
    ).length;
    const completedInPeriod = productionLines.filter(
      (p) => p.status === 'COMPLETED' && p.completedAt && inPeriod(p.completedAt)
    );
    const completedProductionCount = completedInPeriod.length;
    const totalProductionSpend = completedInPeriod.reduce((acc, p) => acc + p.totalProductionCost, 0);
    const totalLaborSpend = completedInPeriod.reduce((acc, p) => acc + p.laborOverheadCost, 0);
    const totalUnitsProduced = completedInPeriod.reduce((acc, p) => acc + p.completedQuantity, 0);

    const wholesaleCustomers = await db.customer.findMany({
      where: { customerType: 'WHOLESALE' },
      orderBy: { currentBalance: 'desc' },
    });

    const totalCreditLimit = wholesaleCustomers.reduce((acc, c) => acc + c.creditLimit, 0);
    const totalOutstanding = wholesaleCustomers.reduce((acc, c) => acc + c.currentBalance, 0);
    const creditUtilizationPercent =
      totalCreditLimit > 0 ? (totalOutstanding / totalCreditLimit) * 100 : 0;

    const topDealersByBalance = wholesaleCustomers
      .filter((c) => c.currentBalance > 0)
      .slice(0, 8)
      .map((c) => ({
        id: c.id,
        name: c.businessName || c.name,
        balance: c.currentBalance,
        creditLimit: c.creditLimit,
      }));

    const monthsWithSales = new Set(sales.map((s) => shopMonthKey(s.createdAt)));
    const minMonthKey = `${ANALYTICS_START_YEAR}-01`;
    const selectableMonths = [
      ...new Set([...recentShopMonthKeys(24), ...monthsWithSales]),
    ]
      .filter((key) => key >= minMonthKey)
      .sort((a, b) => b.localeCompare(a));

    const paymentBreakdown = Object.entries(paymentTotals)
      .map(([method, amount]) => ({
        method: method.replace(/_/g, ' '),
        amount,
        share: totalCollected > 0 ? (amount / totalCollected) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return NextResponse.json({
      success: true,
      meta: {
        periodMode: period.mode,
        month: period.monthKey,
        periodLabel: period.periodLabel,
        trendDays: period.mode === 'month' ? dayKeys.length : ALL_TIME_TREND_DAYS,
        trendCaption:
          period.mode === 'month'
            ? `Daily net sales (after returns) for ${period.periodLabel}`
            : `Daily net sales (after returns), last ${ALL_TIME_TREND_DAYS} days`,
        selectableMonths,
      },
      channels: {
        retail: {
          grossRevenue: channelTotals.RETAIL.gross,
          returns: channelTotals.RETAIL.returns,
          revenue: retailRevenue,
          orders: retailOrders,
          cogs: retailCogs,
          profit: retailRevenue - retailCogs,
          marginPercent: retailMarginPercent,
        },
        wholesale: {
          grossRevenue: channelTotals.WHOLESALE.gross,
          returns: channelTotals.WHOLESALE.returns,
          revenue: wholesaleRevenue,
          orders: wholesaleOrders,
          cogs: wholesaleCogs,
          profit: wholesaleRevenue - wholesaleCogs,
          marginPercent: wholesaleMarginPercent,
        },
        summary: {
          grossRevenue: channelTotals.RETAIL.gross + channelTotals.WHOLESALE.gross,
          totalReturns: channelTotals.RETAIL.returns + channelTotals.WHOLESALE.returns,
          totalRevenue,
          totalOrders: retailOrders + wholesaleOrders,
          totalCogs,
          grossProfit,
          grossMarginPercent,
          zeroCostLineCount,
        },
      },
      salesTrend: dayKeys.map((k) => trendByDay[k]),
      paymentBreakdown,
      totalCollected,
      topProducts,
      topCategories,
      inventoryPools: {
        central: { units: totalCentralUnits, valuation: centralStockValuation },
        retail: { units: totalRetailUnits, valuation: retailStockValuation },
        wholesale: { units: totalWholesaleUnits, valuation: wholesaleStockValuation },
        materials: {
          units: totalMaterialUnits,
          valuation: totalMaterialValuation,
          count: materials.length,
          lowStockCount: lowMaterialCount,
        },
        lowStockVariantPools: lowStockCount,
        lowStockItems,
        finishedGoodsValuation:
          centralStockValuation + retailStockValuation + wholesaleStockValuation,
      },
      production: {
        activeCount: activeProductionCount,
        completedCount: completedProductionCount,
        totalSpend: totalProductionSpend,
        laborSpend: totalLaborSpend,
        unitsProduced: totalUnitsProduced,
      },
      credit: {
        totalCreditLimit,
        totalOutstanding,
        creditUtilizationPercent,
        dealerCount: wholesaleCustomers.length,
        topDealersByBalance,
      },
      returns: {
        totalRefunds: periodReturns.reduce((acc, r) => acc + r.refundAmount, 0),
        totalCount: periodReturns.length,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch analytics' },
      { status: 500 }
    );
  }
}
