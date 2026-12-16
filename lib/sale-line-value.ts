/**
 * Sale line `totalPrice` is the gross line value (unit price × qty). Item discounts sit on
 * `discount`, and cart / promo / dealer discounts only exist in the invoice `grandTotal`.
 * These helpers spread the whole invoice discount across lines so line values add up to
 * what the customer actually paid.
 */

interface SaleLineLike {
  id: string;
  quantity: number;
  discount: number;
  totalPrice: number;
}

interface SaleLike {
  grandTotal: number;
  items: SaleLineLike[];
}

/** Net value per sale item id; the values sum to `sale.grandTotal`. */
export function netSaleLineValues(sale: SaleLike): Map<string, number> {
  const lineNets = sale.items.map((item) => ({
    id: item.id,
    net: Math.max(0, item.totalPrice - (item.discount || 0)),
  }));
  const sumNet = lineNets.reduce((acc, line) => acc + line.net, 0);
  const factor = sumNet > 0 ? sale.grandTotal / sumNet : 0;

  const values = new Map<string, number>();
  for (const line of lineNets) {
    values.set(line.id, line.net * factor);
  }
  return values;
}

/** Net price paid per unit on one sale line (used as the default refund price). */
export function netSaleUnitPrice(sale: SaleLike, itemId: string): number {
  const item = sale.items.find((i) => i.id === itemId);
  if (!item || item.quantity <= 0) return 0;
  const lineValue = netSaleLineValues(sale).get(itemId) ?? 0;
  return lineValue / item.quantity;
}
