/** Selling price shown in the product catalog (retail is canonical; cost is legacy fallback). */
export function variantCatalogPrice(variant: { retailPrice: number; costPrice: number }): number {
  if (variant.retailPrice > 0) return variant.retailPrice;
  return variant.costPrice;
}

/** Wholesale selling price for a variant (falls back to retail/catalog price if unset). */
export function variantWholesalePrice(variant: {
  wholesalePrice: number;
  retailPrice: number;
  costPrice?: number;
}): number {
  if (variant.wholesalePrice > 0) return variant.wholesalePrice;
  return variantCatalogPrice({ retailPrice: variant.retailPrice, costPrice: variant.costPrice ?? 0 });
}

export function parseVariantCatalogPrice(body: Record<string, unknown>): number {
  const raw = body.price ?? body.retailPrice ?? body.costPrice;
  return Math.max(0, parseFloat(String(raw)) || 0);
}

/** Parse optional wholesale price input, falling back to retail price when blank or <= 0. */
export function parseVariantWholesalePrice(
  rawWholesalePrice: unknown,
  fallbackRetailPrice: number
): number {
  if (
    rawWholesalePrice === undefined ||
    rawWholesalePrice === null ||
    String(rawWholesalePrice).trim() === ''
  ) {
    return fallbackRetailPrice;
  }
  const parsed = parseFloat(String(rawWholesalePrice));
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallbackRetailPrice;
  }
  return parsed;
}
