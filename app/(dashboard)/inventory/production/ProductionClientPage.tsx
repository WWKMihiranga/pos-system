'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Factory,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  DollarSign,
  Boxes,
  X,
  Trash2,
  Package,
  ArrowRight,
  Pencil,
} from 'lucide-react';
import { ProductionLine, MaterialItem, ProductionStatus } from '@/types';
import { formatCurrency } from '@/lib/pricing-engine';
import { refreshCashDrawerCache } from '@/lib/cash-drawer';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { cn } from '@/lib/utils';
import { INVENTORY_LAYERS } from '@/lib/inventory-labels';

import { toast } from '@/lib/toast';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ModalFrame } from '@/components/ui/ModalFrame';
interface VariantOption {
  id: string;
  sku: string;
  color: string;
  size: string;
  product: { id: string; name: string };
}

interface ProductionClientPageProps {
  initialProductionLines: ProductionLine[];
  materials: MaterialItem[];
  variants: VariantOption[];
}

interface BomRow {
  materialId: string;
  quantityRequired: number;
}

interface OutputRow {
  variantId: string;
}

interface CompleteOutputRow {
  key: string;
  outputId?: string;
  variantId: string;
  completedQuantity: number;
  isPlanned: boolean;
}

const STATUS_OPTIONS: ProductionStatus[] = ['PLANNED', 'IN_PRODUCTION', 'COMPLETED', 'CANCELLED'];

const DEFAULT_LABOR_OVERHEAD = 5000;

function lineCanModify(line: ProductionLine): boolean {
  return line.status === 'PLANNED';
}

function statusBadgeVariant(status: ProductionStatus) {
  if (status === 'COMPLETED') return 'success';
  if (status === 'IN_PRODUCTION') return 'warning';
  if (status === 'CANCELLED') return 'danger';
  return 'neutral';
}

export function ProductionClientPage({
  initialProductionLines,
  materials,
  variants,
}: ProductionClientPageProps) {
  const confirmAction = useConfirm();
  const [productionLines, setProductionLines] = useState<ProductionLine[]>(initialProductionLines);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [activeCompleteLine, setActiveCompleteLine] = useState<ProductionLine | null>(null);
  const [completeOutputs, setCompleteOutputs] = useState<CompleteOutputRow[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [formName, setFormName] = useState('');
  const [formLaborOverhead, setFormLaborOverhead] = useState<number>(DEFAULT_LABOR_OVERHEAD);
  const [formNotes, setFormNotes] = useState('');
  const [bomRows, setBomRows] = useState<BomRow[]>([
    { materialId: materials[0]?.id || '', quantityRequired: 1 },
  ]);
  const [outputRows, setOutputRows] = useState<OutputRow[]>([
    { variantId: variants[0]?.id || '' },
  ]);

  const showNotification = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const resetLineForm = () => {
    setEditingLineId(null);
    setFormName('');
    setFormLaborOverhead(DEFAULT_LABOR_OVERHEAD);
    setFormNotes('');
    if (materials.length > 0) {
      setBomRows([{ materialId: materials[0].id, quantityRequired: 1 }]);
    }
    if (variants.length > 0) {
      setOutputRows([{ variantId: variants[0].id }]);
    }
  };

  const handleOpenCreateModal = () => {
    resetLineForm();
    setShowCreateModal(true);
  };

  const handleOpenEditModal = (line: ProductionLine) => {
    if (!lineCanModify(line)) {
      toast.error('Only planned lines can be edited.');
      return;
    }
    setEditingLineId(line.id);
    setFormName(line.name);
    setFormLaborOverhead(line.laborOverheadCost ?? DEFAULT_LABOR_OVERHEAD);
    setFormNotes(line.notes || '');
    setBomRows(
      line.items.length > 0
        ? line.items.map((item) => ({
            materialId: item.materialId,
            quantityRequired: item.quantityRequired,
          }))
        : [{ materialId: materials[0]?.id || '', quantityRequired: 1 }]
    );
    const outs =
      line.outputs && line.outputs.length > 0
        ? line.outputs.map((o) => ({ variantId: o.variantId }))
        : line.targetVariantId
        ? [{ variantId: line.targetVariantId }]
        : [{ variantId: variants[0]?.id || '' }];
    setOutputRows(outs);
    setShowCreateModal(true);
  };

  const handleDeleteLine = async (line: ProductionLine) => {
    if (!lineCanModify(line)) {
      toast.error('Only planned lines can be deleted.');
      return;
    }
    if (!await confirmAction({ title: `Delete production line ${line.lineCode}? This cannot be undone.`, tone: 'danger', confirmLabel: 'Delete' })) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/production-lines/${line.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setProductionLines((prev) => prev.filter((pl) => pl.id !== line.id));
        showNotification(`Deleted ${line.lineCode}`);
      } else {
        toast.error(data.error || 'Failed to delete production line');
      }
    } catch (err: unknown) {
      toast.error('Error: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || outputRows.length === 0) return;

    setIsSubmitting(true);
    try {
      const firstVariant = variants.find((v) => v.id === outputRows[0].variantId);
      const payload = {
        name: formName,
        targetProductId: firstVariant?.product.id,
        targetVariantId: outputRows[0].variantId,
        laborOverheadCost: formLaborOverhead,
        notes: formNotes,
        items: bomRows,
        outputs: outputRows,
      };

      const res = await fetch(
        editingLineId ? `/api/production-lines/${editingLineId}` : '/api/production-lines',
        {
          method: editingLineId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();
      if (data.success) {
        setProductionLines((prev) =>
          editingLineId
            ? prev.map((pl) => (pl.id === editingLineId ? data.productionLine : pl))
            : [data.productionLine, ...prev]
        );
        setShowCreateModal(false);
        resetLineForm();
        showNotification(
          editingLineId
            ? `Updated ${data.productionLine.lineCode}`
            : `Created production line ${data.productionLine.lineCode}`
        );
      } else {
        toast.error(data.error || 'Failed to save production line');
      }
    } catch (err: unknown) {
      toast.error('Error: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsSubmitting(false);
    }
  };

  const openCompleteModal = (line: ProductionLine) => {
    const outputs = line.outputs && line.outputs.length > 0 ? line.outputs : [];
    setActiveCompleteLine(line);

    if (outputs.length > 0) {
      setCompleteOutputs(
        outputs.map((out) => ({
          key: out.id,
          outputId: out.id,
          variantId: out.variantId,
          completedQuantity: 0,
          isPlanned: true,
        }))
      );
      return;
    }

    if (line.targetVariantId) {
      setCompleteOutputs([
        {
          key: line.targetVariantId,
          variantId: line.targetVariantId,
          completedQuantity: 0,
          isPlanned: true,
        },
      ]);
      return;
    }

    setCompleteOutputs([]);
  };

  const usedCompleteVariantIds = new Set(completeOutputs.map((row) => row.variantId));

  const addCompleteOutputRow = () => {
    const nextVariant = variants.find((v) => !usedCompleteVariantIds.has(v.id));
    if (!nextVariant) return;

    setCompleteOutputs((prev) => [
      ...prev,
      {
        key: `new-${Date.now()}`,
        variantId: nextVariant.id,
        completedQuantity: 0,
        isPlanned: false,
      },
    ]);
  };

  const removeCompleteOutputRow = (key: string) => {
    setCompleteOutputs((prev) => prev.filter((row) => row.key !== key));
  };

  const getVariantLabel = (variantId: string) => {
    const fromCatalog = variants.find((v) => v.id === variantId);
    if (fromCatalog) {
      return `${fromCatalog.product.name} (${fromCatalog.color}/${fromCatalog.size}) · ${fromCatalog.sku}`;
    }

    const fromLine = activeCompleteLine?.outputs?.find((o) => o.variantId === variantId)?.variant;
    if (fromLine) {
      return `${fromLine.product.name} (${fromLine.color}/${fromLine.size}) · ${fromLine.sku}`;
    }

    return 'Unknown variant';
  };

  const handleCompleteConfirm = async () => {
    if (!activeCompleteLine) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/production-lines/${activeCompleteLine.id}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outputs: completeOutputs.map(({ outputId, variantId, completedQuantity }) => ({
            ...(outputId ? { outputId } : { variantId }),
            completedQuantity,
          })),
        }),
      });

      const data = await res.json();
      if (data.success) {
        setProductionLines((prev) =>
          prev.map((pl) => (pl.id === data.productionLine.id ? data.productionLine : pl))
        );
        setActiveCompleteLine(null);
        if ((data.productionLine.laborOverheadCost ?? 0) > 0) {
          void refreshCashDrawerCache().catch(console.error);
        }
        showNotification(
          `${data.productionLine.completedQuantity} units added to ${INVENTORY_LAYERS.CENTRAL.shortLabel}. Transfer stock from Product Inventory when ready.`
        );
      } else {
        toast.error(data.error || 'Failed to complete production line');
      }
    } catch (err: any) {
      toast.error('Error completing line: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusChange = async (line: ProductionLine, nextStatus: ProductionStatus) => {
    if (line.status === nextStatus) return;

    if (nextStatus === 'COMPLETED') {
      openCompleteModal(line);
      return;
    }

    if (nextStatus === 'CANCELLED') {
      if (!await confirmAction({ title: `Cancel production line ${line.lineCode}?`, tone: 'danger', confirmLabel: 'Cancel line', cancelLabel: 'Keep line' })) return;
      setIsSubmitting(true);
      try {
        const res = await fetch(`/api/production-lines/${line.id}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'CANCELLED' }),
        });
        const data = await res.json();
        if (data.success) {
          setProductionLines((prev) =>
            prev.map((pl) => (pl.id === data.productionLine.id ? data.productionLine : pl))
          );
          showNotification(`Cancelled ${line.lineCode}`);
        } else {
          toast.error(data.error || 'Failed to cancel line');
        }
      } catch (err: any) {
        toast.error('Error: ' + err.message);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/production-lines/${line.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setProductionLines((prev) =>
          prev.map((pl) => (pl.id === data.productionLine.id ? data.productionLine : pl))
        );
        showNotification(
          nextStatus === 'IN_PRODUCTION'
            ? `${line.lineCode} in production — raw material stock reduced for this run`
            : `${line.lineCode} set to ${nextStatus.replace('_', ' ')}`
        );
      } else {
        toast.error(data.error || 'Failed to update status');
      }
    } catch (err: any) {
      toast.error('Error: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredLines = productionLines.filter((pl) => {
    const matchesStatus = statusFilter === 'ALL' || pl.status === statusFilter;
    const matchesSearch =
      !searchQuery ||
      pl.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      pl.lineCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (pl.outputs &&
        pl.outputs.some((o) => o.variant.product.name.toLowerCase().includes(searchQuery.toLowerCase())));
    return matchesStatus && matchesSearch;
  });

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedLines,
  } = usePagination(filteredLines, { initialPageSize: 10 });

  const activeCount = productionLines.filter(
    (p) => p.status === 'PLANNED' || p.status === 'IN_PRODUCTION'
  ).length;
  const completedCount = productionLines.filter((p) => p.status === 'COMPLETED').length;
  const totalSpend = productionLines
    .filter((p) => p.status === 'COMPLETED')
    .reduce((acc, p) => acc + p.totalProductionCost, 0);

  const totalCompleteQty = completeOutputs.reduce((sum, row) => sum + (row.completedQuantity || 0), 0);

  const draftMaterialCost = bomRows.reduce((sum, row) => {
    const mat = materials.find((m) => m.id === row.materialId);
    return sum + (row.quantityRequired || 0) * (mat?.unitCost || 0);
  }, 0);
  const draftRunCost = draftMaterialCost + (formLaborOverhead || 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Production Lines"
        subtitle="Plan manufacturing runs, track status, and deposit finished units into Product Inventory on completion"
        actions={
          <div className="flex items-center gap-2">
            <Link href="/inventory">
              <Button variant="secondary" size="sm">
                <Package className="w-4 h-4" /> Product Inventory
              </Button>
            </Link>
            <Button onClick={handleOpenCreateModal} size="sm" disabled={variants.length === 0}>
              <Plus className="w-4 h-4" /> New production line
            </Button>
          </div>
        }
      />

      {variants.length === 0 && (
        <Card className="p-4 bg-canvas text-xs text-text-secondary">
          Add manufactured products in Products &amp; Variants before creating production lines.
        </Card>
      )}

      {toastMessage && (
        <div className="bg-surface border border-border border-l-[3px] border-l-ok text-text-primary text-xs font-semibold px-4 py-3 rounded-md flex items-center gap-2 [&>svg]:text-ok">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label="Active lines"
          value={`${activeCount}`}
          subValue="Planned or in production"
          icon={Clock}
          tone="accent"
        />
        <StatCard
          label="Completed runs"
          value={`${completedCount}`}
          subValue={`Stock in ${INVENTORY_LAYERS.CENTRAL.shortLabel}`}
          icon={Factory}
          tone="success"
        />
        <StatCard
          label="Completed run spend"
          value={formatCurrency(totalSpend)}
          subValue="Materials + labor on finished runs"
          icon={DollarSign}
        />
      </div>

      <Card className="p-4 space-y-3">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary" />
            <input aria-label="Search production lines"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search line code, name, or output products..."
              className="w-full bg-surface border border-border pl-9 pr-3 py-2 rounded-sm text-xs text-text-primary placeholder:text-text-tertiary outline-none focus:border-accent"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto">
            {['ALL', ...STATUS_OPTIONS].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  'px-3 py-1.5 rounded-sm text-xs font-medium whitespace-nowrap transition-colors border',
                  statusFilter === st
                    ? 'bg-accent text-white border-accent'
                    : 'bg-surface text-text-secondary border-border hover:text-text-primary'
                )}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table w-full text-left text-xs">
            <thead className="bg-surface-hover border-b border-border text-text-tertiary font-medium uppercase tracking-wider text-3xs">
              <tr>
                <th className="p-3">Line</th>
                <th className="p-3">Output variants</th>
                <th className="p-3">Materials</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-center">Produced</th>
                <th className="p-3 text-right">Run spend</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredLines.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-text-tertiary">
                    No production lines found.
                  </td>
                </tr>
              ) : (
                paginatedLines.map((line) => {
                  const outputsList = line.outputs && line.outputs.length > 0 ? line.outputs : [];
                  const isTerminal = line.status === 'COMPLETED' || line.status === 'CANCELLED';

                  return (
                    <tr key={line.id} className="hover:bg-surface-hover/50 transition-colors">
                      <td data-label="Line" className="p-3">
                        <div className="font-mono font-semibold text-text-primary">{line.lineCode}</div>
                        <div className="font-medium text-text-primary mt-0.5">{line.name}</div>
                      </td>
                      <td data-label="Output variants" className="p-3">
                        {outputsList.length > 0 ? (
                          <div className="space-y-1">
                            {outputsList.map((out) => (
                              <div key={out.id} className="text-2xs text-text-primary">
                                {out.variant.product.name} ({out.variant.color}/{out.variant.size})
                                {line.status === 'COMPLETED' && (
                                  <span className="text-success font-semibold ml-1">
                                    · {out.completedQuantity} pcs
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-text-tertiary italic">No outputs</span>
                        )}
                      </td>
                      <td data-label="Materials" className="p-3 text-2xs text-text-secondary md:whitespace-nowrap">
                        {line.items.length} material{line.items.length !== 1 ? 's' : ''} in BOM
                      </td>
                      <td data-label="Status" className="p-3">
                        {isTerminal ? (
                          <Badge variant={statusBadgeVariant(line.status)}>
                            {line.status.replace('_', ' ')}
                          </Badge>
                        ) : (
                          <Select
                            aria-label={`Status of ${line.lineCode}`}
                            value={line.status}
                            onChange={(e) =>
                              handleStatusChange(line, e.target.value as ProductionStatus)
                            }
                            className="text-xs py-1 min-w-[130px]"
                            disabled={isSubmitting}
                          >
                            <option value="PLANNED">Planned</option>
                            <option value="IN_PRODUCTION">In production</option>
                            <option value="COMPLETED">Completed</option>
                            <option value="CANCELLED">Cancelled</option>
                          </Select>
                        )}
                      </td>
                      <td data-label="Produced" className="p-3 text-center font-semibold tabular-nums">
                        {line.status === 'COMPLETED' ? (
                          <span className="text-success">{line.completedQuantity} pcs</span>
                        ) : (
                          <span className="text-text-tertiary">—</span>
                        )}
                      </td>
                      <td data-label="Run spend" className="p-3 text-right tabular-nums">
                        {line.status === 'COMPLETED' ? (
                          <span className="font-semibold text-text-primary">
                            {formatCurrency(line.totalProductionCost)}
                          </span>
                        ) : line.status === 'PLANNED' ? (
                          <span className="text-text-secondary" title="Estimated for whole run">
                            {formatCurrency(
                              line.laborOverheadCost +
                                line.items.reduce(
                                  (sum, item) => sum + item.quantityRequired * item.unitCost,
                                  0
                                )
                            )}
                          </span>
                        ) : line.status === 'IN_PRODUCTION' ? (
                          <span className="text-text-secondary">
                            {formatCurrency(
                              line.laborOverheadCost +
                                line.items.reduce((sum, item) => sum + (item.totalCost || 0), 0)
                            )}
                          </span>
                        ) : (
                          <span className="text-text-tertiary">—</span>
                        )}
                      </td>
                      <td data-label="" data-cell="actions" className="p-3 text-right">
                        <div className="flex items-center justify-end gap-1 flex-wrap">
                          {lineCanModify(line) && (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="py-1 px-2"
                                onClick={() => handleOpenEditModal(line)}
                                disabled={isSubmitting}
                                title="Edit line"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="py-1 px-2"
                                onClick={() => void handleDeleteLine(line)}
                                disabled={isSubmitting}
                                title="Delete line"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-danger" />
                              </Button>
                            </>
                          )}
                          {line.status === 'COMPLETED' ? (
                            <Link href="/inventory">
                              <Button variant="secondary" size="sm" className="py-1 px-2.5 text-2xs">
                                <ArrowRight className="w-3.5 h-3.5" /> Product Inventory
                              </Button>
                            </Link>
                          ) : line.status === 'IN_PRODUCTION' ? (
                            <Button
                              size="sm"
                              className="py-1 px-2.5 text-2xs"
                              onClick={() => openCompleteModal(line)}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                            </Button>
                          ) : null}
                        </div>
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
          itemLabel="lines"
        />
      </Card>

      {showCreateModal && (
        <ModalFrame title="Production line" onClose={() => setShowCreateModal(false)} className="md:max-w-3xl">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-text-primary">
                  {editingLineId ? 'Edit production line' : 'New production line'}
                </h2>
                <p className="text-2xs text-text-secondary">
                  BOM quantities are for the whole run (not per finished unit). Materials are deducted when
                  status becomes In production.
                </p>
              </div>
              <button type="button" onClick={() => setShowCreateModal(false)} className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLine} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Run name *</label>
                  <Input aria-label="Run name" value={formName} onChange={(e) => setFormName(e.target.value)} required />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Labor overhead (Rs.)</label>
                  <Input aria-label="Labor overhead (Rs.)"
                    type="number"
                    min={0}
                    value={formLaborOverhead}
                    onChange={(e) => setFormLaborOverhead(parseFloat(e.target.value) || 0)}
                  />
                </div>
              </div>

              <div className="space-y-2 border border-border p-3.5 rounded-md bg-canvas">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-accent" /> Output product variants
                  </h3>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => variants.length && setOutputRows((p) => [...p, { variantId: variants[0].id }])}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add variant
                  </Button>
                </div>
                {outputRows.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Select aria-label="Output product variant"
                      value={row.variantId}
                      onChange={(e) => {
                        const updated = [...outputRows];
                        updated[idx] = { variantId: e.target.value };
                        setOutputRows(updated);
                      }}
                      className="flex-1"
                    >
                      {variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.product.name} ({v.color}/{v.size}) · {v.sku}
                        </option>
                      ))}
                    </Select>
                    {outputRows.length > 1 && (
                      <button type="button" onClick={() => setOutputRows((p) => p.filter((_, i) => i !== idx))} className="text-text-tertiary hover:text-danger">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-2 border border-border p-3.5 rounded-md bg-canvas">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
                    <Boxes className="w-4 h-4 text-accent" /> Bill of materials (whole run)
                  </h3>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => materials.length && setBomRows((p) => [...p, { materialId: materials[0].id, quantityRequired: 1 }])}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add material
                  </Button>
                </div>
                {bomRows.map((row, idx) => {
                  const mat = materials.find((m) => m.id === row.materialId);
                  return (
                    <div key={idx} className="flex items-center gap-2">
                      <Select aria-label="Raw material"
                        value={row.materialId}
                        onChange={(e) => {
                          const updated = [...bomRows];
                          updated[idx] = { ...updated[idx], materialId: e.target.value };
                          setBomRows(updated);
                        }}
                        className="flex-1"
                      >
                        {materials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.code} — {m.name}
                          </option>
                        ))}
                      </Select>
                      <Input aria-label="Quantity required"
                        type="number"
                        step="0.01"
                        min={0}
                        value={row.quantityRequired}
                        onChange={(e) => {
                          const updated = [...bomRows];
                          updated[idx] = { ...updated[idx], quantityRequired: parseFloat(e.target.value) || 0 };
                          setBomRows(updated);
                        }}
                        className="w-24 text-right"
                      />
                      <span className="text-2xs text-text-tertiary shrink-0">{mat?.unit || 'unit'}</span>
                      {bomRows.length > 1 && (
                        <button type="button" onClick={() => setBomRows((p) => p.filter((_, i) => i !== idx))} className="text-text-tertiary hover:text-danger">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="text-2xs text-text-secondary block mb-1">Notes</label>
                <Input aria-label="Notes" value={formNotes} onChange={(e) => setFormNotes(e.target.value)} />
              </div>

              <div className="pt-2 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="text-2xs text-text-secondary">
                  Estimated run cost:{' '}
                  <span className="font-semibold text-text-primary tabular-nums">
                    {formatCurrency(draftRunCost)}
                  </span>
                  <span className="text-text-tertiary">
                    {' '}
                    (materials {formatCurrency(draftMaterialCost)} + labor{' '}
                    {formatCurrency(formLaborOverhead || 0)})
                  </span>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => {
                      setShowCreateModal(false);
                      resetLineForm();
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting
                      ? 'Saving…'
                      : editingLineId
                      ? 'Save changes'
                      : 'Create as planned'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {activeCompleteLine && (
        <ModalFrame title="Complete production line" onClose={() => setActiveCompleteLine(null)} className="md:max-w-lg">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <h2 className="text-sm font-semibold text-text-primary">
                Complete run: {activeCompleteLine.lineCode}
              </h2>
              <button type="button" onClick={() => setActiveCompleteLine(null)} className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-2xs text-text-secondary">
                Enter actual quantities produced. You can add extra variants beyond what was planned.{' '}
                {activeCompleteLine.status === 'PLANNED' ? (
                  <>
                    Raw materials for the whole run will be deducted when you complete. Set status to{' '}
                    <span className="font-semibold text-text-primary">In production</span> first if you prefer
                    to issue materials before finishing.
                  </>
                ) : (
                  <>
                    Raw materials for this run were already deducted when the line went{' '}
                    <span className="font-semibold text-text-primary">In production</span>.
                  </>
                )}{' '}
                Finished units go to{' '}
                <span className="font-semibold text-text-primary">{INVENTORY_LAYERS.CENTRAL.label}</span>.
                {(activeCompleteLine.laborOverheadCost ?? 0) > 0 && (
                  <>
                    {' '}
                    Labor overhead ({formatCurrency(activeCompleteLine.laborOverheadCost)}) is paid from{' '}
                    <span className="font-semibold text-text-primary">Main Cash</span> when you confirm.
                  </>
                )}
              </p>

              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-text-primary">Actual output</h3>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={addCompleteOutputRow}
                  disabled={completeOutputs.length >= variants.length}
                >
                  <Plus className="w-3.5 h-3.5" /> Add variant
                </Button>
              </div>

              <div className="space-y-2">
                {completeOutputs.length === 0 ? (
                  <div className="p-3 rounded-md border border-border bg-canvas text-2xs text-text-tertiary text-center">
                    No output variants on this line. Add a variant to record production.
                  </div>
                ) : (
                  completeOutputs.map((row) => {
                    const selectableVariants = variants.filter(
                      (v) => v.id === row.variantId || !completeOutputs.some((r) => r.variantId === v.id)
                    );

                    return (
                      <div
                        key={row.key}
                        className="flex items-center gap-2 p-2.5 rounded-md border border-border bg-canvas"
                      >
                        {row.isPlanned ? (
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-text-primary truncate">
                              {getVariantLabel(row.variantId)}
                            </div>
                            <div className="text-2xs text-text-tertiary">Planned output</div>
                          </div>
                        ) : (
                          <Select aria-label="Product variant"
                            value={row.variantId}
                            onChange={(e) => {
                              const variantId = e.target.value;
                              setCompleteOutputs((prev) =>
                                prev.map((r) => (r.key === row.key ? { ...r, variantId } : r))
                              );
                            }}
                            className="flex-1"
                          >
                            {selectableVariants.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.product.name} ({v.color}/{v.size}) · {v.sku}
                              </option>
                            ))}
                          </Select>
                        )}
                        <Input aria-label="Completed quantity"
                          type="number"
                          min={0}
                          value={row.completedQuantity}
                          onChange={(e) => {
                            const qty = parseInt(e.target.value, 10) || 0;
                            setCompleteOutputs((prev) =>
                              prev.map((r) => (r.key === row.key ? { ...r, completedQuantity: qty } : r))
                            );
                          }}
                          className="w-24 text-right"
                        />
                        {!row.isPlanned && (
                          <button
                            type="button"
                            onClick={() => removeCompleteOutputRow(row.key)}
                            className="text-text-tertiary hover:text-danger shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <div className="text-2xs text-text-secondary">
                Total produced: <span className="font-semibold text-text-primary">{totalCompleteQty} pcs</span>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <Button variant="ghost" type="button" onClick={() => setActiveCompleteLine(null)}>
                  Cancel
                </Button>
                <Button onClick={handleCompleteConfirm} disabled={isSubmitting || totalCompleteQty <= 0}>
                  {isSubmitting ? 'Completing…' : 'Complete & add to Product Inventory'}
                </Button>
              </div>
            </div>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}
