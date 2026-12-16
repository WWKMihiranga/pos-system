type MaterialRow = {
  id: string;
  code: string;
  category: string;
  supplierName: string | null;
};

type PoMaterialLink = {
  materialId: string | null;
  purchaseOrder: {
    createdAt: Date;
    receivedDate: Date | null;
    supplier: { name: string };
  };
  materialType: { code: string } | null;
};

/** Fill supplierName from latest PO when the material record has none (e.g. type-only receives). */
export function resolveMaterialSupplierNames(
  materials: MaterialRow[],
  poItems: PoMaterialLink[]
): Map<string, string> {
  const sorted = [...poItems].sort((a, b) => {
    const aTime = (a.purchaseOrder.receivedDate ?? a.purchaseOrder.createdAt).getTime();
    const bTime = (b.purchaseOrder.receivedDate ?? b.purchaseOrder.createdAt).getTime();
    return bTime - aTime;
  });

  const resolved = new Map<string, string>();

  for (const material of materials) {
    if (material.supplierName?.trim()) continue;

    const match = sorted.find(
      (item) =>
        item.materialId === material.id ||
        (item.materialType?.code === material.category && item.materialType != null)
    );
    const name = match?.purchaseOrder.supplier.name?.trim();
    if (name) resolved.set(material.id, name);
  }

  return resolved;
}
