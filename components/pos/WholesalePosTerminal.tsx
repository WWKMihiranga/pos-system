'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Building2, Trash2, Plus, CheckCircle, Layers3, RotateCcw, X } from 'lucide-react';
import { CartItem, PaymentMethod, SalePaymentLine } from '@/types';
import { formatPaymentBreakdown } from '@/lib/sale-payment-lines';
import { productCatalogImageUrl } from '@/lib/product-catalog-image';
import { formatCurrency, calculateWholesaleTierPrice } from '@/lib/pricing-engine';
import { variantWholesalePrice } from '@/lib/variant-catalog-price';
import { VariantSelectorModal } from '@/components/pos/VariantSelectorModal';
import { PaymentModal } from '@/components/pos/PaymentModal';
import { SaleCompleteConfirmationModal } from '@/components/pos/SaleCompleteConfirmationModal';
import type { ReceiptPreviewSale } from '@/components/pos/ReceiptPreview';
import { A4Invoice } from '@/components/print/A4Invoice';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { toast } from '@/lib/toast';
import {
  CartBar,
  CartSurface,
  CategoryChips,
  PosFlash,
  PosSearchField,
  ProductGrid,
  ProductTile,
  QtyStepper,
  useWideTill,
} from '@/components/pos/PosParts';
import type { PosCategoryOption } from '@/lib/pos-catalog';
import { loadPosCart, reconcilePosCartWithCatalog, savePosCart } from '@/lib/pos-cart-storage';

import { AddCustomerModal } from '@/components/pos/AddCustomerModal';
import { CustomerSearchCombobox } from '@/components/pos/CustomerSearchCombobox';
import { recordCashSale, refreshCashDrawerCache } from '@/lib/cash-drawer';

function wholesaleCashPaymentTotals(
  paymentData: {
    paymentMethod: PaymentMethod;
    paidAmount: number;
    paymentLines?: SalePaymentLine[];
  },
  grandTotal: number
) {
  const lines = paymentData.paymentLines ?? [];
  if (lines.length > 0) {
    const cashCollected = lines.reduce(
      (sum, line) => (line.paymentMethod === 'CASH' ? sum + line.amount : sum),
      0
    );
    const nonCashPaid = lines.reduce(
      (sum, line) => (line.paymentMethod !== 'CASH' ? sum + line.amount : sum),
      0
    );
    const cashDueOnBill = Math.min(cashCollected, Math.max(0, grandTotal - nonCashPaid));
    const changeDue = Math.max(0, cashCollected - cashDueOnBill);
    return { cashCollected, cashDueOnBill, changeDue };
  }

  if (paymentData.paymentMethod !== 'CASH') {
    return { cashCollected: 0, cashDueOnBill: 0, changeDue: 0 };
  }

  const cashCollected = paymentData.paidAmount;
  const cashDueOnBill = Math.min(cashCollected, grandTotal);
  const changeDue = Math.max(0, cashCollected - grandTotal);
  return { cashCollected, cashDueOnBill, changeDue };
}

interface ProductItem {
  id: string;
  name: string;
  categoryId: string;
  category: { id: string; name: string };
  brand: { name: string };
  defaultVariantId?: string | null;
  basePrice: number;
  wholesaleBasePrice: number;
  variants: Array<{
    id: string;
    sku: string;
    barcode: string;
    color: string;
    size: string;
    stockQuantity: number;
    retailPrice: number;
    wholesalePrice: number;
    costPrice: number;
    imageUrl?: string | null;
    pricingTiers: Array<{
      minQuantity: number;
      maxQuantity: number | null;
      tierPrice: number;
    }>;
  }>;
}

interface WholesaleCustomerItem {
  id: string;
  name: string;
  businessName?: string | null;
  contactPerson?: string | null;
  phone?: string | null;
  address?: string | null;
  taxId?: string | null;
  creditLimit: number;
  currentBalance: number;
  wholesaleDiscountPercent?: number;
}

interface WholesalePosTerminalProps {
  initialProducts: ProductItem[];
  customers: WholesaleCustomerItem[];
  categories: PosCategoryOption[];
}

export function WholesalePosTerminal({
  initialProducts,
  customers,
  categories: posCategories,
}: WholesalePosTerminalProps) {
  const [products, setProducts] = useState<ProductItem[]>(initialProducts);
  const [customerList, setCustomerList] = useState<WholesaleCustomerItem[]>(customers);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    customers[0]?.id || ''
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const cartLoadedRef = useRef(false);

  const [activeModalProduct, setActiveModalProduct] = useState<ProductItem | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState<boolean>(false);
  const [showAddCustomerModal, setShowAddCustomerModal] = useState<boolean>(false);
  const [lastCompletedSale, setLastCompletedSale] = useState<any | null>(null);
  const [completedSalePreview, setCompletedSalePreview] = useState<ReceiptPreviewSale | null>(null);

  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const isWide = useWideTill();

  const handleCustomerCreated = (newCustomer: WholesaleCustomerItem) => {
    setCustomerList((prev) => [newCustomer, ...prev]);
    setSelectedCustomerId(newCustomer.id);
    setScanMessage(`Added & selected dealer: ${newCustomer.businessName || newCustomer.name}`);
    setTimeout(() => setScanMessage(null), 3000);
  };

  const categoryChips: Array<{ id: string; name: string; icon?: string | null }> = [
    { id: 'ALL', name: 'All' },
    ...posCategories,
  ];

  // Barcode scan or SKU enter submit handler
  const handleBarcodeSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    let matchedProduct: ProductItem | undefined;
    let matchedVariant: ProductItem['variants'][0] | undefined;

    for (const prod of products) {
      const vMatch = prod.variants.find(
        (v) =>
          v.barcode === query ||
          v.sku.toLowerCase() === query.toLowerCase()
      );
      if (vMatch) {
        matchedProduct = prod;
        matchedVariant = vMatch;
        break;
      }
    }

    if (matchedProduct && matchedVariant) {
      if (matchedVariant.stockQuantity <= 0) {
        setScanMessage(`Out of stock: ${matchedProduct.name} (${matchedVariant.color}/${matchedVariant.size})`);
        setTimeout(() => setScanMessage(null), 3000);
        return;
      }

      handleAddToCart({
        productId: matchedProduct.id,
        variantId: matchedVariant.id,
        productName: matchedProduct.name,
        sku: matchedVariant.sku,
        barcode: matchedVariant.barcode,
        color: matchedVariant.color,
        size: matchedVariant.size,
        retailPrice: matchedVariant.retailPrice,
        wholesalePrice: matchedVariant.wholesalePrice,
        costPrice: matchedVariant.costPrice,
        effectiveUnitPrice: variantWholesalePrice(matchedVariant),
        stockQuantity: matchedVariant.stockQuantity,
        quantity: 1,
        discount: 0,
      });

      setScanMessage(`Scanned: ${matchedProduct.name} (${matchedVariant.color}/${matchedVariant.size})`);
      setTimeout(() => setScanMessage(null), 2500);
      setSearchQuery('');
    }
  };

  useEffect(() => {
    if (cartLoadedRef.current) return;
    cartLoadedRef.current = true;
    const variants = products.flatMap((p) => p.variants);
    setCart(reconcilePosCartWithCatalog(loadPosCart('WHOLESALE'), variants));
    setCartHydrated(true);
  }, [products]);

  useEffect(() => {
    if (!cartHydrated) return;
    savePosCart('WHOLESALE', cart);
  }, [cart, cartHydrated]);

  const activeCustomer = customerList.find((c) => c.id === selectedCustomerId) || customerList[0];
  const customerDiscountPercent = Math.min(
    100,
    Math.max(0, activeCustomer?.wholesaleDiscountPercent ?? 0)
  );
  const availableCredit = activeCustomer
    ? Math.max(0, activeCustomer.creditLimit - activeCustomer.currentBalance)
    : 0;

  // Filter products by category and search
  const filteredProducts = products.filter((p) => {
    const matchesCategory =
      selectedCategory === 'ALL' || p.categoryId === selectedCategory;
    const matchesSearch =
      !searchQuery ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.brand.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.variants.some(
        (v) =>
          v.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
          v.barcode.includes(searchQuery)
      );
    return matchesCategory && matchesSearch;
  });

  // Recalculate tier prices for item
  const getItemWithTierPrice = (item: CartItem, newQty: number): CartItem => {
    const prod = products.find((p) => p.id === item.productId);
    const variant = prod?.variants.find((v) => v.id === item.variantId);
    if (!variant) return { ...item, quantity: newQty };

    const tierEval = calculateWholesaleTierPrice(
      variantWholesalePrice(variant),
      newQty,
      variant.pricingTiers
    );

    return {
      ...item,
      quantity: newQty,
      effectiveUnitPrice: tierEval.effectivePrice,
      appliedTier: tierEval.appliedTier || undefined,
    };
  };

  // Add item to cart
  const handleAddToCart = (itemToAdd: CartItem) => {
    setCart((prev) => {
      const existingIdx = prev.findIndex((i) => i.variantId === itemToAdd.variantId);
      if (existingIdx >= 0) {
        const updated = [...prev];
        const newQty = updated[existingIdx].quantity + itemToAdd.quantity;
        const boundedQty = Math.min(itemToAdd.stockQuantity, newQty);
        updated[existingIdx] = getItemWithTierPrice(updated[existingIdx], boundedQty);
        return updated;
      }
      return [...prev, getItemWithTierPrice(itemToAdd, itemToAdd.quantity)];
    });
  };

  // Update item quantity with automatic volume tier repricing!
  const updateQuantity = (variantId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.variantId === variantId) {
            const newQty = item.quantity + delta;
            if (newQty <= 0) return null;
            const boundedQty = Math.min(item.stockQuantity, newQty);
            return getItemWithTierPrice(item, boundedQty);
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  // Manual price override for dealer negotiation
  const updateManualUnitPrice = (variantId: string, newUnitPrice: number) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.variantId === variantId) {
          return { ...item, effectiveUnitPrice: newUnitPrice };
        }
        return item;
      })
    );
  };

  // Remove item
  const removeItem = (variantId: string) => {
    setCart((prev) => prev.filter((i) => i.variantId !== variantId));
  };

  const subtotal = cart.reduce((acc, item) => acc + item.effectiveUnitPrice * item.quantity, 0);
  const cartDiscount = subtotal * (customerDiscountPercent / 100);
  const grandTotal = Math.max(0, subtotal - cartDiscount);
  const totalQuantity = cart.reduce((a, b) => a + b.quantity, 0);
  const exceedsCredit = activeCustomer && grandTotal > availableCredit;

  // Complete Wholesale Order
  const handleCompleteSale = async (paymentData: {
    paymentMethod: PaymentMethod;
    paidAmount: number;
    balanceDue: number;
    dueDate?: string;
    notes?: string;
    paymentLines?: SalePaymentLine[];
    chequeNumber?: string;
    chequeBankAccountId?: string;
    chequeDate?: string;
  }) => {
    if (!activeCustomer?.id) {
      toast.blocking('Select a wholesale dealer before completing the sale.');
      return;
    }

    const proposedInvoiceNumber = `INV-WHS-${Date.now().toString().slice(-6)}`;
    // The server may save a different number if this one is taken; print what it saved.
    let invoiceNumber = proposedInvoiceNumber;
    let cashRecorded = false;
    let savedCreatedAt = new Date();

    const { cashDueOnBill, changeDue } = wholesaleCashPaymentTotals(paymentData, grandTotal);
    // Change is topped up from Main Cash on the server, inside the same save as the sale.

    const saleNotes = [
      paymentData.notes?.trim(),
      paymentData.chequeNumber
        ? `Cheque #${paymentData.chequeNumber}${paymentData.chequeDate ? ` dated ${paymentData.chequeDate}` : ''}`
        : null,
    ]
      .filter(Boolean)
      .join(' · ');

    try {
      const res = await fetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceNumber: proposedInvoiceNumber,
          saleType: 'WHOLESALE',
          cashToTray: cashDueOnBill > 0 ? cashDueOnBill : 0,
          changeDue: changeDue > 0 ? changeDue : 0,
          customerId: activeCustomer.id,
          subtotal,
          discountAmount: cartDiscount,
          taxAmount: 0,
          grandTotal,
          paidAmount: paymentData.paidAmount,
          balanceDue: paymentData.balanceDue,
          paymentMethod: paymentData.paymentMethod,
          paymentLines: paymentData.paymentLines,
          dueDate: paymentData.dueDate,
          notes: saleNotes || undefined,
          chequeNumber: paymentData.chequeNumber,
          chequeBankAccountId: paymentData.chequeBankAccountId,
          chequeDate: paymentData.chequeDate,
          items: cart.map((i) => ({
            variantId: i.variantId,
            quantity: i.quantity,
            unitPrice: i.effectiveUnitPrice,
            costPrice: i.costPrice,
            discount: i.discount || 0,
            totalPrice: i.effectiveUnitPrice * i.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to record sale');
      }
      if (data.sale?.createdAt) {
        savedCreatedAt = new Date(data.sale.createdAt);
      }
      if (data.sale?.invoiceNumber) invoiceNumber = data.sale.invoiceNumber;
      cashRecorded = data.cashRecorded === true;
    } catch (err: any) {
      toast.blocking(err.message || 'Could not save sale to the ledger. Please try again.');
      return;
    }

    setProducts((prevProds) =>
      prevProds.map((prod) => ({
        ...prod,
        variants: prod.variants.map((v) => {
          const cartItem = cart.find((ci) => ci.variantId === v.id);
          if (cartItem) {
            return { ...v, stockQuantity: Math.max(0, v.stockQuantity - cartItem.quantity) };
          }
          return v;
        }),
      }))
    );

    const saleRecord = {
      invoiceNumber,
      saleType: 'WHOLESALE',
      createdAt: savedCreatedAt,
      dueDate: paymentData.dueDate ? new Date(paymentData.dueDate) : null,
      customer: activeCustomer,
      items: cart.map((i) => ({
        productName: i.productName,
        sku: i.sku,
        color: i.color,
        size: i.size,
        quantity: i.quantity,
        unitPrice: i.effectiveUnitPrice,
        discount: i.discount || 0,
        totalPrice: i.effectiveUnitPrice * i.quantity,
      })),
      subtotal,
      discountAmount: cartDiscount,
      taxAmount: 0,
      grandTotal,
      paidAmount: paymentData.paidAmount,
      balanceDue: paymentData.balanceDue,
      paymentMethod: paymentData.paymentMethod,
      notes: paymentData.notes,
      paymentBreakdown: paymentData.paymentLines?.length
        ? formatPaymentBreakdown(paymentData.paymentLines)
        : undefined,
    };

    if (cashRecorded) {
      // Cash was credited to the wholesale tray together with the sale; just refresh the display.
      refreshCashDrawerCache().catch(() => undefined);
    } else if (cashDueOnBill > 0) {
      try {
        await recordCashSale(
          cashDueOnBill,
          'WHOLESALE',
          `Wholesale Invoice #${saleRecord.invoiceNumber}`
        );
      } catch (err) {
        console.error('Failed to record cash sale in drawer', err);
        toast.blocking(
          err instanceof Error
            ? err.message
            : 'Sale saved but wholesale cash drawer was not updated. Check Main Cash / wholesale tray.'
        );
      }
    }

    setLastCompletedSale(saleRecord);
    setCompletedSalePreview(saleRecord);
    setShowPaymentModal(false);
    setCart([]);
  };

  const openPayment = () => {
    setCartOpen(false);
    setShowPaymentModal(true);
  };

  const orderPanel = (
    <>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Building2 aria-hidden className="size-5 text-wholesale" />
          <h2 className="font-display text-lg font-semibold tracking-wide text-ink">Order</h2>
          <span className="rounded-full bg-chrome-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-text-secondary">
            {totalQuantity} units
          </span>
        </div>
        <div className="flex items-center gap-1">
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="flex h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-text-secondary transition-colors hover:bg-chrome-100 hover:text-text-primary"
            >
              <Trash2 aria-hidden className="size-4 text-danger" /> Clear
            </button>
          )}
          {!isWide && (
            <button
              type="button"
              onClick={() => setCartOpen(false)}
              aria-label="Close order"
              className="flex size-10 items-center justify-center rounded-md text-text-secondary hover:bg-chrome-100"
            >
              <X aria-hidden className="size-5" />
            </button>
          )}
        </div>
      </div>

      {activeCustomer && (
        <p className="shrink-0 truncate border-b border-border bg-wholesale-soft/50 px-4 py-2 text-xs font-semibold text-text-primary">
          {activeCustomer.businessName || activeCustomer.name}
        </p>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
        {cart.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="Order is empty"
            description="Search or select a product to apply volume pricing."
          />
        ) : (
          <ul className="space-y-2">
            {cart.map((item) => {
              const lineTotal = item.effectiveUnitPrice * item.quantity;
              const hasTierApplied = !!item.appliedTier;
              return (
                <li key={item.variantId} className="space-y-2.5 rounded-lg border border-border bg-surface p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-text-primary">{item.productName}</p>
                      <p className="mt-0.5 truncate text-xs text-text-secondary">
                        {item.color} / {item.size} • <span className="font-mono">{item.sku}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.variantId)}
                      aria-label={`Remove ${item.productName}`}
                      className="-mt-1 -mr-1 flex size-10 shrink-0 items-center justify-center rounded-md text-chrome-500 transition-colors hover:bg-chrome-100 hover:text-danger"
                    >
                      <Trash2 aria-hidden className="size-4.5" />
                    </button>
                  </div>

                  {hasTierApplied && (
                    <div className="flex items-center justify-between gap-2 rounded-md border border-warn-border bg-surface px-2.5 py-1.5 text-xs font-medium text-text-primary">
                      <span className="flex items-center gap-1.5">
                        <Layers3 aria-hidden className="size-3.5 text-warn" /> Volume tier applied
                      </span>
                      <span className="tabular-nums">
                        {item.appliedTier?.minQuantity}+ @ {formatCurrency(item.effectiveUnitPrice)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <QtyStepper
                      value={item.quantity}
                      label={item.productName}
                      onDecrement={() => updateQuantity(item.variantId, -1)}
                      onIncrement={() => updateQuantity(item.variantId, 1)}
                      canIncrement={item.quantity < item.stockQuantity}
                    />
                    <div className="min-w-0 text-right">
                      <label className="flex items-center justify-end gap-1.5">
                        <span className="text-2xs text-text-tertiary">Unit</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          value={item.effectiveUnitPrice}
                          onChange={(e) =>
                            updateManualUnitPrice(item.variantId, parseFloat(e.target.value) || 0)
                          }
                          aria-label={`Unit price for ${item.productName}`}
                          className="h-10 w-28 rounded-md border border-border-strong bg-surface px-2 text-right text-sm font-medium tabular-nums text-text-primary outline-none focus:border-ink focus:ring-3 focus:ring-ink/10"
                        />
                      </label>
                      <p className="mt-1 text-sm font-bold tabular-nums text-ink">{formatCurrency(lineTotal)}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="shrink-0 space-y-3 border-t border-border bg-chrome-50/60 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between text-text-secondary">
            <dt>Subtotal</dt>
            <dd className="tabular-nums text-text-primary">{formatCurrency(subtotal)}</dd>
          </div>
          <div className="flex items-center justify-between text-text-secondary">
            <dt className="flex items-center gap-1.5">
              Dealer discount
              <span className="rounded-sm border border-warn-border bg-surface px-1.5 text-2xs font-semibold tabular-nums text-text-primary">
                {customerDiscountPercent}%
              </span>
            </dt>
            <dd className="font-semibold tabular-nums text-text-primary">-{formatCurrency(cartDiscount)}</dd>
          </div>
          <div className="flex items-baseline justify-between border-t border-border pt-2.5">
            <dt className="text-base font-semibold text-text-primary">Total</dt>
            <dd className="font-display text-2xl font-bold tracking-wide tabular-nums text-ink">
              {formatCurrency(grandTotal)}
            </dd>
          </div>
        </dl>
        <Button onClick={openPayment} disabled={cart.length === 0} size="xl" className="w-full">
          <CheckCircle aria-hidden className="size-5 text-chrome-300" />
          Process invoice
        </Button>
      </div>
    </>
  );

  return (
    <div className="flex h-full min-h-0 select-none flex-col lg:flex-row lg:gap-4 lg:p-4">
      <section
        aria-label="Products"
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface lg:rounded-lg lg:border lg:border-border"
      >
        <div className="shrink-0 space-y-2.5 border-b border-border p-3 sm:p-4">
          {/* Dealer */}
          <div>
            <span className="mb-1 block text-xs font-medium text-text-secondary">Business account</span>
            <div className="flex flex-wrap items-center gap-2">
              <CustomerSearchCombobox
                customers={customerList}
                selectedCustomerId={selectedCustomerId}
                onSelectCustomer={(c) => {
                  if (!customerList.some((existing) => existing.id === c.id)) {
                    setCustomerList((prev) => [c, ...prev]);
                  }
                  setSelectedCustomerId(c.id);
                }}
                className="min-w-0 flex-1 basis-60"
              />
              <div className="flex gap-2 max-sm:w-full">
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setShowAddCustomerModal(true)}
                  title="Add new wholesale dealer account"
                  className="max-sm:flex-1"
                >
                  <Plus aria-hidden className="size-4 text-wholesale" />
                  Add Dealer
                </Button>
                <Link
                  href="/sales/returns"
                  title="Process returns & refunds for wholesale orders"
                  className="flex h-11 items-center justify-center gap-2 rounded-md border border-border-strong bg-surface px-4 text-sm font-medium whitespace-nowrap text-text-primary transition-colors hover:bg-chrome-50 max-sm:flex-1 max-sm:px-2.5 pointer-coarse:h-12"
                >
                  <RotateCcw aria-hidden className="size-4 text-chrome-500 max-[380px]:hidden" />
                  <span>Returns &amp; Refunds</span>
                </Link>
              </div>
            </div>
          </div>

          <PosSearchField
            value={searchQuery}
            onChange={setSearchQuery}
            onSubmit={handleBarcodeSubmit}
            placeholder="Search wholesale products, brand, or SKU..."
          />
          <PosFlash message={scanMessage} />
          <CategoryChips chips={categoryChips} selected={selectedCategory} onSelect={setSelectedCategory} />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-canvas p-3 sm:p-4">
          <ProductGrid empty={filteredProducts.length === 0}>
            {filteredProducts.map((product) => {
              const totalStock = product.variants.reduce((acc, v) => acc + v.stockQuantity, 0);
              const hasTiers = product.variants.some((v) => v.pricingTiers.length > 0);
              const wholesalePrices = product.variants.map((v) => variantWholesalePrice(v));
              const minWholesale = wholesalePrices.length > 0 ? Math.min(...wholesalePrices) : 0;
              const maxWholesale = wholesalePrices.length > 0 ? Math.max(...wholesalePrices) : 0;
              const wholesalePriceLabel =
                minWholesale === maxWholesale
                  ? formatCurrency(minWholesale)
                  : // Non-breaking spaces keep each price whole, so a narrow tile breaks at the dash.
                    `${formatCurrency(minWholesale).replace(/ /g, '\u00a0')} – ${formatCurrency(maxWholesale).replace(/ /g, '\u00a0')}`;
              return (
                <ProductTile
                  key={product.id}
                  name={product.name}
                  meta={`${product.brand.name} • ${product.category.name}`}
                  categoryName={product.category.name}
                  imageUrl={productCatalogImageUrl(product)}
                  priceLabel={wholesalePriceLabel}
                  stockLabel={`${totalStock} available`}
                  stockTone={totalStock === 0 ? 'out' : totalStock < 10 ? 'low' : 'ok'}
                  flag={
                    hasTiers ? (
                      <span className="flex items-center gap-1 rounded-full bg-ink px-2 py-0.5 text-2xs font-semibold text-white">
                        <Layers3 aria-hidden className="size-3 text-warn-dot" /> Tiers
                      </span>
                    ) : undefined
                  }
                  actionLabel="Order"
                  onClick={() => setActiveModalProduct(product)}
                />
              );
            })}
          </ProductGrid>
        </div>
      </section>

      <CartSurface
        isWide={isWide}
        open={cartOpen}
        onOpenChange={setCartOpen}
        title="Order"
        widthClass="w-[24rem] xl:w-[26rem]"
        bar={
          <CartBar
            count={totalQuantity}
            countLabel={totalQuantity === 1 ? 'unit' : 'units'}
            total={grandTotal}
            onOpen={() => setCartOpen(true)}
            onCheckout={openPayment}
            checkoutLabel="Invoice"
          />
        }
      >
        {orderPanel}
      </CartSurface>

      {/* Add Customer / Dealer Modal */}
      {showAddCustomerModal && (
        <AddCustomerModal
          onClose={() => setShowAddCustomerModal(false)}
          onCustomerCreated={handleCustomerCreated}
        />
      )}

      {/* Variant Selector Modal */}
      {activeModalProduct && (
        <VariantSelectorModal
          product={activeModalProduct}
          mode="WHOLESALE"
          onClose={() => setActiveModalProduct(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      {/* Payment & Credit Modal */}
      {showPaymentModal && (
        <PaymentModal
          mode="WHOLESALE"
          grandTotal={grandTotal}
          customerName={activeCustomer?.businessName || activeCustomer?.name}
          onClose={() => setShowPaymentModal(false)}
          onCompleteSale={handleCompleteSale}
        />
      )}

      {/* Hidden A4 Printable Invoice Layout */}
      {completedSalePreview && (
        <SaleCompleteConfirmationModal
          mode="WHOLESALE"
          sale={completedSalePreview}
          onClose={() => {
            setCompletedSalePreview(null);
            setLastCompletedSale(null);
          }}
        />
      )}

      {lastCompletedSale && !completedSalePreview && (
        <A4Invoice sale={lastCompletedSale} />
      )}
    </div>
  );
}
