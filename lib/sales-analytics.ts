import { db } from '@/lib/db';
import { isInRange } from '@/lib/analytics-date';
import { netSaleLineValues } from '@/lib/sale-line-value';

/** Sale statuses that count as revenue (cancelled invoices are excluded). */
export const REPORTABLE_SALE_STATUSES = ['COMPLETED', 'PARTIAL', 'PENDING_CREDIT'];

export interface ChannelTotals {
  gross: number;
  returns: number;
  cogs: number;
  orders: number;
}

export interface RankedSalesRow {
  name: string;
  category: string;
  units: number;
  revenue: number;
}

export interface RankedCategoryRow {
  name: string;
  revenue: number;
  units: number;
}

type ProductRef = { id: string; name: string; categoryId: string; category: string };

/**
 * Net sales for a period (null range = all time). Returns are booked in the period the refund
 * was given; line revenue is net of every invoice discount so rankings reconcile to revenue.
 */
export async function loadSalesAnalytics(range: { start: Date; end: Date } | null) {
  const inPeriod = (date: Date) => (range ? isInRange(date, range.start, range.end) : true);

  const sales = await db.sale.findMany({
    where: { status: { in: REPORTABLE_SALE_STATUSES } },
    include: {
      items: {
        include: {
          variant: {
            include: {
              product: { include: { category: true } },
            },
          },
        },
      },
    },
  });
  const periodSales = sales.filter((s) => inPeriod(s.createdAt));

  const allReturns = await db.saleReturn.findMany({
    include: {
      sale: { select: { saleType: true, status: true } },
      items: { include: { saleItem: true } },
    },
  });
  const reportableReturns = allReturns.filter((r) =>
    REPORTABLE_SALE_STATUSES.includes(r.sale.status)
  );
  const periodReturns = reportableReturns.filter((r) => inPeriod(r.createdAt));

  const channelTotals: Record<'RETAIL' | 'WHOLESALE', ChannelTotals> = {
    RETAIL: { gross: 0, returns: 0, cogs: 0, orders: 0 },
    WHOLESALE: { gross: 0, returns: 0, cogs: 0, orders: 0 },
  };
  const channelOf = (saleType: string) =>
    saleType === 'RETAIL' ? channelTotals.RETAIL : channelTotals.WHOLESALE;

  const productMap = new Map<string, RankedSalesRow>();
  const categoryMap = new Map<string, RankedCategoryRow>();
  const variantProduct = new Map<string, ProductRef>();

  const addToProduct = (product: ProductRef, units: number, revenue: number) => {
    const existing = productMap.get(product.id) || {
      name: product.name,
      category: product.category,
      units: 0,
      revenue: 0,
    };
    existing.units += units;
    existing.revenue += revenue;
    productMap.set(product.id, existing);

    const catExisting = categoryMap.get(product.categoryId) || {
      name: product.category,
      revenue: 0,
      units: 0,
    };
    catExisting.units += units;
    catExisting.revenue += revenue;
    categoryMap.set(product.categoryId, catExisting);
  };

  for (const sale of sales) {
    for (const item of sale.items) {
      const product = item.variant.product;
      variantProduct.set(item.variantId, {
        id: product.id,
        name: product.name,
        categoryId: product.categoryId,
        category: product.category.name,
      });
    }
  }

  // Lines sold with no recorded cost overstate profit; surfaced so the UI can warn.
  let zeroCostLineCount = 0;

  for (const sale of periodSales) {
    zeroCostLineCount += sale.items.filter((i) => i.costPrice <= 0).length;
    const channel = channelOf(sale.saleType);
    channel.gross += sale.grandTotal;
    channel.orders += 1;
    channel.cogs += sale.items.reduce((acc, i) => acc + i.costPrice * i.quantity, 0);

    const lineValues = netSaleLineValues(sale);
    for (const item of sale.items) {
      addToProduct(variantProduct.get(item.variantId)!, item.quantity, lineValues.get(item.id) ?? 0);
    }
  }

  for (const ret of periodReturns) {
    const channel = channelOf(ret.sale.saleType);
    channel.returns += ret.refundAmount;
    for (const ri of ret.items) {
      channel.cogs -= ri.saleItem.costPrice * ri.quantity;
      const product = variantProduct.get(ri.saleItem.variantId);
      if (product) addToProduct(product, -ri.quantity, -ri.refundPrice * ri.quantity);
    }
  }

  const rank = <T extends { units: number; revenue: number }>(rows: Iterable<T>, limit: number) =>
    [...rows]
      .filter((r) => r.units !== 0 || Math.abs(r.revenue) > 0.005)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, limit);

  return {
    sales,
    periodSales,
    reportableReturns,
    periodReturns,
    channelTotals,
    zeroCostLineCount,
    topProducts: (limit: number) => rank(productMap.values(), limit),
    topCategories: (limit: number) => rank(categoryMap.values(), limit),
  };
}

export function channelSummary(totals: ChannelTotals) {
  const revenue = totals.gross - totals.returns;
  return {
    grossRevenue: totals.gross,
    returns: totals.returns,
    revenue,
    orders: totals.orders,
    cogs: totals.cogs,
    profit: revenue - totals.cogs,
    marginPercent: revenue > 0 ? ((revenue - totals.cogs) / revenue) * 100 : 0,
  };
}
