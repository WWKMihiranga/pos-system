'use client';

import React, { useState } from 'react';
import {
  Boxes,
  Search,
  AlertTriangle,
  DollarSign,
  Layers,
  Edit,
  Trash2,
  X,
  CheckCircle,
  PackageCheck,
  TrendingUp,
  Tag,
  FolderPlus,
} from 'lucide-react';
import { MaterialItem, MaterialType } from '@/types';
import { formatCurrency } from '@/lib/pricing-engine';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { ServerSearchBar } from '@/components/ui/ServerSearchBar';
import { usePagination } from '@/hooks/use-pagination';
import { cn } from '@/lib/utils';
import { InventoryFlowLegend } from '@/components/inventory/InventoryFlowLegend';
import { MaterialRecipesSection } from '@/components/inventory/MaterialRecipesSection';
import { INVENTORY_LAYERS } from '@/lib/inventory-labels';
import type { MaterialRecipe } from '@/types';

import { toast } from '@/lib/toast';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ModalFrame } from '@/components/ui/ModalFrame';
interface MaterialClientPageProps {
  initialMaterials: MaterialItem[];
  initialMaterialTypes: MaterialType[];
  initialRecipes?: MaterialRecipe[];
}

export function MaterialClientPage({
  initialMaterials,
  initialMaterialTypes = [],
  initialRecipes = [],
}: MaterialClientPageProps) {
  const confirmAction = useConfirm();
  const [materials, setMaterials] = useState<MaterialItem[]>(initialMaterials);
  const [materialTypes, setMaterialTypes] = useState<MaterialType[]>(initialMaterialTypes);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [materialKind, setMaterialKind] = useState<'ALL' | 'RAW' | 'FINISHED'>('ALL');

  const [showTypesModal, setShowTypesModal] = useState(false);
  const [activeEditMaterial, setActiveEditMaterial] = useState<MaterialItem | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form states for Add / Edit Material
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formUnit, setFormUnit] = useState('KG');
  const [formStockQuantity, setFormStockQuantity] = useState('0');
  const [formReorderPoint, setFormReorderPoint] = useState('10');
  const [formUnitCost, setFormUnitCost] = useState('0');
  const [formSupplierName, setFormSupplierName] = useState('');
  const [formNotes, setFormNotes] = useState('');

  // Form states for Add Material Type
  const [typeCode, setTypeCode] = useState('');
  const [typeName, setTypeName] = useState('');
  const [typeDescription, setTypeDescription] = useState('');
  const [typeDefaultUnit, setTypeDefaultUnit] = useState('PCS');
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);

  const resetTypeForm = () => {
    setEditingTypeId(null);
    setTypeCode('');
    setTypeName('');
    setTypeDescription('');
    setTypeDefaultUnit('PCS');
  };

  const showNotification = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const [isSearching, setIsSearching] = useState(false);
  const [recipeRefreshKey, setRecipeRefreshKey] = useState(0);

  const fetchMaterials = React.useCallback(async (query: string, category: string, kind: 'ALL' | 'RAW' | 'FINISHED') => {
    setIsSearching(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('search', query.trim());
      if (category && category !== 'ALL') params.set('category', category);
      if (kind && kind !== 'ALL') params.set('kind', kind);
      const res = await fetch(`/api/materials?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setMaterials(Array.isArray(data) ? data : data.materials || []);
      }
    } catch (err) {
      console.error('Failed to search materials:', err);
    } finally {
      setIsSearching(false);
    }
  }, []);

  const handleSearch = (query: string) => {
    setSearchQuery(query);
    fetchMaterials(query, selectedCategory, materialKind);
  };

  const handleKindSelect = (kind: 'ALL' | 'RAW' | 'FINISHED') => {
    const category = kind === 'FINISHED' ? 'ALL' : selectedCategory;
    setMaterialKind(kind);
    setSelectedCategory(category);
    fetchMaterials(searchQuery, category, kind);
  };

  const handleCategorySelect = (category: string) => {
    const kind = category === 'ALL' ? materialKind : 'RAW';
    setMaterialKind(kind);
    setSelectedCategory(category);
    fetchMaterials(searchQuery, category, kind);
  };

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedMaterials,
  } = usePagination(materials, { initialPageSize: 15 });

  const totalValuation = materials.reduce((acc, m) => acc + m.stockQuantity * m.unitCost, 0);
  const lowStockCount = materials.filter((m) => m.stockQuantity <= m.reorderPoint).length;
  const totalUnits = materials.reduce((acc, m) => acc + m.stockQuantity, 0);

  const handleCategoryChange = (catCode: string) => {
    setFormCategory(catCode);
    const foundType = materialTypes.find((t) => t.code === catCode);
    if (foundType) {
      setFormUnit(foundType.defaultUnit);
    }
  };

  const handleOpenEditModal = (material: MaterialItem) => {
    setActiveEditMaterial(material);
    setFormCode(material.code);
    setFormName(material.name);
    setFormCategory(material.category);
    setFormUnit(material.unit);
    setFormStockQuantity(material.stockQuantity.toString());
    setFormReorderPoint(material.reorderPoint.toString());
    setFormUnitCost(material.unitCost.toString());
    setFormSupplierName(material.supplierName || '');
    setFormNotes(material.notes || '');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEditMaterial) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/materials/${activeEditMaterial.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formName,
          category: formCategory,
          unit: formUnit,
          stockQuantity: formStockQuantity,
          reorderPoint: formReorderPoint,
          unitCost: formUnitCost,
          supplierName: formSupplierName,
          notes: formNotes,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setMaterials((prev) => prev.map((m) => (m.id === data.material.id ? data.material : m)));
        setActiveEditMaterial(null);
        setRecipeRefreshKey((key) => key + 1);
        showNotification(`Updated raw material ${data.material.code}`);
      } else {
        toast.error(data.error || 'Failed to update material');
      }
    } catch (err: any) {
      toast.error('Error updating material: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMaterial = async (material: MaterialItem) => {
    const confirmed = await confirmAction({ title: `Delete raw material "${material.code}" (${material.name})? This cannot be undone.`, tone: 'danger', confirmLabel: 'Delete' });
    if (!confirmed) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/materials/${material.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setMaterials((prev) => prev.filter((m) => m.id !== material.id));
        if (activeEditMaterial?.id === material.id) {
          setActiveEditMaterial(null);
        }
        setRecipeRefreshKey((key) => key + 1);
        showNotification(`Deleted material ${material.code}`);
      } else {
        toast.error(data.error || 'Failed to delete material');
      }
    } catch (err: any) {
      toast.error('Error deleting material: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMaterialType = async (type: MaterialType) => {
    const inUse = materials.some((m) => m.category === type.code);
    if (inUse) {
      toast.error(
        `Cannot delete "${type.name}" — materials are still assigned to type ${type.code}. Reassign or delete those materials first.`
      );
      return;
    }

    const confirmed = await confirmAction({ title: `Delete material type "${type.name}" (${type.code})? This cannot be undone.`, tone: 'danger', confirmLabel: 'Delete' });
    if (!confirmed) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/material-types/${type.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setMaterialTypes((prev) => prev.filter((t) => t.id !== type.id));
        if (selectedCategory === type.code) {
          setSelectedCategory('ALL');
        }
        if (formCategory === type.code) {
          setFormCategory('');
        }
        showNotification(`Deleted material type ${type.code}`);
      } else {
        toast.error(data.error || 'Failed to delete material type');
      }
    } catch (err: any) {
      toast.error('Error deleting material type: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEditType = (type: MaterialType) => {
    setEditingTypeId(type.id);
    setTypeCode(type.code);
    setTypeName(type.name);
    setTypeDescription(type.description || '');
    setTypeDefaultUnit(type.defaultUnit);
  };

  const handleMaterialTypeFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!typeCode || !typeName) return;

    setIsSubmitting(true);
    try {
      const payload = {
        code: typeCode,
        name: typeName,
        description: typeDescription,
        defaultUnit: typeDefaultUnit,
      };

      const res = await fetch(
        editingTypeId ? `/api/material-types/${editingTypeId}` : '/api/material-types',
        {
          method: editingTypeId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();
      if (data.success) {
        const updated = data.materialType as MaterialType;
        const wasEditing = Boolean(editingTypeId);
        const oldCode = editingTypeId
          ? materialTypes.find((t) => t.id === editingTypeId)?.code
          : undefined;

        setMaterialTypes((prev) => {
          const exists = prev.some((t) => t.id === updated.id);
          if (exists) {
            return prev.map((t) => (t.id === updated.id ? updated : t)).sort((a, b) => a.code.localeCompare(b.code));
          }
          return [...prev, updated].sort((a, b) => a.code.localeCompare(b.code));
        });

        if (oldCode && oldCode !== updated.code) {
          if (selectedCategory === oldCode) {
            setSelectedCategory(updated.code);
          }
          setMaterials((prev) =>
            prev.map((m) => (m.category === oldCode ? { ...m, category: updated.code } : m))
          );
          if (activeEditMaterial && formCategory === oldCode) {
            setFormCategory(updated.code);
          }
        }

        if (activeEditMaterial && formCategory === updated.code) {
          setFormUnit(updated.defaultUnit);
        }

        resetTypeForm();
        showNotification(
          wasEditing
            ? `Updated material type ${updated.name} (${updated.code})`
            : `Added material type ${updated.name} (${updated.code})`
        );
      } else {
        toast.error(data.error || 'Failed to save material type');
      }
    } catch (err: any) {
      toast.error('Error saving material type: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={INVENTORY_LAYERS.MATERIAL.label}
        subtitle="Step 1 — raw inputs consumed on production lines. Separate from finished product stock."
        actions={
          <Button variant="secondary" size="sm" onClick={() => setShowTypesModal(true)}>
            <Tag className="w-4 h-4" /> Manage types
          </Button>
        }
      />

      <InventoryFlowLegend compact />

      {toastMessage && (
        <div className="bg-surface border border-border border-l-[3px] border-l-ok text-text-primary text-xs font-semibold px-4 py-3 rounded-md flex items-center gap-2 [&>svg]:text-ok animate-fadeIn">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard
          label="Material Valuation"
          value={formatCurrency(totalValuation)}
          subValue={`${materials.length} material SKUs tracked`}
          icon={DollarSign}
          tone="accent"
        />
        <StatCard
          label="Material Types"
          value={`${materialTypes.length} Types`}
          subValue="Available classification categories"
          icon={Tag}
          tone="accent"
        />
        <StatCard
          label="Total Material Units"
          value={`${totalUnits.toLocaleString()} units`}
          subValue="Available in central raw inventory"
          icon={Boxes}
          tone="success"
        />
        <StatCard
          label="Low Stock Alerts"
          value={`${lowStockCount} items`}
          subValue="At or below reorder threshold"
          icon={AlertTriangle}
          tone={lowStockCount > 0 ? 'danger' : 'neutral'}
        />
      </div>

      <MaterialRecipesSection
        initialRecipes={initialRecipes}
        initialMaterials={initialMaterials}
        refreshKey={recipeRefreshKey}
        onInventoryChanged={() => {
          setRecipeRefreshKey((key) => key + 1);
          void fetchMaterials(searchQuery, selectedCategory, materialKind);
        }}
        onNotify={showNotification}
      />

      {/* Search & Category Chips Filter */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              ['ALL', 'All materials'],
              ['RAW', 'Raw materials'],
              ['FINISHED', 'Finished materials'],
            ] as const
          ).map(([kind, label]) => (
            <button
              key={kind}
              type="button"
              onClick={() => handleKindSelect(kind)}
              className={cn(
                'px-3 py-1.5 rounded-sm text-xs font-medium whitespace-nowrap transition-colors border',
                materialKind === kind
                  ? 'bg-accent text-white border-accent'
                  : 'bg-surface text-text-secondary border-border hover:text-text-primary'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="flex-1 min-w-0">
            <ServerSearchBar
              value={searchQuery}
              onSearch={handleSearch}
              isLoading={isSearching}
              placeholder="Search material name, code, or supplier..."
            />
          </div>

          {materialKind !== 'FINISHED' && (
            <Select
              value={selectedCategory}
              onChange={(e) => handleCategorySelect(e.target.value)}
              aria-label="Material type"
              density="compact"
              searchPlaceholder="Find type…"
              className="w-full shrink-0 sm:w-56"
            >
              <option value="ALL">All types</option>
              {materialTypes.map((type) => (
                <option key={type.id} value={type.code}>
                  {type.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      </Card>

      {/* Material Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table w-full text-left text-xs">
            <thead className="bg-surface-hover border-b border-border text-text-tertiary font-medium uppercase tracking-wider text-3xs">
              <tr>
                <th className="p-3">Material Code</th>
                <th className="p-3">Material Description</th>
                <th className="p-3">Material Type</th>
                <th className="p-3">Stock Level</th>
                <th className="p-3 text-right">Unit Cost</th>
                <th className="p-3 text-right">Total Valuation</th>
                <th className="p-3">Supplier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {materials.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-text-tertiary">
                    {searchQuery.trim() || selectedCategory !== 'ALL' || materialKind !== 'ALL'
                      ? 'No materials match your search filters.'
                      : 'No materials yet.'}
                  </td>
                </tr>
              ) : (
                paginatedMaterials.map((material) => {
                  const lineValuation = material.stockQuantity * material.unitCost;
                  const isLow = material.stockQuantity <= material.reorderPoint;
                  const typeObj = materialTypes.find((t) => t.code === material.category);

                  return (
                    <tr
                      key={material.id}
                      className="hover:bg-surface-hover/50 transition-colors"
                      // Edit Material dialog is disabled for now.
                      // onClick={() => handleOpenEditModal(material)}
                      // title="Click to edit material"
                    >
                      <td data-label="Material Code" className="p-3 font-mono font-semibold text-text-primary">
                        {material.code}
                      </td>
                      <td data-label="Material Description" className="p-3">
                        <div className="font-medium text-text-primary">{material.name}</div>
                        {material.notes && (
                          <p className="text-2xs text-text-tertiary line-clamp-1">{material.notes}</p>
                        )}
                      </td>
                      <td data-label="Material Type" className="p-3">
                        <Badge variant="neutral" className="font-mono text-3xs">
                          {typeObj ? typeObj.name : material.category === 'FINISHED' ? 'Finished' : material.category}
                        </Badge>
                      </td>
                      <td data-label="Stock Level" className="p-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              'font-semibold tabular-nums',
                              isLow ? 'text-danger' : 'text-text-primary'
                            )}
                          >
                            {material.stockQuantity} {material.unit}
                          </span>
                          {isLow && (
                            <Badge variant="danger" className="text-3xs px-1 py-0.2">
                              Low (Min {material.reorderPoint})
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td data-label="Unit Cost" className="p-3 text-right font-medium text-text-secondary tabular-nums">
                        {formatCurrency(material.unitCost)} / {material.unit}
                      </td>
                      <td data-label="Total Valuation" className="p-3 text-right font-semibold text-text-primary tabular-nums">
                        {formatCurrency(lineValuation)}
                      </td>
                      <td data-label="Supplier" className="p-3 text-text-secondary">
                        {material.supplierName?.trim() || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemLabel="materials"
        />
      </Card>

      {/* MATERIAL TYPES MODAL */}
      {showTypesModal && (
        <ModalFrame title="Material types" onClose={() => { resetTypeForm(); setShowTypesModal(false); }} className="md:max-w-lg">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-accent" />
                <h2 className="text-sm font-semibold text-text-primary">Material types</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetTypeForm();
                  setShowTypesModal(false);
                }}
                className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 p-4 space-y-4">
              {materialTypes.length === 0 ? (
                <p className="text-xs text-text-tertiary text-center py-4">
                  No types defined yet. Add one below.
                </p>
              ) : (
                <div className="border border-border rounded-sm overflow-hidden">
                  <table className="data-table w-full text-left text-xs">
                    <thead className="bg-surface-hover text-text-tertiary text-3xs uppercase">
                      <tr>
                        <th className="px-3 py-2 font-medium">Name</th>
                        <th className="px-3 py-2 font-medium">Code</th>
                        <th className="px-3 py-2 font-medium">Unit</th>
                        <th className="px-3 py-2 font-medium text-right">Materials</th>
                        <th className="px-3 py-2 w-20 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {materialTypes.map((type) => {
                        const usageCount = materials.filter((m) => m.category === type.code).length;
                        return (
                          <tr key={type.id} className="hover:bg-surface-hover/50">
                            <td data-label="Name" className="px-3 py-2.5 font-medium text-text-primary">{type.name}</td>
                            <td data-label="Code" className="px-3 py-2.5 font-mono text-text-secondary">{type.code}</td>
                            <td data-label="Unit" className="px-3 py-2.5 text-text-secondary">{type.defaultUnit}</td>
                            <td data-label="Materials" className="px-3 py-2.5 text-right tabular-nums text-text-secondary">
                              {usageCount}
                            </td>
                            <td data-label="" data-cell="actions" className="px-3 py-2.5 text-right">
                              <div className="flex items-center justify-end gap-0.5">
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => handleOpenEditType(type)}
                                  className="inline-flex size-9 items-center justify-center rounded-md hover:bg-surface-hover text-text-secondary"
                                  title="Edit type"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isSubmitting || usageCount > 0}
                                  onClick={() => handleDeleteMaterialType(type)}
                                  className="inline-flex size-9 items-center justify-center rounded-md hover:bg-danger-soft text-text-secondary hover:text-danger disabled:opacity-30 disabled:cursor-not-allowed"
                                  title={
                                    usageCount > 0
                                      ? 'Remove or reassign materials first'
                                      : 'Delete type'
                                  }
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="border-t border-border pt-4">
                <h3 className="text-xs font-semibold text-text-primary mb-3 flex items-center gap-1.5">
                  {editingTypeId ? (
                    <>
                      <Edit className="w-3.5 h-3.5 text-accent" />
                      Edit type
                    </>
                  ) : (
                    <>
                      <FolderPlus className="w-3.5 h-3.5 text-accent" />
                      Add type
                    </>
                  )}
                </h3>
                <form onSubmit={handleMaterialTypeFormSubmit} className="space-y-3">
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Type Code / Keyword *</label>
                    <Input aria-label="Type Code / Keyword"
                      value={typeCode}
                      onChange={(e) => setTypeCode(e.target.value.toUpperCase())}
                      placeholder="e.g. RESIN, LEATHER, FOAM"
                      required
                    />
                    <p className="text-3xs text-text-tertiary mt-1">
                      Short unique code (e.g. RESIN, LINER, PACK)
                    </p>
                  </div>

                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Material Type Name *</label>
                    <Input aria-label="Material Type Name"
                      value={typeName}
                      onChange={(e) => setTypeName(e.target.value)}
                      placeholder="e.g. Synthetic Leather Fabrics"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-2xs text-text-secondary block mb-1">Default Unit of Measure</label>
                      <Select aria-label="Default Unit of Measure"
                        value={typeDefaultUnit}
                        onChange={(e) => setTypeDefaultUnit(e.target.value)}
                      >
                        <option value="PCS">PCS</option>
                        <option value="KG">KG</option>
                        <option value="METERS">METERS</option>
                        <option value="YARD">YARD</option>
                        <option value="SET">SET</option>
                        <option value="LITERS">LITERS</option>
                      </Select>
                    </div>
                  </div>

                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Description / Specification</label>
                    <Input aria-label="Description / Specification"
                      value={typeDescription}
                      onChange={(e) => setTypeDescription(e.target.value)}
                      placeholder="e.g. High grade composite resins for outer shells"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    {editingTypeId && (
                      <Button type="button" variant="ghost" onClick={resetTypeForm} disabled={isSubmitting}>
                        Cancel
                      </Button>
                    )}
                    <Button type="submit" disabled={isSubmitting}>
                      {isSubmitting ? 'Saving…' : editingTypeId ? 'Save changes' : 'Add type'}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </ModalFrame>
      )}

      {/* EDIT MATERIAL MODAL — disabled for now
      {activeEditMaterial && (
        <ModalFrame title="Edit material" onClose={() => setActiveEditMaterial(null)} className="md:max-w-lg">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <h2 className="text-sm font-semibold text-text-primary">
                Edit Material: {activeEditMaterial.code}
              </h2>
              <button
                onClick={() => setActiveEditMaterial(null)}
                className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Material Code</label>
                  <Input aria-label="Material Code" value={formCode} disabled className="opacity-70 cursor-not-allowed" />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Material Type</label>
                  <Select aria-label="Material Type"
                    value={formCategory}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    required
                    disabled={materialTypes.length === 0}
                  >
                    {materialTypes.length === 0 ? (
                      <option value="">Add a material type first</option>
                    ) : (
                      <>
                        {!formCategory && <option value="">Select type…</option>}
                        {materialTypes.map((mt) => (
                          <option key={mt.id || mt.code} value={mt.code}>
                            {mt.name} ({mt.code})
                          </option>
                        ))}
                      </>
                    )}
                  </Select>
                </div>
              </div>

              <div>
                <label className="text-2xs text-text-secondary block mb-1">Material Name</label>
                <Input aria-label="Material Name"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Unit</label>
                  <Select aria-label="Unit" value={formUnit} onChange={(e) => setFormUnit(e.target.value)}>
                    <option value="KG">KG</option>
                    <option value="PCS">PCS</option>
                    <option value="METERS">METERS</option>
                    <option value="YARD">YARD</option>
                    <option value="SET">SET</option>
                    <option value="LITERS">LITERS</option>
                  </Select>
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Stock Quantity</label>
                  <Input aria-label="Stock Quantity"
                    type="number"
                    value={formStockQuantity}
                    onChange={(e) => setFormStockQuantity(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Reorder Point</label>
                  <Input aria-label="Reorder Point"
                    type="number"
                    value={formReorderPoint}
                    onChange={(e) => setFormReorderPoint(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Unit Cost (Rs.)</label>
                  <Input aria-label="Unit Cost (Rs.)"
                    type="number"
                    value={formUnitCost}
                    onChange={(e) => setFormUnitCost(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Supplier Name</label>
                  <Input aria-label="Supplier Name"
                    value={formSupplierName}
                    onChange={(e) => setFormSupplierName(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="text-2xs text-text-secondary block mb-1">Notes</label>
                <Input aria-label="Notes"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                />
              </div>

              <div className="pt-2 border-t border-border flex justify-between gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  className="text-danger hover:text-danger"
                  disabled={isSubmitting}
                  onClick={() => void handleDeleteMaterial(activeEditMaterial)}
                >
                  Delete
                </Button>
                <div className="flex gap-2">
                  <Button variant="ghost" type="button" onClick={() => setActiveEditMaterial(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Updating…' : 'Update Material'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}
      */}
    </div>
  );
}
