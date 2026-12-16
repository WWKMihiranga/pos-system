/** Thumbnail for a product row or POS tile — from default or first variant with an image. */
export function productCatalogImageUrl(product: {
  defaultVariantId?: string | null;
  variants: Array<{ id: string; imageUrl?: string | null }>;
}): string | null {
  if (product.defaultVariantId) {
    const d = product.variants.find((v) => v.id === product.defaultVariantId);
    if (d?.imageUrl) return d.imageUrl;
  }
  for (const v of product.variants) {
    if (v.imageUrl) return v.imageUrl;
  }
  return null;
}
