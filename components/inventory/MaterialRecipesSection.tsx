'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Factory, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { formatDateTime } from '@/lib/datetime';
import { previewRecipeCost, parseRecipeWriteInput, type RecipeCostPreview } from '@/lib/material-recipes';
import { refreshCashDrawerCache } from '@/lib/cash-drawer';
import { formatCurrency } from '@/lib/pricing-engine';
import type { MaterialItem, MaterialRecipe } from '@/types';

import { toast } from '@/lib/toast';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ModalFrame } from '@/components/ui/ModalFrame';
const UNITS = ['PCS', 'KG', 'METERS', 'YARD', 'SET', 'LITERS'] as const;

type DraftLine = {
  key: string;
  materialId: string;
  quantity: string;
};

interface MaterialRecipesSectionProps {
  initialRecipes: MaterialRecipe[];
  initialMaterials: MaterialItem[];
  refreshKey: number;
  onInventoryChanged: () => void;
  onNotify: (message: string) => void;
}

function formatQty(value: number) {
  return value.toLocaleString('en-US', { maximumFractionDigits: 4 });
}

/** Quantity spinners use whole units. A decimal step makes the arrows jump by 0.01. */
function wholeQtyValue(raw: string): string {
  if (raw.trim() === '') return '';
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return '';
  return String(Math.max(0, Math.round(parsed)));
}

function lineKey() {
  return Math.random().toString(36).slice(2, 10);
}

function CostBreakdown({
  preview,
  outputUnit,
  showStock,
}: {
  preview: RecipeCostPreview;
  outputUnit: string;
  showStock?: boolean;
}) {
  return (
    <div className="border border-border rounded-sm overflow-hidden">
      <table className="data-table w-full text-left text-xs">
        <thead className="bg-surface-hover text-text-tertiary text-3xs uppercase">
          <tr>
            <th className="px-3 py-2 font-medium">Raw material</th>
            <th className="px-3 py-2 font-medium text-right">Qty</th>
            <th className="px-3 py-2 font-medium text-right">Unit cost</th>
            <th className="px-3 py-2 font-medium text-right">Line cost</th>
            {showStock && <th className="px-3 py-2 font-medium text-right">In stock</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {preview.lines.length === 0 ? (
            <tr>
              <td colSpan={showStock ? 5 : 4} className="px-3 py-3 text-text-tertiary">
                Add raw materials to see the cost breakdown.
              </td>
            </tr>
          ) : (
            preview.lines.map((line) => {
              const short = (line.stockQuantity ?? 0) + 1e-9 < line.quantity;
              return (
                <tr key={line.materialId} className={short && showStock ? 'text-danger' : undefined}>
                  <td data-label="Raw material" className="px-3 py-2">
                    <span className="font-mono font-semibold">{line.code}</span>
                    <span className="text-text-tertiary"> · {line.name}</span>
                  </td>
                  <td data-label="Qty" className="px-3 py-2 text-right tabular-nums">
                    {formatQty(line.quantity)} {line.unit}
                  </td>
                  <td data-label="Unit cost" className="px-3 py-2 text-right tabular-nums">{formatCurrency(line.unitCost)}</td>
                  <td data-label="Line cost" className="px-3 py-2 text-right tabular-nums font-medium">{formatCurrency(line.lineCost)}</td>
                  {showStock && (
                    <td data-label="In stock" className="px-3 py-2 text-right tabular-nums">
                      {formatQty(line.stockQuantity ?? 0)} {line.unit}
                      {short ? ' · short' : ''}
                    </td>
                  )}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
      <div className="border-t border-border bg-surface-hover px-3 py-2.5 space-y-1 text-xs">
        <div className="flex justify-between text-text-secondary">
          <span>Materials</span>
          <span className="tabular-nums">{formatCurrency(preview.materialCost)}</span>
        </div>
        <div className="flex justify-between text-text-secondary">
          <span>Labour</span>
          <span className="tabular-nums">{formatCurrency(preview.labourCost)}</span>
        </div>
        <div className="flex justify-between font-semibold text-text-primary">
          <span>Total production cost</span>
          <span className="tabular-nums">{formatCurrency(preview.totalCost)}</span>
        </div>
        <div className="flex justify-between font-semibold text-text-primary">
          <span>Unit cost</span>
          <span className="tabular-nums">
            {formatCurrency(preview.unitCost)} / {outputUnit || 'unit'}
          </span>
        </div>
      </div>
    </div>
  );
}

export function MaterialRecipesSection({
  initialRecipes,
  initialMaterials,
  refreshKey,
  onInventoryChanged,
  onNotify,
}: MaterialRecipesSectionProps) {
  const confirmAction = useConfirm();
  const [recipes, setRecipes] = useState<MaterialRecipe[]>(initialRecipes);
  const [catalog, setCatalog] = useState<MaterialItem[]>(initialMaterials);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [outputLocked, setOutputLocked] = useState(false);
  const [runRecipe, setRunRecipe] = useState<MaterialRecipe | null>(null);
  const [runLines, setRunLines] = useState<DraftLine[]>([]);
  const [runLabour, setRunLabour] = useState('0');
  const [runOutputQty, setRunOutputQty] = useState('1');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [labourCost, setLabourCost] = useState('0');
  const [outputCode, setOutputCode] = useState('');
  const [outputName, setOutputName] = useState('');
  const [outputUnit, setOutputUnit] = useState('PCS');
  const [outputQuantity, setOutputQuantity] = useState('1');
  const [lines, setLines] = useState<DraftLine[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [recipeRes, materialRes] = await Promise.all([
          fetch('/api/material-recipes'),
          fetch('/api/materials'),
        ]);
        if (cancelled) return;
        if (recipeRes.ok) {
          const data = await recipeRes.json();
          if (data.success && Array.isArray(data.recipes)) setRecipes(data.recipes);
        }
        if (materialRes.ok) {
          const data = await materialRes.json();
          const next = Array.isArray(data) ? data : data.materials;
          if (Array.isArray(next)) setCatalog(next);
        }
      } catch (error) {
        console.error('Failed to refresh recipes', error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const catalogById = useMemo(() => new Map(catalog.map((material) => [material.id, material])), [catalog]);

  const draftPreview = useMemo(() => {
    const items = lines
      .map((line) => {
        const material = catalogById.get(line.materialId);
        if (!material) return null;
        const quantity = parseFloat(line.quantity);
        if (!Number.isFinite(quantity) || quantity <= 0) return null;
        return {
          materialId: material.id,
          code: material.code,
          name: material.name,
          unit: material.unit,
          quantity,
          unitCost: material.unitCost,
          stockQuantity: material.stockQuantity,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return previewRecipeCost(items, parseFloat(labourCost) || 0, parseFloat(outputQuantity) || 0, 1);
  }, [lines, labourCost, outputQuantity, catalogById]);

  const runPreview = useMemo(() => {
    if (!runRecipe) return null;
    const items = runLines
      .map((line) => {
        const material = catalogById.get(line.materialId);
        if (!material) return null;
        const quantity = parseFloat(line.quantity);
        if (!Number.isFinite(quantity) || quantity <= 0) return null;
        return {
          materialId: material.id,
          code: material.code,
          name: material.name,
          unit: material.unit,
          quantity,
          unitCost: material.unitCost,
          stockQuantity: material.stockQuantity,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
    return previewRecipeCost(items, parseFloat(runLabour) || 0, parseFloat(runOutputQty) || 0, 1);
  }, [runRecipe, runLines, runLabour, runOutputQty, catalogById]);

  const editingRecipe = recipes.find((recipe) => recipe.id === editingId) || null;

  const resetEditor = () => {
    setEditorOpen(false);
    setEditingId(null);
    setOutputLocked(false);
    setCode('');
    setName('');
    setNotes('');
    setLabourCost('0');
    setOutputCode('');
    setOutputName('');
    setOutputUnit('PCS');
    setOutputQuantity('1');
    setLines([]);
  };

  const openCreate = () => {
    if (catalog.length === 0) {
      toast.error('Add raw materials before creating a recipe.');
      return;
    }
    setEditingId(null);
    setOutputLocked(false);
    setCode('');
    setName('');
    setNotes('');
    setLabourCost('0');
    setOutputCode('');
    setOutputName('');
    setOutputUnit('PCS');
    setOutputQuantity('1');
    setLines([{ key: lineKey(), materialId: catalog[0].id, quantity: '1' }]);
    setEditorOpen(true);
  };

  const openEdit = (recipe: MaterialRecipe) => {
    setEditingId(recipe.id);
    setOutputLocked(Boolean(recipe.outputMaterialId));
    setCode(recipe.code);
    setName(recipe.name);
    setNotes(recipe.notes || '');
    setLabourCost(String(recipe.labourCost));
    setOutputCode(recipe.outputCode);
    setOutputName(recipe.outputName);
    setOutputUnit(recipe.outputUnit);
    setOutputQuantity(String(recipe.outputQuantity));
    setLines(
      recipe.items.map((item) => ({
        key: item.id || lineKey(),
        materialId: item.materialId,
        quantity: String(item.quantity),
      }))
    );
    setEditorOpen(true);
  };

  const unusedMaterialId = (currentId?: string) => {
    const used = new Set(lines.map((line) => line.materialId).filter((id) => id && id !== currentId));
    const output = catalog.find((material) => material.code === outputCode.trim().toUpperCase());
    return catalog.find((material) => !used.has(material.id) && material.id !== output?.id)?.id || '';
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    let payload;
    try {
      payload = parseRecipeWriteInput({
        code,
        name,
        notes,
        labourCost,
        outputCode,
        outputName,
        outputUnit,
        outputQuantity,
        items: lines.map((line) => ({ materialId: line.materialId, quantity: line.quantity })),
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Check the recipe and try again');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(editingId ? `/api/material-recipes/${editingId}` : '/api/material-recipes', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error || 'Failed to save recipe');
        return;
      }
      setRecipes((prev) => {
        const next = prev.some((recipe) => recipe.id === data.recipe.id)
          ? prev.map((recipe) => (recipe.id === data.recipe.id ? data.recipe : recipe))
          : [...prev, data.recipe];
        return next.sort((a, b) => a.code.localeCompare(b.code));
      });
      resetEditor();
      onInventoryChanged();
      onNotify(editingId ? `Updated recipe ${data.recipe.code}` : `Saved recipe ${data.recipe.code}`);
    } catch (error) {
      toast.error('Error saving recipe: ' + (error instanceof Error ? error.message : String(error)));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (recipe: MaterialRecipe) => {
    const confirmed = await confirmAction({ title: `Delete recipe "${recipe.code}"? Stock already produced stays in inventory. This cannot be undone.`, tone: 'danger', confirmLabel: 'Delete' });
    if (!confirmed) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/material-recipes/${recipe.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error || 'Failed to delete recipe');
        return;
      }
      setRecipes((prev) => prev.filter((item) => item.id !== recipe.id));
      if (editingId === recipe.id) resetEditor();
      onNotify(`Deleted recipe ${recipe.code}`);
    } catch (error) {
      toast.error('Error deleting recipe: ' + (error instanceof Error ? error.message : String(error)));
    } finally {
      setIsSubmitting(false);
    }
  };

  const openRun = (recipe: MaterialRecipe) => {
    setRunRecipe(recipe);
    setRunLines(
      recipe.items.map((item) => ({
        key: item.id || lineKey(),
        materialId: item.materialId,
        quantity: String(Math.max(1, Math.round(item.quantity))),
      }))
    );
    setRunLabour(String(recipe.labourCost ?? 0));
    setRunOutputQty(String(Math.max(1, Math.round(recipe.outputQuantity))));
  };

  const closeRun = () => {
    setRunRecipe(null);
    setRunLines([]);
  };

  const handleProduce = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!runRecipe || !runPreview) return;
    const short = runPreview.lines.find((line) => (line.stockQuantity ?? 0) + 1e-9 < line.quantity);
    if (short) {
      toast.error(`Not enough ${short.code} in stock for this run.`);
      return;
    }
    if (runPreview.lines.length === 0 || runPreview.outputQuantity <= 0) {
      toast.error('Enter the output quantity and at least one raw material for this run.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/material-recipes/${runRecipe.id}/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          labourCost: parseFloat(runLabour) || 0,
          outputQuantity: parseFloat(runOutputQty) || 0,
          items: runLines.map((line) => ({
            materialId: line.materialId,
            quantity: line.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error || 'Failed to produce from recipe');
        return;
      }
      if (Array.isArray(data.materials)) {
        setCatalog((prev) => {
          const map = new Map(prev.map((material) => [material.id, material]));
          for (const material of data.materials as MaterialItem[]) map.set(material.id, material);
          return [...map.values()].sort((a, b) => a.code.localeCompare(b.code));
        });
      }
      if (data.recipe) {
        setRecipes((prev) => prev.map((recipe) => (recipe.id === data.recipe.id ? data.recipe : recipe)));
      }
      const output = data.outputMaterial as MaterialItem;
      const labourPaid = Number(data.preview.labourCost) || 0;
      if (labourPaid > 0) {
        void refreshCashDrawerCache().catch(console.error);
      }
      closeRun();
      onInventoryChanged();
      onNotify(
        `Produced ${formatQty(data.preview.outputQuantity)} ${output.unit} of ${output.code}. This run cost ${formatCurrency(data.preview.unitCost)} per ${output.unit}. Stock is now ${formatQty(output.stockQuantity)} at ${formatCurrency(output.unitCost)}.${
          labourPaid > 0 ? ` Labour ${formatCurrency(labourPaid)} was deducted from Main Cash.` : ''
        }`
      );
    } catch (error) {
      toast.error('Error producing recipe: ' + (error instanceof Error ? error.message : String(error)));
    } finally {
      setIsSubmitting(false);
    }
  };

  const runIsShort = Boolean(
    runPreview?.lines.some((line) => (line.stockQuantity ?? 0) + 1e-9 < line.quantity)
  );

  return (
    <>
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <Factory className="w-4 h-4 text-accent" />
              Recipes
            </h2>
            <p className="text-2xs text-text-tertiary mt-0.5">
              Save raw materials and labour, then produce a finished material. The first run creates it; later runs add stock and average the unit cost.
            </p>
          </div>
          <Button type="button" size="sm" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" /> New recipe
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table w-full text-left text-xs">
            <thead className="bg-surface-hover border-b border-border text-text-tertiary font-medium uppercase tracking-wider text-3xs">
              <tr>
                <th className="p-3">Recipe</th>
                <th className="p-3">Finished material</th>
                <th className="p-3 text-right">Labour / batch</th>
                <th className="p-3 text-right">Batch cost</th>
                <th className="p-3 text-right">Unit cost</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {recipes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-text-tertiary">
                    No recipes yet. Create one to turn raw materials into a finished material.
                  </td>
                </tr>
              ) : (
                recipes.map((recipe) => {
                  const estimate = previewRecipeCost(
                    recipe.items.map((item) => {
                      const material = catalogById.get(item.materialId) || item.material;
                      return {
                        materialId: item.materialId,
                        code: material?.code || '',
                        name: material?.name || '',
                        unit: material?.unit || '',
                        quantity: item.quantity,
                        unitCost: material?.unitCost || 0,
                        stockQuantity: material?.stockQuantity || 0,
                      };
                    }),
                    recipe.labourCost,
                    recipe.outputQuantity,
                    1
                  );
                  const outputLabel = recipe.outputMaterial
                    ? `${recipe.outputMaterial.code} · ${recipe.outputMaterial.name}`
                    : `${recipe.outputCode} · ${recipe.outputName}`;
                  return (
                    <tr
                      key={recipe.id}
                      className="hover:bg-surface-hover/50 transition-colors cursor-pointer"
                      onClick={() => openEdit(recipe)}
                      title="Click to edit recipe"
                    >
                      <td data-label="Recipe" className="p-3">
                        <div className="font-mono font-semibold text-text-primary">{recipe.code}</div>
                        <div className="text-text-secondary">{recipe.name}</div>
                        <div className="text-3xs text-text-tertiary">
                          {recipe.items.length} material{recipe.items.length === 1 ? '' : 's'} · yield{' '}
                          {formatQty(recipe.outputQuantity)} {recipe.outputUnit}
                        </div>
                      </td>
                      <td data-label="Finished material" className="p-3 text-text-secondary">{outputLabel}</td>
                      <td data-label="Labour / batch" className="p-3 text-right tabular-nums text-text-secondary">
                        {formatCurrency(recipe.labourCost)}
                      </td>
                      <td data-label="Batch cost" className="p-3 text-right tabular-nums font-medium text-text-primary">
                        {formatCurrency(estimate.totalCost)}
                      </td>
                      <td data-label="Unit cost" className="p-3 text-right tabular-nums font-semibold text-text-primary">
                        {formatCurrency(estimate.unitCost)}
                      </td>
                      <td data-label="" data-cell="actions" className="p-3 text-right">
                        <div className="flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            title="Produce"
                            disabled={isSubmitting}
                            onClick={(event) => {
                              event.stopPropagation();
                              openRun(recipe);
                            }}
                            className="inline-flex size-9 items-center justify-center rounded-md hover:bg-surface-hover text-text-secondary"
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Edit recipe"
                            disabled={isSubmitting}
                            onClick={(event) => {
                              event.stopPropagation();
                              openEdit(recipe);
                            }}
                            className="inline-flex size-9 items-center justify-center rounded-md hover:bg-surface-hover text-text-secondary"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete recipe"
                            disabled={isSubmitting}
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleDelete(recipe);
                            }}
                            className="inline-flex size-9 items-center justify-center rounded-md hover:bg-danger-soft text-text-secondary hover:text-danger"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {editorOpen && (
        <ModalFrame title="Recipe" onClose={resetEditor} className="md:max-w-2xl">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <h2 className="text-sm font-semibold text-text-primary">
                {editingId ? `Edit recipe: ${code}` : 'New recipe'}
              </h2>
              <button type="button" onClick={resetEditor} className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-4 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Recipe code *</label>
                  <Input aria-label="Recipe code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} required />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Recipe name *</label>
                  <Input aria-label="Recipe name" value={name} onChange={(event) => setName(event.target.value)} required />
                </div>
              </div>

              <div className="space-y-3 border border-border p-3.5 rounded-md bg-canvas">
                <h3 className="text-xs font-semibold text-text-primary">Finished material</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Material code *</label>
                    <Input aria-label="Material code"
                      value={outputCode}
                      onChange={(event) => setOutputCode(event.target.value.toUpperCase())}
                      disabled={outputLocked}
                      required
                    />
                  </div>
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Material name *</label>
                    <Input aria-label="Material name" value={outputName} onChange={(event) => setOutputName(event.target.value)} required />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Unit *</label>
                    <Select aria-label="Unit"
                      value={outputUnit}
                      onChange={(event) => setOutputUnit(event.target.value)}
                      disabled={outputLocked}
                    >
                      {UNITS.map((unit) => (
                        <option key={unit} value={unit}>
                          {unit}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Qty per batch *</label>
                    <Input aria-label="Qty per batch"
                      type="number"
                      min={1}
                      step={1}
                      value={outputQuantity}
                      onChange={(event) => setOutputQuantity(wholeQtyValue(event.target.value))}
                      required
                    />
                  </div>
                </div>
                {outputLocked && (
                  <p className="text-3xs text-text-tertiary">
                    This recipe already produces {outputCode}. Later runs add stock and average the unit cost. Code and unit stay on that material.
                  </p>
                )}
              </div>

              <div className="space-y-2 border border-border p-3.5 rounded-md bg-canvas">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-text-primary">Raw materials per batch</h3>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const materialId = unusedMaterialId();
                      if (!materialId) {
                        toast.error('Every raw material is already on this recipe.');
                        return;
                      }
                      setLines((prev) => [...prev, { key: lineKey(), materialId, quantity: '1' }]);
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add material
                  </Button>
                </div>
                {lines.length === 0 && (
                  <p className="text-2xs text-text-tertiary">Add at least one raw material.</p>
                )}
                {lines.map((line, index) => {
                  const material = catalogById.get(line.materialId);
                  const used = new Set(
                    lines.filter((_, lineIndex) => lineIndex !== index).map((item) => item.materialId)
                  );
                  const outputMatch = catalog.find((item) => item.code === outputCode.trim().toUpperCase());
                  return (
                    <div key={line.key} className="flex items-center gap-2">
                      <Select aria-label="Raw material"
                        value={line.materialId}
                        onChange={(event) => {
                          const next = [...lines];
                          next[index] = { ...line, materialId: event.target.value };
                          setLines(next);
                        }}
                        className="flex-1"
                      >
                        {catalog
                          .filter(
                            (item) =>
                              item.id === line.materialId ||
                              (!used.has(item.id) && item.id !== outputMatch?.id)
                          )
                          .map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.code} — {item.name}
                            </option>
                          ))}
                      </Select>
                      <Input aria-label="Quantity"
                        type="number"
                        min={1}
                        step={1}
                        value={line.quantity}
                        onChange={(event) => {
                          const next = [...lines];
                          next[index] = { ...line, quantity: wholeQtyValue(event.target.value) };
                          setLines(next);
                        }}
                        className="w-24 text-right"
                      />
                      <span className="text-2xs text-text-tertiary w-12 shrink-0">{material?.unit || ''}</span>
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((item) => item.key !== line.key))}
                        className="text-text-tertiary hover:text-danger"
                        title="Remove material"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Labour cost per batch (Rs.)</label>
                  <Input aria-label="Labour cost per batch (Rs.)"
                    type="number"
                    min={0}
                    step="0.01"
                    value={labourCost}
                    onChange={(event) => setLabourCost(event.target.value)}
                  />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Notes</label>
                  <Input aria-label="Notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-text-primary mb-2">Cost breakdown · 1 batch</h3>
                <CostBreakdown preview={draftPreview} outputUnit={outputUnit} />
              </div>

              {editingRecipe?.runs && editingRecipe.runs.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-text-primary">Recent runs</h3>
                  <div className="border border-border rounded-sm overflow-hidden">
                    <table className="data-table w-full text-left text-xs">
                      <thead className="bg-surface-hover text-text-tertiary text-3xs uppercase">
                        <tr>
                          <th className="px-3 py-2 font-medium">When</th>
                          <th className="px-3 py-2 font-medium text-right">Batches</th>
                          <th className="px-3 py-2 font-medium text-right">Materials</th>
                          <th className="px-3 py-2 font-medium text-right">Labour</th>
                          <th className="px-3 py-2 font-medium text-right">Total</th>
                          <th className="px-3 py-2 font-medium text-right">Unit cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {editingRecipe.runs.map((run) => (
                          <tr key={run.id}>
                            <td data-label="When" className="px-3 py-2 text-text-secondary">{formatDateTime(run.createdAt)}</td>
                            <td data-label="Batches" className="px-3 py-2 text-right tabular-nums">{formatQty(run.batches)}</td>
                            <td data-label="Materials" className="px-3 py-2 text-right tabular-nums">{formatCurrency(run.materialCost)}</td>
                            <td data-label="Labour" className="px-3 py-2 text-right tabular-nums">{formatCurrency(run.labourCost)}</td>
                            <td data-label="Total" className="px-3 py-2 text-right tabular-nums font-medium">{formatCurrency(run.totalCost)}</td>
                            <td data-label="Unit cost" className="px-3 py-2 text-right tabular-nums font-semibold">
                              {formatCurrency(run.unitCost)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-border flex justify-between gap-2">
                {editingId ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-danger hover:text-danger"
                    disabled={isSubmitting}
                    onClick={() => {
                      const recipe = recipes.find((item) => item.id === editingId);
                      if (recipe) void handleDelete(recipe);
                    }}
                  >
                    Delete
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" onClick={resetEditor}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Saving…' : editingId ? 'Save changes' : 'Save recipe'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {runRecipe && runPreview && (
        <ModalFrame title="Produce from recipe" onClose={closeRun} className="md:max-w-2xl">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <h2 className="text-sm font-semibold text-text-primary">Produce: {runRecipe.code}</h2>
              <button
                type="button"
                onClick={closeRun}
                className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleProduce} className="p-4 space-y-4 overflow-y-auto">
              <p className="text-2xs text-text-secondary">
                {runRecipe.outputMaterialId
                  ? `Adds stock to ${runRecipe.outputCode} and recalculates its unit cost from this run plus what is already on hand. `
                  : `Creates ${runRecipe.outputCode} (${runRecipe.outputName}) in raw material inventory. `}
                Change materials, quantities, or labour for this run. The saved recipe stays the same.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">
                    Output this run ({runRecipe.outputUnit})
                  </label>
                  <Input aria-label="Output this run"
                    type="number"
                    min={1}
                    step={1}
                    value={runOutputQty}
                    onChange={(event) => setRunOutputQty(wholeQtyValue(event.target.value))}
                    required
                  />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Labour this run (Rs.)</label>
                  <Input aria-label="Labour this run (Rs.)"
                    type="number"
                    min={0}
                    step="0.01"
                    value={runLabour}
                    onChange={(event) => setRunLabour(event.target.value)}
                  />
                  <p className="text-2xs text-text-tertiary mt-1">Deducted from Main Cash when this run is produced.</p>
                </div>
              </div>
              <div className="space-y-2 border border-border p-3.5 rounded-md bg-canvas">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-text-primary">Raw materials this run</h3>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const used = new Set(runLines.map((line) => line.materialId));
                      const output = catalog.find((item) => item.code === runRecipe.outputCode);
                      const materialId = catalog.find(
                        (item) => !used.has(item.id) && item.id !== output?.id
                      )?.id;
                      if (!materialId) {
                        toast.error('Every raw material is already on this run.');
                        return;
                      }
                      setRunLines((prev) => [...prev, { key: lineKey(), materialId, quantity: '1' }]);
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add material
                  </Button>
                </div>
                {runLines.map((line, index) => {
                  const material = catalogById.get(line.materialId);
                  const used = new Set(
                    runLines.filter((_, lineIndex) => lineIndex !== index).map((item) => item.materialId)
                  );
                  const output = catalog.find((item) => item.code === runRecipe.outputCode);
                  const needed = parseFloat(line.quantity) || 0;
                  const short = (material?.stockQuantity ?? 0) + 1e-9 < needed;
                  return (
                    <div key={line.key} className="flex items-center gap-2">
                      <Select aria-label="Raw material"
                        value={line.materialId}
                        onChange={(event) => {
                          const next = [...runLines];
                          next[index] = { ...line, materialId: event.target.value };
                          setRunLines(next);
                        }}
                        className="flex-1"
                      >
                        {catalog
                          .filter(
                            (item) =>
                              item.id === line.materialId ||
                              (!used.has(item.id) && item.id !== output?.id)
                          )
                          .map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.code} — {item.name}
                            </option>
                          ))}
                      </Select>
                      <Input aria-label="Quantity"
                        type="number"
                        min={1}
                        step={1}
                        value={line.quantity}
                        onChange={(event) => {
                          const next = [...runLines];
                          next[index] = { ...line, quantity: wholeQtyValue(event.target.value) };
                          setRunLines(next);
                        }}
                        className="w-24 text-right"
                      />
                      <span className={`text-2xs w-24 shrink-0 ${short ? 'text-danger' : 'text-text-tertiary'}`}>
                        {material ? `${formatQty(material.stockQuantity)} in stock` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRunLines((prev) => prev.filter((item) => item.key !== line.key))}
                        className="text-text-tertiary hover:text-danger"
                        title="Remove material"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <CostBreakdown preview={runPreview} outputUnit={runRecipe.outputUnit} />
              <div className="pt-2 border-t border-border flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={closeRun}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting || runIsShort || runPreview.outputQuantity <= 0}>
                  {isSubmitting ? 'Producing…' : 'Confirm production'}
                </Button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}
    </>
  );
}
