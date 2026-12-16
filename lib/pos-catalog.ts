export interface PosCategoryOption {
  id: string;
  name: string;
  icon?: string | null;
}

/** Categories that have at least one active product in the POS catalog. */
export function categoriesForPosProducts<T extends { categoryId: string }>(
  allCategories: PosCategoryOption[],
  products: T[]
): PosCategoryOption[] {
  const usedIds = new Set(products.map((p) => p.categoryId));
  return allCategories.filter((c) => usedIds.has(c.id));
}
