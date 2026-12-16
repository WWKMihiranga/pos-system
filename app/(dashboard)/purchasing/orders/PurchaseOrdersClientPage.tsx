'use client';

import React, { useEffect, useState } from 'react';
import { Plus, CheckCircle, Clock, PackageCheck, X, Trash2, Pencil } from 'lucide-react';
import { refreshCashDrawerCache } from '@/lib/cash-drawer';
import { getDrawerTotal } from '@/lib/cash-drawer-types';
import { formatCurrency } from '@/lib/pricing-engine';
import {
  formatPurchaseQtyInputValue,
  normalizePurchaseQty,
  purchaseLineRemaining,
  sanitizePurchaseQtyInput,
  type PurchaseLineItemType,
} from '@/lib/purchase-qty';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { ServerSearchBar } from '@/components/ui/ServerSearchBar';
import { usePagination } from '@/hooks/use-pagination';
import type { SupplierItem } from '../suppliers/SuppliersClientPage';

import { toast } from '@/lib/toast';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ModalFrame } from '@/components/ui/ModalFrame';
export interface PurchaseOrderVariantOption {
  id: string;
  sku: string;
  color: string;
  size: string;
  costPrice: number;
  product: { name: string };
}

export interface PurchaseOrderMaterialTypeOption {
  id: string;
  code: string;
  name: string;
}

export interface PurchaseOrderRecord {
  id: string;
  poNumber: string;
  status: string;
  totalAmount: number;
  expectedDate: string | null;
  receivedDate: string | null;
  notes: string | null;
  supplier: { id: string; name: string };
  items: Array<{
    id: string;
    itemType: string;
    variantId: string | null;
    materialTypeId: string | null;
    materialId: string | null;
    orderedQty: number;
    receivedQty: number;
    unitCost: number;
    totalCost: number;
    variant: {
      sku: string;
      color: string;
      size: string;
      product: { name: string };
    } | null;
    material: {
      code: string;
      name: string;
      unit: string;
    } | null;
    materialType: {
      code: string;
      name: string;
      defaultUnit: string;
    } | null;
  }>;
}

type PoItemType = 'PRODUCT' | 'MATERIAL';

interface LineItemDraft {
  itemType: PoItemType;
  /** Product variant id, or material type id when itemType is MATERIAL */
  itemId: string;
  orderedQty: string;
  unitCost: string;
}

type ReceiveLineDraft =
  | {
      key: string;
      kind: 'existing';
      poItemId: string;
      receiveQty: string;
      unitCost: string;
    }
  | {
      key: string;
      kind: 'extra-product';
      variantId: string;
      receiveQty: string;
      unitCost: string;
    };

export interface RegisterChequeOption {
  id: string;
  chequeNumber: string;
  bankName: string | null;
  amount: number;
  chequeDate: string;
  status: string;
  customerLabel: string | null;
  bankAccountLabel: string | null;
}

type ReceivePaymentMethod = 'CASH' | 'CHEQUE';

type ReceivePaymentDraft = {
  key: string;
  method: ReceivePaymentMethod;
  amount: string;
  incomingChequeId: string;
};

interface PurchaseOrdersClientPageProps {
  initialOrders: PurchaseOrderRecord[];
  suppliers: Omit<SupplierItem, 'balanceToPay' | 'totalReceived' | 'totalPaid'>[];
  variants: PurchaseOrderVariantOption[];
  materialTypes: PurchaseOrderMaterialTypeOption[];
  registerCheques: RegisterChequeOption[];
}

function defaultMaterialLine(
  materialTypes: PurchaseOrderMaterialTypeOption[],
  orderedQty = '1'
): LineItemDraft {
  const type = materialTypes[0];
  return {
    itemType: 'MATERIAL',
    itemId: type?.id || '',
    orderedQty,
    unitCost: '0',
  };
}

function poMaterialLineDisplay(item: PurchaseOrderRecord['items'][number]) {
  if (item.materialType) {
    return {
      code: item.materialType.code,
      name: item.materialType.name,
      unit: item.materialType.defaultUnit,
    };
  }
  if (item.material) {
    return {
      code: item.material.code,
      name: item.material.name,
      unit: item.material.unit,
    };
  }
  return { code: '—', name: '—', unit: undefined as string | undefined };
}

function mapPurchaseOrderFromApi(order: any): PurchaseOrderRecord {
  return {
    id: order.id,
    poNumber: order.poNumber,
    status: order.status,
    totalAmount: order.totalAmount,
    expectedDate: order.expectedDate ? new Date(order.expectedDate).toISOString() : null,
    receivedDate: order.receivedDate ? new Date(order.receivedDate).toISOString() : null,
    notes: order.notes,
    supplier: { id: order.supplier.id, name: order.supplier.name },
    items: (order.items || []).map((item: any) => ({
      id: item.id,
      itemType: item.itemType,
      variantId: item.variantId ?? null,
      materialTypeId: item.materialTypeId ?? null,
      materialId: item.materialId ?? null,
      orderedQty: item.orderedQty,
      receivedQty: item.receivedQty,
      unitCost: item.unitCost,
      totalCost: item.totalCost,
      variant: item.variant
        ? {
            sku: item.variant.sku,
            color: item.variant.color,
            size: item.variant.size,
            product: { name: item.variant.product.name },
          }
        : null,
      material: item.material
        ? {
            code: item.material.code,
            name: item.material.name,
            unit: item.material.unit,
          }
        : null,
      materialType: item.materialType
        ? {
            code: item.materialType.code,
            name: item.materialType.name,
            defaultUnit: item.materialType.defaultUnit,
          }
        : null,
    })),
  };
}

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Date(value).toISOString().split('T')[0];
}

function createPoLineValidationMessage(
  lines: LineItemDraft[],
  variants: PurchaseOrderVariantOption[],
  materialTypes: PurchaseOrderMaterialTypeOption[]
): string | null {
  if (lines.length === 0) {
    return 'Add at least one line item.';
  }

  for (const line of lines) {
    if (line.itemId) continue;

    if (line.itemType === 'MATERIAL') {
      if (materialTypes.length === 0) {
        return 'Add material types under Inventory → Materials first.';
      }
      return 'Select a material type for each material line.';
    }

    if (variants.length === 0) {
      return 'Product lines need a variant. Add products under Inventory → Products first.';
    }
    return 'Choose a product variant for each product line.';
  }

  return null;
}

function defaultLineItem(
  variants: PurchaseOrderVariantOption[],
  materialTypes: PurchaseOrderMaterialTypeOption[]
): LineItemDraft {
  if (variants[0]) {
    return {
      itemType: 'PRODUCT',
      itemId: variants[0].id,
      orderedQty: '1',
      unitCost: String(variants[0].costPrice),
    };
  }
  if (materialTypes[0]) {
    return defaultMaterialLine(materialTypes);
  }
  return { itemType: 'PRODUCT', itemId: '', orderedQty: '1', unitCost: '0' };
}

function formatQty(value: number, unit?: string, itemType: PurchaseLineItemType = 'PRODUCT') {
  const formatted = String(normalizePurchaseQty(value, itemType));
  return unit ? `${formatted} ${unit}` : formatted;
}

function poCanModify(po: PurchaseOrderRecord): boolean {
  if (po.status === 'RECEIVED') return false;
  if (po.items.some((i) => i.receivedQty > 0)) return false;
  return true;
}

function lineDraftFromPoItem(
  item: PurchaseOrderRecord['items'][number],
  materialTypes: PurchaseOrderMaterialTypeOption[]
): LineItemDraft {
  if (item.itemType === 'MATERIAL') {
    const typeId =
      item.materialTypeId ||
      materialTypes.find((t) => t.code === item.materialType?.code)?.id ||
      materialTypes[0]?.id ||
      '';
    return {
      itemType: 'MATERIAL',
      itemId: typeId,
      orderedQty: formatPurchaseQtyInputValue(item.orderedQty, 'MATERIAL'),
      unitCost: String(item.unitCost),
    };
  }
  return {
    itemType: 'PRODUCT',
    itemId: item.variantId || '',
    orderedQty: formatPurchaseQtyInputValue(item.orderedQty, 'PRODUCT'),
    unitCost: String(item.unitCost),
  };
}

function newPaymentDraft(
  registerCheques: RegisterChequeOption[],
  method: ReceivePaymentMethod,
  existingPayments: ReceivePaymentDraft[] = []
): ReceivePaymentDraft {
  const usedChequeIds = new Set(
    existingPayments
      .filter((p) => p.method === 'CHEQUE' && p.incomingChequeId)
      .map((p) => p.incomingChequeId)
  );
  const availableCheque =
    registerCheques.find((c) => !usedChequeIds.has(c.id)) ?? registerCheques[0];
  return {
    key: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    method,
    amount: method === 'CHEQUE' && availableCheque ? String(availableCheque.amount) : '',
    incomingChequeId: method === 'CHEQUE' && availableCheque ? availableCheque.id : '',
  };
}

function applyReceivePaymentMethod(
  draft: ReceivePaymentDraft,
  method: ReceivePaymentMethod,
  registerCheques: RegisterChequeOption[],
  existingPayments: ReceivePaymentDraft[] = []
): ReceivePaymentDraft {
  if (method === 'CHEQUE') {
    const usedChequeIds = new Set(
      existingPayments
        .filter((p) => p.key !== draft.key && p.method === 'CHEQUE' && p.incomingChequeId)
        .map((p) => p.incomingChequeId)
    );
    const availableCheque =
      registerCheques.find((c) => !usedChequeIds.has(c.id)) ?? registerCheques[0];
    return {
      ...draft,
      method,
      incomingChequeId: availableCheque ? availableCheque.id : '',
      amount: availableCheque ? String(availableCheque.amount) : '',
    };
  }
  return {
    ...draft,
    method,
    incomingChequeId: '',
    amount: draft.amount,
  };
}

function formatRegisterChequeLabel(c: RegisterChequeOption): string {
  const date = formatDate(c.chequeDate);
  const bank = c.bankName || c.bankAccountLabel || 'Bank';
  const party = c.customerLabel ? ` · ${c.customerLabel}` : '';
  return `${c.chequeNumber} — ${bank} — ${formatCurrency(c.amount)} — ${date}${party}`;
}

export function PurchaseOrdersClientPage({
  initialOrders,
  suppliers,
  variants,
  materialTypes: initialMaterialTypes,
  registerCheques,
}: PurchaseOrdersClientPageProps) {
  const confirmAction = useConfirm();
  const [registerChequeList, setRegisterChequeList] = useState<RegisterChequeOption[]>(registerCheques);
  const [orders, setOrders] = useState<PurchaseOrderRecord[]>(initialOrders);
  const [catalogMaterialTypes, setCatalogMaterialTypes] =
    useState<PurchaseOrderMaterialTypeOption[]>(initialMaterialTypes);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingPoId, setEditingPoId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receivingId, setReceivingId] = useState<string | null>(null);
  const [receivePo, setReceivePo] = useState<PurchaseOrderRecord | null>(null);
  const [receiveLines, setReceiveLines] = useState<ReceiveLineDraft[]>([]);
  const [receivePayments, setReceivePayments] = useState<ReceivePaymentDraft[]>([]);
  const [mainCashBalance, setMainCashBalance] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [expectedDate, setExpectedDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lineItems, setLineItems] = useState<LineItemDraft[]>([
    defaultLineItem(variants, initialMaterialTypes),
  ]);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    setIsSearching(true);
    try {
      const res = await fetch(`/api/purchase-orders?search=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } catch (err) {
      console.error('Failed to search purchase orders:', err);
    } finally {
      setIsSearching(false);
    }
  };

  const {
    paginatedItems: paginatedOrders,
    currentPage,
    totalPages,
    pageSize,
    totalItems,
    startIndex,
    endIndex,
    setCurrentPage,
    setPageSize,
    goToNextPage,
    goToPrevPage,
    goToFirstPage,
    goToLastPage,
    hasNextPage,
    hasPrevPage,
  } = usePagination(orders, { initialPageSize: 10 });

  const canCreatePo =
    suppliers.length > 0 && (variants.length > 0 || catalogMaterialTypes.length > 0);

  useEffect(() => {
    if (!showCreateModal) return;

    const loadMaterialTypes = async () => {
      try {
        const typesRes = await fetch('/api/material-types', { cache: 'no-store' });
        const typesJson = await typesRes.json();
        if (!typesJson.success) return;

        const nextTypes = typesJson.materialTypes.map((t: PurchaseOrderMaterialTypeOption) => ({
          id: t.id,
          code: t.code,
          name: t.name,
        }));
        setCatalogMaterialTypes(nextTypes);

        setLineItems((prev) => {
          const hasInvalid = prev.some((line) => !line.itemId);
          if (!hasInvalid) return prev;

          if (prev.length === 1 && !prev[0].itemId) {
            return [defaultLineItem(variants, nextTypes)];
          }

          return prev.map((line) => {
            if (line.itemId) return line;
            if (line.itemType === 'MATERIAL' && nextTypes[0]) {
              return defaultMaterialLine(nextTypes, line.orderedQty);
            }
            if (line.itemType === 'PRODUCT' && variants[0]) {
              return {
                ...line,
                itemId: variants[0].id,
                unitCost: String(variants[0].costPrice),
              };
            }
            return line;
          });
        });
      } catch {
        // Keep server-rendered types on fetch failure.
      }
    };

    void loadMaterialTypes();
  }, [showCreateModal]);

  const showNotification = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const resetCreateForm = () => {
    setEditingPoId(null);
    setSupplierId(suppliers[0]?.id || '');
    setExpectedDate('');
    setNotes('');
    setLineItems([defaultLineItem(variants, catalogMaterialTypes)]);
  };

  const openCreateModal = () => {
    resetCreateForm();
    setShowCreateModal(true);
  };

  const openEditModal = (po: PurchaseOrderRecord) => {
    if (!poCanModify(po)) {
      toast.error('This purchase order cannot be edited after receipts or payments.');
      return;
    }
    setEditingPoId(po.id);
    setSupplierId(po.supplier.id);
    setExpectedDate(po.expectedDate ? formatDate(po.expectedDate) : '');
    setNotes(po.notes || '');
    setLineItems(
      po.items.length > 0
        ? po.items.map((item) => lineDraftFromPoItem(item, catalogMaterialTypes))
        : [defaultLineItem(variants, catalogMaterialTypes)]
    );
    setShowCreateModal(true);
  };

  const handleDeletePo = async (po: PurchaseOrderRecord) => {
    if (!poCanModify(po)) {
      toast.error('This purchase order cannot be deleted after receipts or payments.');
      return;
    }
    if (!(await confirmAction({ title: `Delete ${po.poNumber}? This cannot be undone.`, tone: 'danger', confirmLabel: 'Delete' }))) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/purchase-orders/${po.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setOrders((prev) => prev.filter((o) => o.id !== po.id));
        showNotification(`Deleted ${po.poNumber}`);
      } else {
        toast.error(data.error || 'Failed to delete purchase order');
      }
    } catch (err: unknown) {
      toast.error('Error deleting purchase order: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLineMaterialTypeChange = (index: number, materialTypeId: string) => {
    setLineItems((prev) =>
      prev.map((line, i) => (i === index ? { ...line, itemId: materialTypeId } : line))
    );
  };

  const handleLineTypeChange = (index: number, itemType: PoItemType) => {
    if (itemType === 'PRODUCT') {
      const variant = variants[0];
      setLineItems((prev) =>
        prev.map((line, i) =>
          i === index
            ? {
                itemType: 'PRODUCT',
                itemId: variant?.id || '',
                orderedQty: line.orderedQty,
                unitCost: String(variant?.costPrice ?? 0),
              }
            : line
        )
      );
      return;
    }

    setLineItems((prev) =>
      prev.map((line, i) =>
        i === index ? { ...defaultMaterialLine(catalogMaterialTypes, line.orderedQty) } : line
      )
    );
  };

  const handleLineItemChange = (index: number, itemId: string) => {
    setLineItems((prev) =>
      prev.map((line, i) => {
        if (i !== index) return line;

        const variant = variants.find((v) => v.id === itemId);
        return {
          ...line,
          itemId,
          unitCost: String(variant?.costPrice ?? line.unitCost),
        };
      })
    );
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!supplierId) {
      toast.error('Select a supplier');
      return;
    }

    const lineError = createPoLineValidationMessage(lineItems, variants, catalogMaterialTypes);
    if (lineError) {
      toast.error(lineError);
      return;
    }

    const payload = {
      supplierId,
      expectedDate: expectedDate || null,
      notes,
      items: lineItems.map((line) => ({
        itemType: line.itemType,
        variantId: line.itemType === 'PRODUCT' ? line.itemId : undefined,
        materialTypeId: line.itemType === 'MATERIAL' ? line.itemId : undefined,
        orderedQty: line.orderedQty,
        unitCost: line.unitCost,
      })),
    };

    setIsSubmitting(true);
    try {
      const res = await fetch(
        editingPoId ? `/api/purchase-orders/${editingPoId}` : '/api/purchase-orders',
        {
          method: editingPoId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();

      if (data.success) {
        const mapped = mapPurchaseOrderFromApi(data.order);
        setOrders((prev) =>
          editingPoId
            ? prev.map((po) => (po.id === editingPoId ? mapped : po))
            : [mapped, ...prev]
        );
        setShowCreateModal(false);
        resetCreateForm();
        showNotification(
          editingPoId
            ? `Updated purchase order ${data.order.poNumber}`
            : `Created purchase order ${data.order.poNumber}`
        );
      } else {
        toast.error(data.error || 'Failed to save purchase order');
      }
    } catch (err: unknown) {
      toast.error('Error saving purchase order: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (!receivePo) {
      setMainCashBalance(null);
      return;
    }

    const loadMainCash = async () => {
      try {
        const res = await fetch('/api/cash-drawer', { cache: 'no-store' });
        const data = await res.json();
        if (data.success && data.trays?.MAIN) {
          setMainCashBalance(getDrawerTotal(data.trays.MAIN));
        }
      } catch {
        setMainCashBalance(null);
      }
    };

    void loadMainCash();
  }, [receivePo]);

  const openReceiveModal = (po: PurchaseOrderRecord) => {
    setReceivePo(po);
    setReceivePayments([]);
    setReceiveLines(
      po.items.map((item) => {
        const itemType: PurchaseLineItemType = item.itemType === 'MATERIAL' ? 'MATERIAL' : 'PRODUCT';
        const remaining = purchaseLineRemaining(item.orderedQty, item.receivedQty, itemType);
        return {
          key: item.id,
          kind: 'existing' as const,
          poItemId: item.id,
          receiveQty: formatPurchaseQtyInputValue(remaining, itemType),
          unitCost: String(item.unitCost),
        };
      })
    );
  };

  const addExtraProductLine = () => {
    const variant = variants[0];
    if (!variant) {
      toast.error('No product variants available');
      return;
    }
    setReceiveLines((prev) => [
      ...prev,
      {
        key: `extra-${Date.now()}-${prev.length}`,
        kind: 'extra-product',
        variantId: variant.id,
        receiveQty: '1',
        unitCost: String(variant.costPrice),
      },
    ]);
  };

  const receiveModalTotal = receiveLines.reduce((sum, line) => {
    const qty = parseFloat(line.receiveQty) || 0;
    const cost = parseFloat(line.unitCost) || 0;
    return sum + qty * cost;
  }, 0);

  const receivePaymentTotal = receivePayments.reduce(
    (sum, p) => sum + (parseFloat(p.amount) || 0),
    0
  );
  const receiveCashPaymentTotal = receivePayments.reduce(
    (sum, p) => (p.method === 'CASH' ? sum + (parseFloat(p.amount) || 0) : sum),
    0
  );
  const receiveBalanceDue = Math.max(0, receiveModalTotal - receivePaymentTotal);
  const paymentExceedsShipment = receivePaymentTotal > receiveModalTotal + 0.01;
  const cashExceedsMain =
    mainCashBalance != null && receiveCashPaymentTotal > mainCashBalance + 0.01;

  const handleConfirmReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivePo) return;

    const hasQty = receiveLines.some((line) => (parseFloat(line.receiveQty) || 0) > 0);
    if (!hasQty) {
      toast.error('Enter receive quantity for at least one line');
      return;
    }

    const paymentsPayload = receivePayments
      .map((p) => ({
        method: p.method,
        amount: parseFloat(p.amount) || 0,
        incomingChequeId: p.method === 'CHEQUE' ? p.incomingChequeId : undefined,
      }))
      .filter((p) => p.amount > 0);

    for (const p of paymentsPayload) {
      if (p.method === 'CHEQUE') {
        if (!p.incomingChequeId) {
          toast.error('Select a cheque from the register for each cheque payment');
          return;
        }
        const reg = registerChequeList.find((c) => c.id === p.incomingChequeId);
        if (reg && Math.abs(p.amount - reg.amount) > 0.01) {
          toast.error(`Payment amount for cheque ${reg.chequeNumber} must equal the cheque value (${formatCurrency(reg.amount)})`);
          return;
        }
      }
    }

    if (paymentExceedsShipment) {
      toast.error('Payment total cannot exceed this shipment value');
      return;
    }

    const cashTotal = paymentsPayload
      .filter((p) => p.method === 'CASH')
      .reduce((sum, p) => sum + p.amount, 0);
    if (cashTotal > 0 && mainCashBalance != null && cashTotal > mainCashBalance + 0.01) {
      toast.error(
        `Cash payment (${formatCurrency(cashTotal)}) exceeds Main Cash available (${formatCurrency(mainCashBalance)}). Add cash under Settings → Main Cash first.`
      );
      return;
    }

    setReceivingId(receivePo.id);
    try {
      const res = await fetch(`/api/purchase-orders/${receivePo.id}/receive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payments: paymentsPayload,
          items: receiveLines
            .filter((line): line is Extract<ReceiveLineDraft, { kind: 'existing' }> => line.kind === 'existing')
            .map((line) => ({
              id: line.poItemId,
              receiveQty: parseFloat(line.receiveQty) || 0,
              unitCost: parseFloat(line.unitCost) || 0,
            })),
          newItems: receiveLines
            .filter(
              (line): line is Extract<ReceiveLineDraft, { kind: 'extra-product' }> =>
                line.kind === 'extra-product'
            )
            .map((line) => ({
              itemType: 'PRODUCT',
              variantId: line.variantId,
              receiveQty: parseFloat(line.receiveQty) || 0,
              unitCost: parseFloat(line.unitCost) || 0,
            })),
        }),
      });
      const data = await res.json();

      if (data.success) {
        setOrders((prev) => prev.map((po) => (po.id === receivePo.id ? data.order : po)));
        const usedChequeIds = new Set(
          paymentsPayload
            .filter((p) => p.method === 'CHEQUE' && p.incomingChequeId)
            .map((p) => p.incomingChequeId as string)
        );
        if (usedChequeIds.size > 0) {
          setRegisterChequeList((prev) => prev.filter((c) => !usedChequeIds.has(c.id)));
        }
        if (paymentsPayload.some((p) => p.method === 'CASH')) {
          void refreshCashDrawerCache();
        }
        showNotification(`Received ${data.order.poNumber} — inventory updated`);
        setReceivePo(null);
      } else {
        toast.error(data.error || 'Failed to receive shipment');
      }
    } catch (err: any) {
      toast.error('Error receiving shipment: ' + err.message);
    } finally {
      setReceivingId(null);
    }
  };

  const draftTotal = lineItems.reduce((sum, line) => {
    const qty = parseFloat(line.orderedQty) || 0;
    const cost = parseFloat(line.unitCost) || 0;
    return sum + qty * cost;
  }, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Purchase orders"
        subtitle="Order finished products and raw materials from suppliers — receive into product inventory or raw material stock"
        actions={
          <Button size="sm" onClick={openCreateModal} disabled={!canCreatePo}>
            <Plus className="w-4 h-4" /> Create purchase order
          </Button>
        }
      />

      {suppliers.length === 0 && (
        <Card className="p-4 text-sm text-text-secondary bg-canvas">
          Add a supplier first before creating purchase orders.
        </Card>
      )}

      {toastMessage && (
        <div className="bg-surface border border-border border-l-[3px] border-l-ok text-text-primary text-xs font-semibold px-4 py-3 rounded-md flex items-center gap-2 [&>svg]:text-ok">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="w-full">
        <ServerSearchBar
          value={searchQuery}
          onSearch={handleSearch}
          isLoading={isSearching}
          placeholder="Search PO number, supplier, or notes..."
        />
      </div>

      {orders.length === 0 ? (
        <Card className="p-8 text-center text-sm text-text-secondary">
          {searchQuery.trim()
            ? 'No purchase orders match your search query.'
            : 'No purchase orders yet. Create one to track supplier shipments for products and raw materials.'}
        </Card>
      ) : (
        <div className="space-y-4">
          {paginatedOrders.map((po) => {
            const isReceived = po.status === 'RECEIVED';

            return (
              <Card key={po.id} className="overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border p-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-semibold text-sm text-text-primary">{po.poNumber}</span>
                      <Badge variant={isReceived ? 'success' : 'neutral'}>{po.status}</Badge>
                    </div>
                    <p className="text-xs text-text-secondary mt-1">{po.supplier.name}</p>
                    <p className="text-xs text-text-tertiary mt-0.5 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Expected {formatDate(po.expectedDate)}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 flex-wrap justify-end">
                    <div className="text-right">
                      <span className="text-2xs text-text-secondary block">Total PO cost</span>
                      <span className="font-semibold text-text-primary tabular-nums">
                        {formatCurrency(po.totalAmount)}
                      </span>
                    </div>

                    {poCanModify(po) && (
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEditModal(po)}
                          disabled={isSubmitting}
                          title="Edit purchase order"
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleDeletePo(po)}
                          disabled={isSubmitting}
                          title="Delete purchase order"
                        >
                          <Trash2 className="w-4 h-4 text-danger" />
                        </Button>
                      </div>
                    )}

                    {!isReceived ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openReceiveModal(po)}
                        disabled={receivingId === po.id}
                      >
                        <PackageCheck className="w-4 h-4" />
                        {receivingId === po.id ? 'Receiving…' : 'Receive shipment'}
                      </Button>
                    ) : (
                      <span className="text-success font-medium text-xs flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4" /> Received {formatDate(po.receivedDate)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="data-table w-full text-sm text-left">
                    <thead className="bg-canvas text-text-secondary text-xs border-b border-border">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">Type</th>
                        <th className="py-2.5 px-4 font-medium">Code / SKU</th>
                        <th className="py-2.5 px-4 font-medium">Item</th>
                        <th className="py-2.5 px-4 font-medium text-center">Ordered</th>
                        <th className="py-2.5 px-4 font-medium text-center">Received</th>
                        <th className="py-2.5 px-4 font-medium text-right">Unit cost</th>
                        <th className="py-2.5 px-4 font-medium text-right">Line total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {po.items.map((item) => {
                        const isMaterial = item.itemType === 'MATERIAL';
                        const materialDisplay = isMaterial ? poMaterialLineDisplay(item) : null;
                        const code = isMaterial ? materialDisplay?.code : item.variant?.sku;
                        const name = isMaterial
                          ? materialDisplay?.name
                          : item.variant
                          ? `${item.variant.product.name} (${item.variant.color}/${item.variant.size})`
                          : '—';
                        const unit = isMaterial ? materialDisplay?.unit : 'pcs';

                        return (
                          <tr key={item.id} className="hover:bg-surface-hover transition-colors">
                            <td data-label="Type" className="py-2.5 px-4">
                              <Badge variant={isMaterial ? 'warning' : 'neutral'}>
                                {isMaterial ? 'Material' : 'Product'}
                              </Badge>
                            </td>
                            <td data-label="Code / SKU" className="py-2.5 px-4 font-mono text-xs text-text-secondary">{code || '—'}</td>
                            <td data-label="Item" className="py-2.5 px-4 font-medium text-text-primary">{name || '—'}</td>
                            <td data-label="Ordered" className="py-2.5 px-4 text-center tabular-nums text-text-primary">
                              {formatQty(item.orderedQty, unit)}
                            </td>
                            <td data-label="Received" className="py-2.5 px-4 text-center tabular-nums text-text-primary">
                              {formatQty(item.receivedQty, unit)}
                            </td>
                            <td data-label="Unit cost" className="py-2.5 px-4 text-right tabular-nums text-text-secondary">
                              {formatCurrency(item.unitCost)}
                            </td>
                            <td data-label="Line total" className="py-2.5 px-4 text-right tabular-nums font-medium text-text-primary">
                              {formatCurrency(item.totalCost)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            );
          })}

          <Card className="overflow-hidden">
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              pageSize={pageSize}
              totalItems={totalItems}
              startIndex={startIndex}
              endIndex={endIndex}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              onNextPage={goToNextPage}
              onPrevPage={goToPrevPage}
              onFirstPage={goToFirstPage}
              onLastPage={goToLastPage}
              hasNextPage={hasNextPage}
              hasPrevPage={hasPrevPage}
              itemLabel="orders"
            />
          </Card>
        </div>
      )}

      {receivePo && (
        <ModalFrame title="Receive shipment" onClose={() => setReceivePo(null)} className="md:max-w-2xl">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3 md:px-5">
              <div>
                <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
                  <PackageCheck className="w-5 h-5 text-accent" /> Receive shipment
                </h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  {receivePo.poNumber} · {receivePo.supplier.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceivePo(null)}
                className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmReceive} className="flex flex-col min-h-0 flex-1">
              <div className="p-5 overflow-y-auto space-y-3 text-sm">
                <p className="text-xs text-text-secondary leading-relaxed">
                  Adjust quantities and unit costs to match the supplier invoice. Add extra product
                  variants if they arrived but were not on the original PO.
                </p>

                {receiveLines.map((line) => {
                  if (line.kind === 'existing') {
                    const item = receivePo.items.find((i) => i.id === line.poItemId);
                    if (!item) return null;

                    const isMaterial = item.itemType === 'MATERIAL';
                    const materialDisplay = isMaterial ? poMaterialLineDisplay(item) : null;
                    const code = isMaterial ? materialDisplay?.code : item.variant?.sku;
                    const name = isMaterial
                      ? materialDisplay?.name
                      : item.variant
                      ? `${item.variant.product.name} (${item.variant.color}/${item.variant.size})`
                      : '—';
                    const unit = isMaterial ? materialDisplay?.unit : 'pcs';
                    const itemType: PurchaseLineItemType = isMaterial ? 'MATERIAL' : 'PRODUCT';
                    const remaining = purchaseLineRemaining(
                      item.orderedQty,
                      item.receivedQty,
                      itemType
                    );

                    return (
                      <div
                        key={line.key}
                        className="border border-border rounded-sm p-3 space-y-2 bg-canvas/40"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-text-primary text-xs truncate">{name}</p>
                            <p className="text-2xs text-text-tertiary font-mono">{code || '—'}</p>
                          </div>
                          <Badge variant={isMaterial ? 'warning' : 'neutral'}>
                            {isMaterial ? 'Material' : 'Product'}
                          </Badge>
                        </div>
                        <p className="text-2xs text-text-secondary">
                          Ordered {formatQty(item.orderedQty, unit, itemType)}
                          {item.receivedQty > 0 && (
                            <> · Already received {formatQty(item.receivedQty, unit, itemType)}</>
                          )}
                          {remaining > 0 && <> · Remaining {formatQty(remaining, unit, itemType)}</>}
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-3xs text-text-tertiary block mb-1">
                              Receive qty ({unit})
                            </label>
                            <Input aria-label="Receive qty"
                              type="number"
                              min={0}
                              max={remaining}
                              step={1}
                              inputMode="numeric"
                              value={line.receiveQty}
                              onChange={(e) =>
                                setReceiveLines((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key
                                      ? { ...l, receiveQty: sanitizePurchaseQtyInput(e.target.value) }
                                      : l
                                  )
                                )
                              }
                            />
                          </div>
                          <div>
                            <label className="text-3xs text-text-tertiary block mb-1">
                              Unit cost (Rs.)
                            </label>
                            <Input aria-label="Unit cost (Rs.)"
                              type="number"
                              min={0}
                              step="0.01"
                              value={line.unitCost}
                              onChange={(e) =>
                                setReceiveLines((prev) =>
                                  prev.map((l) =>
                                    l.key === line.key ? { ...l, unitCost: e.target.value } : l
                                  )
                                )
                              }
                            />
                          </div>
                        </div>
                        <p className="text-2xs text-text-secondary text-right tabular-nums">
                          Line receive total:{' '}
                          <span className="font-semibold text-text-primary">
                            {formatCurrency(
                              (parseFloat(line.receiveQty) || 0) * (parseFloat(line.unitCost) || 0)
                            )}
                          </span>
                        </p>
                      </div>
                    );
                  }

                  const variant = variants.find((v) => v.id === line.variantId);
                  return (
                    <div
                      key={line.key}
                      className="border border-dashed border-accent/40 rounded-sm p-3 space-y-2 bg-accent-soft/30"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-medium text-text-primary">Additional product</p>
                        <div className="flex items-center gap-1">
                          <Badge variant="neutral">Extra line</Badge>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setReceiveLines((prev) => prev.filter((l) => l.key !== line.key))
                            }
                          >
                            <Trash2 className="w-4 h-4 text-danger" />
                          </Button>
                        </div>
                      </div>
                      <div>
                        <label className="text-3xs text-text-tertiary block mb-1">
                          Product variant
                        </label>
                        <Select aria-label="Product variant"
                          value={line.variantId}
                          onChange={(e) => {
                            const nextVariant = variants.find((v) => v.id === e.target.value);
                            setReceiveLines((prev) =>
                              prev.map((l) =>
                                l.key === line.key && l.kind === 'extra-product'
                                  ? {
                                      ...l,
                                      variantId: e.target.value,
                                      unitCost: String(nextVariant?.costPrice ?? l.unitCost),
                                    }
                                  : l
                              )
                            );
                          }}
                        >
                          {variants.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.sku} — {v.product.name} ({v.color}/{v.size})
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-3xs text-text-tertiary block mb-1">
                            Receive qty (pcs)
                          </label>
                          <Input aria-label="Receive qty (pcs)"
                            type="number"
                            min={0}
                            step={1}
                            inputMode="numeric"
                            value={line.receiveQty}
                            onChange={(e) =>
                              setReceiveLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key
                                    ? { ...l, receiveQty: sanitizePurchaseQtyInput(e.target.value) }
                                    : l
                                )
                              )
                            }
                          />
                        </div>
                        <div>
                          <label className="text-3xs text-text-tertiary block mb-1">
                            Unit cost (Rs.)
                          </label>
                          <Input aria-label="Unit cost (Rs.)"
                            type="number"
                            min={0}
                            step="0.01"
                            value={line.unitCost}
                            onChange={(e) =>
                              setReceiveLines((prev) =>
                                prev.map((l) =>
                                  l.key === line.key ? { ...l, unitCost: e.target.value } : l
                                )
                              )
                            }
                          />
                        </div>
                      </div>
                      {variant && (
                        <p className="text-2xs text-text-tertiary font-mono">{variant.sku}</p>
                      )}
                      <p className="text-2xs text-text-secondary text-right tabular-nums">
                        Line receive total:{' '}
                        <span className="font-semibold text-text-primary">
                          {formatCurrency(
                            (parseFloat(line.receiveQty) || 0) * (parseFloat(line.unitCost) || 0)
                          )}
                        </span>
                      </p>
                    </div>
                  );
                })}

                {variants.length > 0 && (
                  <Button type="button" variant="secondary" size="sm" onClick={addExtraProductLine}>
                    <Plus className="w-3.5 h-3.5" /> Add product variant
                  </Button>
                )}

                <div className="border-t border-border pt-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <h3 className="text-xs font-semibold text-text-primary">Pay supplier (optional)</h3>
                      <p className="text-2xs text-text-tertiary mt-0.5">
                        Cash and/or cheques — partial payment is allowed; balance can be
                        paid later. Cash is paid from{' '}
                        <span className="font-medium text-text-secondary">Main Cash</span>
                        {mainCashBalance != null && (
                          <>
                            {' '}
                            (available now:{' '}
                            <span className="tabular-nums font-medium">{formatCurrency(mainCashBalance)}</span>)
                          </>
                        )}
                        .
                      </p>
                    </div>
                    <div className="flex gap-1.5 flex-wrap justify-end">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setReceivePayments((prev) => [
                            ...prev,
                            newPaymentDraft(registerChequeList, 'CASH', prev),
                          ])
                        }
                      >
                        <Plus className="w-3.5 h-3.5" /> Cash
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setReceivePayments((prev) => [
                            ...prev,
                            newPaymentDraft(registerChequeList, 'CHEQUE', prev),
                          ])
                        }
                        disabled={registerChequeList.length === 0}
                      >
                        <Plus className="w-3.5 h-3.5" /> Cheque
                      </Button>
                    </div>
                  </div>

                  {receivePayments.length === 0 ? (
                    <p className="text-xs text-text-tertiary border border-dashed border-border rounded-sm p-3">
                      No payment recorded for this receive — add a payment method if paying now.
                    </p>
                  ) : (
                    receivePayments.map((payment) => {
                      const selectedCheque =
                        payment.method === 'CHEQUE' && payment.incomingChequeId
                          ? registerChequeList.find((c) => c.id === payment.incomingChequeId)
                          : undefined;

                      return (
                        <div
                          key={payment.key}
                          className="border border-border rounded-sm p-3 space-y-2 bg-canvas/40"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Select aria-label="Payment method"
                              value={payment.method}
                              onChange={(e) =>
                                setReceivePayments((prev) =>
                                  prev.map((p) =>
                                    p.key === payment.key
                                      ? applyReceivePaymentMethod(
                                          p,
                                          e.target.value as ReceivePaymentMethod,
                                          registerChequeList,
                                          prev
                                        )
                                      : p
                                  )
                                )
                              }
                              className="text-xs w-36"
                            >
                              <option value="CASH">Cash</option>
                              <option value="CHEQUE">Cheque</option>
                            </Select>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setReceivePayments((prev) => prev.filter((p) => p.key !== payment.key))
                              }
                            >
                              <Trash2 className="w-4 h-4 text-danger" />
                            </Button>
                          </div>
                          {payment.method === 'CASH' ? (
                            <div>
                              <label className="text-3xs text-text-tertiary block mb-1">Amount (Rs.)</label>
                              <Input aria-label="Amount (Rs.)"
                                type="number"
                                min={0}
                                step="0.01"
                                value={payment.amount}
                                onChange={(e) =>
                                  setReceivePayments((prev) =>
                                    prev.map((p) =>
                                      p.key === payment.key ? { ...p, amount: e.target.value } : p
                                    )
                                  )
                                }
                                placeholder="Partial amount OK"
                              />
                            </div>
                          ) : (
                            <div>
                              <label className="text-3xs text-text-tertiary block mb-1">
                                Cheque from register *
                              </label>
                              {registerChequeList.length === 0 ? (
                                <p className="text-2xs text-warning">
                                  No cheques in hand in the register.
                                </p>
                              ) : (
                                <Select aria-label="Customer cheque"
                                  value={payment.incomingChequeId}
                                  onChange={(e) => {
                                    const selected = registerChequeList.find((c) => c.id === e.target.value);
                                    setReceivePayments((prev) =>
                                      prev.map((p) =>
                                        p.key === payment.key
                                          ? {
                                              ...p,
                                              incomingChequeId: e.target.value,
                                              amount: selected ? String(selected.amount) : '',
                                            }
                                          : p
                                      )
                                    );
                                  }}
                                >
                                  <option value="">Select cheque…</option>
                                  {registerChequeList
                                    .filter(
                                      (c) =>
                                        c.id === payment.incomingChequeId ||
                                        !receivePayments.some(
                                          (p) =>
                                            p.key !== payment.key &&
                                            p.method === 'CHEQUE' &&
                                            p.incomingChequeId === c.id
                                        )
                                    )
                                    .map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {formatRegisterChequeLabel(c)}
                                      </option>
                                    ))}
                                </Select>
                              )}
                              {selectedCheque && (
                                <p className="text-2xs text-text-primary mt-2 tabular-nums">
                                  Payment amount:{' '}
                                  <span className="font-semibold">
                                    {formatCurrency(selectedCheque.amount)}
                                  </span>{' '}
                                  <span className="text-text-tertiary">(full cheque value)</span>
                                </p>
                              )}
                              <p className="text-3xs text-text-tertiary mt-1">
                                Passes this register cheque to the supplier (status → Passed).
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="p-5 border-t border-border flex items-center justify-between gap-3 shrink-0 flex-wrap">
                <div className="grid grid-cols-3 gap-4 text-left">
                  <div>
                    <span className="text-2xs text-text-tertiary block">Shipment value</span>
                    <span className="text-sm font-bold text-text-primary tabular-nums">
                      {formatCurrency(receiveModalTotal)}
                    </span>
                  </div>
                  <div>
                    <span className="text-2xs text-text-tertiary block">Paying now</span>
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        paymentExceedsShipment ? 'text-danger' : 'text-success'
                      }`}
                    >
                      {formatCurrency(receivePaymentTotal)}
                    </span>
                  </div>
                  <div>
                    <span className="text-2xs text-text-tertiary block">Balance after receive</span>
                    <span className="text-sm font-bold text-text-primary tabular-nums">
                      {formatCurrency(receiveBalanceDue)}
                    </span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" onClick={() => setReceivePo(null)}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={
                      receivingId === receivePo.id || paymentExceedsShipment || cashExceedsMain
                    }
                  >
                    {receivingId === receivePo.id ? 'Receiving…' : 'Confirm receive'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {showCreateModal && (
        <ModalFrame title="Purchase order" onClose={() => { setShowCreateModal(false); resetCreateForm(); }} className="md:max-w-3xl">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3 md:px-5">
              <h2 className="text-base font-semibold text-text-primary">
                {editingPoId ? 'Edit purchase order' : 'Create purchase order'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  resetCreateForm();
                }}
                className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOrder} className="p-5 space-y-4 overflow-y-auto text-sm">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Supplier *</label>
                  <Select aria-label="Supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Expected delivery date</label>
                  <Input aria-label="Expected delivery date" type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
                </div>
              </div>

              <div>
                <label className="text-2xs text-text-secondary block mb-1">Notes</label>
                <Input aria-label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional shipment notes" />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-2xs text-text-secondary font-medium">Line items *</label>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setLineItems((prev) => [
                        ...prev,
                        defaultLineItem(variants, catalogMaterialTypes),
                      ])
                    }
                  >
                    <Plus className="w-3.5 h-3.5" /> Add line
                  </Button>
                </div>

                {lineItems.map((line, index) => (
                  <div key={index} className="grid grid-cols-12 gap-2 items-end border border-border rounded-sm p-3">
                    <div className="col-span-6 md:col-span-2">
                      <label className="text-3xs text-text-tertiary block mb-1">Type</label>
                      <Select aria-label="Type"
                        value={line.itemType}
                        onChange={(e) => handleLineTypeChange(index, e.target.value as PoItemType)}
                      >
                        <option value="PRODUCT">Product</option>
                        <option value="MATERIAL">Material</option>
                      </Select>
                    </div>
                    {line.itemType === 'MATERIAL' ? (
                      <div className="col-span-12 md:col-span-5 min-w-0">
                        <label className="text-3xs text-text-tertiary block mb-1">Material type</label>
                        <Select aria-label="Material type"
                          value={line.itemId}
                          onChange={(e) => handleLineMaterialTypeChange(index, e.target.value)}
                          required
                        >
                          {catalogMaterialTypes.length === 0 ? (
                            <option value="">No types defined</option>
                          ) : (
                            catalogMaterialTypes.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({t.code})
                              </option>
                            ))
                          )}
                        </Select>
                      </div>
                    ) : (
                      <div className="col-span-12 md:col-span-4 min-w-0">
                        <label className="text-3xs text-text-tertiary block mb-1">Product variant</label>
                        <Select aria-label="Product variant"
                          value={line.itemId}
                          onChange={(e) => handleLineItemChange(index, e.target.value)}
                          required
                        >
                          {variants.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.sku} — {v.product.name} ({v.color}/{v.size})
                            </option>
                          ))}
                        </Select>
                      </div>
                    )}
                    <div className="col-span-4 md:col-span-2">
                      <label className="text-3xs text-text-tertiary block mb-1">Qty</label>
                      <Input aria-label="Qty"
                        type="number"
                        min={1}
                        step={1}
                        inputMode="numeric"
                        value={line.orderedQty}
                        onChange={(e) =>
                          setLineItems((prev) =>
                            prev.map((item, i) =>
                              i === index
                                ? { ...item, orderedQty: sanitizePurchaseQtyInput(e.target.value) }
                                : item
                            )
                          )
                        }
                        required
                      />
                    </div>
                    <div
                      className={`col-span-6 min-w-0 ${
                        line.itemType === 'MATERIAL' ? 'md:col-span-2' : 'md:col-span-3'
                      }`}
                    >
                      <label className="text-3xs text-text-tertiary block mb-1">Unit cost</label>
                      <Input aria-label="Unit cost"
                        type="number"
                        min={0}
                        step="0.01"
                        value={line.unitCost}
                        onChange={(e) =>
                          setLineItems((prev) =>
                            prev.map((item, i) => (i === index ? { ...item, unitCost: e.target.value } : item))
                          )
                        }
                        required
                      />
                    </div>
                    <div className="col-span-2 md:col-span-1 flex justify-end shrink-0">
                      {lineItems.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setLineItems((prev) => prev.filter((_, i) => i !== index))}
                        >
                          <Trash2 className="w-4 h-4 text-danger" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border">
                <div>
                  <span className="text-2xs text-text-tertiary block">Estimated PO total</span>
                  <span className="text-lg font-bold text-text-primary tabular-nums">
                    {formatCurrency(draftTotal)}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setShowCreateModal(false);
                      resetCreateForm();
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting
                      ? 'Saving…'
                      : editingPoId
                      ? 'Save changes'
                      : 'Create PO'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}
