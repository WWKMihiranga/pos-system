export type RecipeCostInput = {
  materialId: string;
  code: string;
  name: string;
  unit: string;
  quantity: number;
  unitCost: number;
  stockQuantity?: number;
};

export type RecipeCostLine = RecipeCostInput & {
  lineCost: number;
};

export type RecipeCostPreview = {
  batches: number;
  lines: RecipeCostLine[];
  materialCost: number;
  labourCost: number;
  totalCost: number;
  outputQuantity: number;
  unitCost: number;
};

/** Scale a saved recipe by batch count using the current material unit costs. */
export function previewRecipeCost(
  items: RecipeCostInput[],
  labourCostPerBatch: number,
  outputQuantityPerBatch: number,
  batches = 1
): RecipeCostPreview {
  const scale = Number.isFinite(batches) && batches > 0 ? batches : 0;
  const lines = items.map((item) => {
    const quantity = item.quantity * scale;
    return {
      ...item,
      quantity,
      lineCost: quantity * item.unitCost,
    };
  });
  const materialCost = lines.reduce((sum, line) => sum + line.lineCost, 0);
  const labourCost = (Number.isFinite(labourCostPerBatch) ? labourCostPerBatch : 0) * scale;
  const totalCost = materialCost + labourCost;
  const outputQuantity =
    (Number.isFinite(outputQuantityPerBatch) ? outputQuantityPerBatch : 0) * scale;
  const unitCost = outputQuantity > 0 ? totalCost / outputQuantity : 0;

  return {
    batches: scale,
    lines,
    materialCost,
    labourCost,
    totalCost,
    outputQuantity,
    unitCost,
  };
}

export type RecipeItemInput = {
  materialId: string;
  quantity: number;
};

export type RecipeWriteInput = {
  code: string;
  name: string;
  notes: string | null;
  labourCost: number;
  outputCode: string;
  outputName: string;
  outputCategory: string;
  outputUnit: string;
  outputQuantity: number;
  items: RecipeItemInput[];
};

function requiredText(value: unknown, label: string): string {
  const text = String(value ?? '').trim();
  if (!text) {
    throw new Error(`${label} is required`);
  }
  return text;
}

function nonNegativeNumber(value: unknown, label: string): number {
  const amount = typeof value === 'number' ? value : parseFloat(String(value));
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(`${label} must be zero or greater`);
  }
  return amount;
}

function positiveWholeNumber(value: unknown, label: string): number {
  const amount = typeof value === 'number' ? value : parseFloat(String(value));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`${label} must be a whole number greater than zero`);
  }
  return Math.max(1, Math.round(amount));
}

function parseItemList(rawItems: unknown): RecipeItemInput[] {
  const rows = Array.isArray(rawItems) ? rawItems : [];
  const seen = new Set<string>();
  const items: RecipeItemInput[] = [];

  for (const raw of rows) {
    const row = (raw ?? {}) as Record<string, unknown>;
    const materialId = String(row.materialId ?? '').trim();
    const rawQuantity = typeof row.quantity === 'number' ? row.quantity : parseFloat(String(row.quantity ?? ''));
    if (!materialId && (!Number.isFinite(rawQuantity) || rawQuantity === 0)) continue;
    if (!materialId) {
      throw new Error('Select a raw material for every recipe line');
    }
    const quantity = positiveWholeNumber(row.quantity, 'Raw material quantity');
    if (seen.has(materialId)) {
      throw new Error('Each raw material can only be added once per recipe');
    }
    seen.add(materialId);
    items.push({ materialId, quantity });
  }

  if (items.length === 0) {
    throw new Error('Add at least one raw material to the recipe');
  }

  return items;
}

/** Actual amounts for one run. Null when the client did not send an override. */
export function parseRecipeRunOverride(body: unknown): {
  labourCost: number;
  outputQuantity: number;
  items: RecipeItemInput[];
} | null {
  const source = (body ?? {}) as Record<string, unknown>;
  if (!Array.isArray(source.items)) return null;
  return {
    labourCost: nonNegativeNumber(source.labourCost ?? 0, 'Labour cost'),
    outputQuantity: positiveWholeNumber(source.outputQuantity, 'Output quantity'),
    items: parseItemList(source.items),
  };
}

export function parseRecipeWriteInput(body: unknown): RecipeWriteInput {
  const source = (body ?? {}) as Record<string, unknown>;
  const items = parseItemList(source.items);

  return {
    code: requiredText(source.code, 'Recipe code').toUpperCase(),
    name: requiredText(source.name, 'Recipe name'),
    notes: String(source.notes ?? '').trim() || null,
    labourCost: nonNegativeNumber(source.labourCost ?? 0, 'Labour cost'),
    outputCode: requiredText(source.outputCode, 'Finished material code').toUpperCase(),
    outputName: requiredText(source.outputName, 'Finished material name'),
    outputCategory: String(source.outputCategory ?? '').trim().toUpperCase() || 'FINISHED',
    outputUnit: requiredText(source.outputUnit, 'Finished material unit').toUpperCase(),
    outputQuantity: positiveWholeNumber(source.outputQuantity, 'Output quantity'),
    items,
  };
}

export function parseBatchCount(value: unknown): number {
  const batches = positiveWholeNumber(value ?? 1, 'Batches');
  if (batches > 100_000) {
    throw new Error('Batches cannot exceed 100,000');
  }
  return batches;
}
