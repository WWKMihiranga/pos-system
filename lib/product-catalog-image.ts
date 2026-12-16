/**
 * Thumbnail for a product row or POS tile: the default variant's image, else the first
 * variant with one, else the product's own image (older and seeded products keep it there).
 */
export function productCatalogImageUrl(product: {
  defaultVariantId?: string | null;
  imageUrl?: string | null;
  variants: Array<{ id: string; imageUrl?: string | null }>;
}): string | null {
  if (product.defaultVariantId) {
    const d = product.variants.find((v) => v.id === product.defaultVariantId);
    if (d?.imageUrl) return d.imageUrl;
  }
  for (const v of product.variants) {
    if (v.imageUrl) return v.imageUrl;
  }
  return product.imageUrl || null;
}
