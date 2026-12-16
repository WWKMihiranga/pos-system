'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Building2,
  Trash2,
  Plus,
  Minus,
  CheckCircle,
  AlertTriangle,
  Sparkles,
  Search,
  LayoutGrid,
  Tag,
  RotateCcw,
} from 'lucide-react';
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
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Input';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProductThumb } from '@/components/ui/ProductThumb';
import { cn } from '@/lib/utils';
import type { PosCategoryOption } from '@/lib/pos-catalog';
import { loadPosCart, reconcilePosCartWithCatalog, savePosCart } from '@/lib/pos-cart-storage';

import { AddCustomerModal } from '@/components/pos/AddCustomerModal';
import { CustomerSearchCombobox } from '@/components/pos/CustomerSearchCombobox';
import { fundPosChangeFromMainIfNeeded, recordCashSale } from '@/lib/cash-drawer';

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
      alert('Select a wholesale dealer before completing the sale.');
      return;
    }

    const invoiceNumber = `INV-WHS-${Date.now().toString().slice(-6)}`;
    let savedCreatedAt = new Date();

    const { cashDueOnBill, changeDue } = wholesaleCashPaymentTotals(paymentData, grandTotal);
    if (changeDue > 0) {
      const fund = await fundPosChangeFromMainIfNeeded(
        'WHOLESALE',
        changeDue,
        `Change for wholesale invoice #${invoiceNumber}`
      );
      if (!fund.success) {
        alert(fund.error);
        return;
      }
    }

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
          invoiceNumber,
          saleType: 'WHOLESALE',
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
    } catch (err: any) {
      alert(err.message || 'Could not save sale to the ledger. Please try again.');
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

    if (cashDueOnBill > 0) {
      try {
        await recordCashSale(
          cashDueOnBill,
          'WHOLESALE',
          `Wholesale Invoice #${saleRecord.invoiceNumber}`
        );
      } catch (err) {
        console.error('Failed to record cash sale in drawer', err);
        alert(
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

  return (
    <div className="h-full p-4 flex flex-col lg:flex-row gap-4 select-none">
      {/* LEFT COLUMN: Catalog */}
      <div className="flex-1 flex flex-col min-w-0 bg-surface border border-border rounded-md overflow-hidden">
        {/* Customer Select, Search & Category Filter */}
        <div className="p-3 border-b border-border space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[260px]">
              <Building2 className="w-4 h-4 text-text-secondary shrink-0" />
              <div className="flex-1">
                <label className="text-2xs text-text-secondary block mb-0.5">
                  Business account
                </label>
                <div className="flex items-center gap-1.5">
                  <CustomerSearchCombobox
                    customers={customerList}
                    selectedCustomerId={selectedCustomerId}
                    onSelectCustomer={(c) => {
                      if (!customerList.some((existing) => existing.id === c.id)) {
                        setCustomerList((prev) => [c, ...prev]);
                      }
                      setSelectedCustomerId(c.id);
                    }}
                    className="flex-1 min-w-[240px]"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowAddCustomerModal(true)}
                    className="py-1.5 text-xs shrink-0"
                    title="Add new wholesale dealer account"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Dealer
                  </Button>
                  <Link
                    href="/sales/returns"
                    className="flex items-center gap-1 bg-surface border border-border px-2.5 py-1.5 rounded-sm hover:border-accent hover:bg-surface-hover text-xs font-medium text-text-secondary hover:text-text-primary transition-colors shrink-0"
                    title="Process returns & refunds for wholesale orders"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-accent" />
                    <span>Returns &amp; Refunds</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <form onSubmit={handleBarcodeSubmit} className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search wholesale products, brand, or SKU..."
              className="w-full bg-surface border border-border pl-9 pr-3 py-2.5 rounded-sm text-sm text-text-primary placeholder:text-text-tertiary outline-none transition-colors focus:border-accent focus:ring-1 focus:ring-accent"
            />
          </form>

          {scanMessage && (
            <div className="bg-success-soft border border-success-soft-border text-success text-xs font-semibold px-3 py-2 rounded-sm flex items-center gap-2 animate-fadeIn">
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{scanMessage}</span>
            </div>
          )}

          {/* Category Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {categoryChips.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={cn(
                    'px-3 py-1.5 rounded-sm text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors border',
                    isSelected
                      ? 'bg-accent text-white border-accent'
                      : 'bg-surface text-text-secondary border-border hover:border-text-tertiary hover:text-text-primary'
                  )}
                >
                  {cat.id === 'ALL' ? (
                    <LayoutGrid className="w-3.5 h-3.5" />
                  ) : (
                    <Tag className="w-3.5 h-3.5" />
                  )}
                  {cat.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Cards Grid */}
        <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 content-start">
          {filteredProducts.map((product) => {
            const totalStock = product.variants.reduce((acc, v) => acc + v.stockQuantity, 0);
            const hasTiers = product.variants.some((v) => v.pricingTiers.length > 0);
            const wholesalePrices = product.variants.map((v) => variantWholesalePrice(v));
            const minWholesale = wholesalePrices.length > 0 ? Math.min(...wholesalePrices) : 0;
            const maxWholesale = wholesalePrices.length > 0 ? Math.max(...wholesalePrices) : 0;
            const wholesalePriceLabel =
              minWholesale === maxWholesale
                ? formatCurrency(minWholesale)
                : `${formatCurrency(minWholesale)} – ${formatCurrency(maxWholesale)}`;

            return (
              <button
                key={product.id}
                onClick={() => setActiveModalProduct(product)}
                className="text-left border border-border rounded-md p-2.5 flex flex-col justify-between hover:border-accent transition-colors bg-surface h-fit"
              >
                <div>
                  <div className="flex items-center justify-between mb-2 gap-1">
                    <Badge variant="neutral" className="truncate">
                      {product.brand.name} • {product.category.name}
                    </Badge>
                    {hasTiers && (
                      <Badge variant="warning">
                        <Sparkles className="w-3 h-3" /> Tiers
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <ProductThumb
                      categoryName={product.category.name}
                      imageUrl={productCatalogImageUrl(product)}
                      alt={product.name}
                      className="w-10 h-10 rounded-sm shrink-0"
                      iconClassName="w-5 h-5"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-medium text-xs text-text-primary line-clamp-1 leading-snug">
                        {product.name}
                      </h3>
                      <p className="text-2xs text-text-secondary mt-0.5">
                        {product.variants.length} variant{product.variants.length > 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-2.5 pt-2 border-t border-border flex items-center justify-between gap-2 text-xs">
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-semibold text-text-primary tabular-nums truncate">
                      {wholesalePriceLabel}
                    </span>
                    <span
                      className={cn(
                        'font-medium tabular-nums text-2xs',
                        totalStock < 10 ? 'text-accent' : 'text-success'
                      )}
                    >
                      {totalStock} available
                    </span>
                  </div>
                  <span className="flex items-center gap-1 text-accent font-medium shrink-0">
                    <Plus className="w-3.5 h-3.5" /> Order
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* RIGHT COLUMN: Wholesale Order Cart & Tier Evaluator */}
      <div className="w-full lg:w-[380px] bg-surface border border-border rounded-md flex flex-col select-none shrink-0 overflow-hidden">
        {/* Cart Header */}
        <div className="p-3 border-b border-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-text-secondary" />
            <h2 className="font-semibold text-sm text-text-primary">Order</h2>
            <Badge variant="neutral">{totalQuantity} units</Badge>
          </div>
          {cart.length > 0 && (
            <button
              onClick={() => setCart([])}
              className="text-xs text-danger hover:underline flex items-center gap-1 font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>

        {/* Cart Items List with Volume Tier Badges */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {cart.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="Order is empty"
              description="Search or select a product to apply volume pricing."
            />
          ) : (
            cart.map((item) => {
              const lineTotal = item.effectiveUnitPrice * item.quantity;
              const hasTierApplied = !!item.appliedTier;

              return (
                <div
                  key={item.variantId}
                  className="border border-border rounded-sm p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="font-medium text-xs text-text-primary leading-snug truncate">
                        {item.productName}
                      </h4>
                      <p className="text-2xs text-text-secondary mt-0.5">
                        {item.color} / {item.size} • <span className="font-mono">{item.sku}</span>
                      </p>
                    </div>
                    <button
                      onClick={() => removeItem(item.variantId)}
                      className="text-text-tertiary hover:text-danger p-0.5 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Volume Tier Badge */}
                  {hasTierApplied && (
                    <Badge variant="warning" className="w-full justify-between">
                      <span className="flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> Volume tier applied
                      </span>
                      <span className="tabular-nums">
                        {item.appliedTier?.minQuantity}+ @ {formatCurrency(item.effectiveUnitPrice)}
                      </span>
                    </Badge>
                  )}

                  {/* Quantity & Negotiated Unit Price */}
                  <div className="flex items-center justify-between pt-0.5">
                    <div className="flex items-center gap-1 bg-surface-hover p-0.5 rounded-sm border border-border">
                      <button
                        onClick={() => updateQuantity(item.variantId, -1)}
                        className="w-6 h-6 rounded-sm hover:bg-surface flex items-center justify-center text-text-secondary"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-7 text-center text-xs font-medium text-text-primary tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateQuantity(item.variantId, 1)}
                        className="w-6 h-6 rounded-sm hover:bg-surface flex items-center justify-center text-text-secondary"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <span className="text-3xs text-text-tertiary">Unit</span>
                        <input
                          type="number"
                          value={item.effectiveUnitPrice}
                          onChange={(e) =>
                            updateManualUnitPrice(item.variantId, parseFloat(e.target.value) || 0)
                          }
                          className="w-20 text-right bg-canvas border border-border text-xs font-medium text-text-primary rounded-sm px-1.5 py-0.5 tabular-nums outline-none focus:border-accent"
                        />
                      </div>
                      <div className="text-xs font-semibold text-text-primary mt-1 tabular-nums">
                        {formatCurrency(lineTotal)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Cart Summary Footer */}
        <div className="p-3 border-t border-border space-y-2.5 shrink-0">
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-text-secondary">
              <span>Subtotal</span>
              <span className="text-text-primary tabular-nums">{formatCurrency(subtotal)}</span>
            </div>

            <div className="flex justify-between items-center text-text-secondary">
              <span className="flex items-center gap-1.5">
                Dealer discount
                <Badge variant="warning" className="text-3xs px-1 py-0.2">
                  {customerDiscountPercent}%
                </Badge>
              </span>
              <span className="font-semibold text-accent tabular-nums">
                -{formatCurrency(cartDiscount)}
              </span>
            </div>

            <div className="flex justify-between items-baseline text-sm font-semibold text-text-primary pt-2 border-t border-border">
              <span>Total</span>
              <span className="text-accent text-lg tabular-nums">
                {formatCurrency(grandTotal)}
              </span>
            </div>
          </div>

          <Button
            onClick={() => setShowPaymentModal(true)}
            disabled={cart.length === 0}
            size="lg"
            className="w-full"
          >
            <CheckCircle className="w-4 h-4" />
            Process invoice
          </Button>
        </div>
      </div>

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
