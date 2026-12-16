'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Layers,
  Plus,
  ChevronDown,
  ChevronUp,
  X,
  CheckCircle,
  Tag,
  Building2,
  Wand2,
  Edit,
  Trash2,
  Search,
  Star,
} from 'lucide-react';
import { buildProductSku, uniqueSku } from '@/lib/product-sku';
import { productCatalogImageUrl } from '@/lib/product-catalog-image';
import { variantCatalogPrice, variantWholesalePrice } from '@/lib/variant-catalog-price';
import { formatCurrency } from '@/lib/pricing-engine';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { usePagination } from '@/hooks/use-pagination';
import { ServerSearchBar } from '@/components/ui/ServerSearchBar';
import { ImageUploadField } from '@/components/ui/ImageUploadField';
import { ProductThumb } from '@/components/ui/ProductThumb';

import { toast } from '@/lib/toast';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { ModalFrame } from '@/components/ui/ModalFrame';
interface VariantItem {
  id: string;
  sku: string;
  barcode: string;
  color: string;
  size: string;
  retailPrice: number;
  wholesalePrice: number;
  costPrice: number;
  imageUrl?: string | null;
}


type ProductSourceType = 'MANUFACTURED' | 'PURCHASED';

interface ProductItem {
  id: string;
  name: string;
  description?: string | null;
  basePrice: number;
  wholesaleBasePrice: number;
  defaultVariantId?: string | null;
  imageUrl?: string | null;
  sourceType?: ProductSourceType;
  brand: { id: string; name: string };
  category: { id: string; name: string };
  variants: VariantItem[];
}

interface CategoryOption {
  id: string;
  name: string;
  icon?: string | null;
  description?: string | null;
}

interface BrandOption {
  id: string;
  name: string;
  description?: string | null;
}

interface ProductClientPageProps {
  initialProducts: ProductItem[];
  categories: CategoryOption[];
  brands: BrandOption[];
}

function formatVariantPriceRange(
  variants: VariantItem[],
  getPrice: (v: VariantItem) => number = variantCatalogPrice
): string {
  const prices = variants.map(getPrice);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatCurrency(min) : `${formatCurrency(min)} – ${formatCurrency(max)}`;
}

function productListPrice(
  prod: ProductItem,
  getPrice: (v: VariantItem) => number = variantCatalogPrice
): string {
  if (prod.defaultVariantId) {
    const def = prod.variants.find((v) => v.id === prod.defaultVariantId);
    if (def) return formatCurrency(getPrice(def));
  }
  return formatVariantPriceRange(prod.variants, getPrice);
}

export function ProductClientPage({
  initialProducts,
  categories,
  brands,
}: ProductClientPageProps) {
  const confirmAction = useConfirm();
  const [products, setProducts] = useState<ProductItem[]>(initialProducts);
  const [categoryList, setCategoryList] = useState<CategoryOption[]>(categories);
  const [brandList, setBrandList] = useState<BrandOption[]>(brands);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    if (categoryFilter !== 'ALL') params.set('categoryId', categoryFilter);

    if (!searchQuery.trim() && categoryFilter === 'ALL') {
      setProducts(initialProducts);
      return;
    }

    setIsSearching(true);
    fetch(`/api/products?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setProducts(data.products);
        }
      })
      .finally(() => setIsSearching(false));
  }, [searchQuery, categoryFilter, initialProducts]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedProducts,
  } = usePagination(products, { initialPageSize: 10 });

  const [expandedProductIds, setExpandedProductIds] = useState<string[]>(
    initialProducts.slice(0, 2).map((p) => p.id)
  );

  const [showAddModal, setShowAddModal] = useState(false);
  const [showCategoriesModal, setShowCategoriesModal] = useState(false);
  const [showBrandsModal, setShowBrandsModal] = useState(false);
  const [addVariantProductId, setAddVariantProductId] = useState<string | null>(null);
  const [activeEditVariant, setActiveEditVariant] = useState<{
    productId: string;
    variant: VariantItem;
  } | null>(null);
  const [activeEditProduct, setActiveEditProduct] = useState<ProductItem | null>(null);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingBrandId, setEditingBrandId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [categoryName, setCategoryName] = useState('');
  const [categoryDescription, setCategoryDescription] = useState('');
  const [brandName, setBrandName] = useState('');
  const [brandDescription, setBrandDescription] = useState('');

  const [formName, setFormName] = useState('');
  const [formCategoryId, setFormCategoryId] = useState(categories[0]?.id || '');
  const [formBrandId, setFormBrandId] = useState(brands[0]?.id || '');
  const [formDescription, setFormDescription] = useState('');
  const [formSku, setFormSku] = useState('');
  const [formColor, setFormColor] = useState('');
  const [formSize, setFormSize] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formWholesalePrice, setFormWholesalePrice] = useState('');
  const [formSourceType, setFormSourceType] = useState<ProductSourceType>('MANUFACTURED');
  const [formVariantImageUrl, setFormVariantImageUrl] = useState<string | null>(null);

  const [variantSku, setVariantSku] = useState('');
  const [variantColor, setVariantColor] = useState('');
  const [variantSize, setVariantSize] = useState('');
  const [variantPrice, setVariantPrice] = useState('');
  const [variantWholesalePriceInput, setVariantWholesalePriceInput] = useState('');
  const [variantImageUrl, setVariantImageUrl] = useState<string | null>(null);
  const [formSkuHint, setFormSkuHint] = useState<string | null>(null);
  const [variantSkuHint, setVariantSkuHint] = useState<string | null>(null);

  const [editProductName, setEditProductName] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editBrandId, setEditBrandId] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editSourceType, setEditSourceType] = useState<ProductSourceType>('MANUFACTURED');
  const [editVariantSku, setEditVariantSku] = useState('');
  const [editVariantColor, setEditVariantColor] = useState('');
  const [editVariantSize, setEditVariantSize] = useState('');
  const [editVariantPrice, setEditVariantPrice] = useState('');
  const [editVariantWholesalePrice, setEditVariantWholesalePrice] = useState('');
  const [editVariantImageUrl, setEditVariantImageUrl] = useState<string | null>(null);

  const resetCategoryForm = () => {
    setEditingCategoryId(null);
    setCategoryName('');
    setCategoryDescription('');
  };

  const resetBrandForm = () => {
    setEditingBrandId(null);
    setBrandName('');
    setBrandDescription('');
  };

  const showNotification = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const toggleExpand = (id: string) => {
    setExpandedProductIds((prev) =>
      prev.includes(id) ? prev.filter((pId) => pId !== id) : [...prev, id]
    );
  };

  const resetForm = () => {
    setFormName('');
    setFormCategoryId(categoryList[0]?.id || '');
    setFormBrandId(brandList[0]?.id || '');
    setFormDescription('');
    setFormSku('');
    setFormColor('');
    setFormSize('');
    setFormPrice('');
    setFormWholesalePrice('');
    setFormSourceType('MANUFACTURED');
    setFormVariantImageUrl(null);
    setFormSkuHint(null);
  };

  const handleOpenAddModal = () => {
    resetForm();
    setShowAddModal(true);
  };

  const handleAddProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formCategoryId || !formBrandId) return;

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formName,
          categoryId: formCategoryId,
          brandId: formBrandId,
          description: formDescription,
          sourceType: formSourceType,
          variant: {
            sku: formSku,
            color: formColor,
            size: formSize,
            price: formPrice,
            ...(formSourceType === 'MANUFACTURED' && formWholesalePrice.trim() !== ''
              ? { wholesalePrice: formWholesalePrice }
              : {}),
            imageUrl: formVariantImageUrl,
          },
        }),
      });

      const data = await res.json();
      if (data.success) {
        setProducts((prev) => [...prev, data.product].sort((a, b) => a.name.localeCompare(b.name)));
        setExpandedProductIds((prev) => [...prev, data.product.id]);
        setShowAddModal(false);
        showNotification(
          `Added product "${data.product.name}" (${data.product.variants[0]?.sku}). Manage stock in Product Inventory.`
        );
      } else {
        toast.error(data.error || 'Failed to add product');
      }
    } catch (err: any) {
      toast.error('Error adding product: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEditCategory = (category: CategoryOption) => {
    setEditingCategoryId(category.id);
    setCategoryName(category.name);
    setCategoryDescription(category.description || '');
  };

  const handleCategoryFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryName.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(
        editingCategoryId ? `/api/categories/${editingCategoryId}` : '/api/categories',
        {
          method: editingCategoryId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: categoryName,
            description: categoryDescription,
          }),
        }
      );

      const data = await res.json();
      if (data.success) {
        const category = data.category as CategoryOption;
        setCategoryList((prev) => {
          const exists = prev.some((c) => c.id === category.id);
          const next = exists
            ? prev.map((c) => (c.id === category.id ? category : c))
            : [...prev, category];
          return next.sort((a, b) => a.name.localeCompare(b.name));
        });
        setProducts((prev) =>
          prev.map((p) =>
            p.category.id === category.id ? { ...p, category: { ...p.category, name: category.name } } : p
          )
        );
        const wasEditing = Boolean(editingCategoryId);
        if (!wasEditing) setFormCategoryId(category.id);
        resetCategoryForm();
        showNotification(
          wasEditing ? `Updated category "${category.name}"` : `Added category "${category.name}"`
        );
      } else {
        toast.error(data.error || 'Failed to save category');
      }
    } catch (err: any) {
      toast.error('Error saving category: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCategory = async (category: CategoryOption) => {
    const usageCount = products.filter((p) => p.category.id === category.id).length;
    if (usageCount > 0) {
      toast.error(
        `Cannot delete "${category.name}" — ${usageCount} product(s) use it. Reassign or delete those products first.`
      );
      return;
    }
    if (!await confirmAction({ title: `Delete category "${category.name}"? This cannot be undone.`, tone: 'danger', confirmLabel: 'Delete' })) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/categories/${category.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setCategoryList((prev) => prev.filter((c) => c.id !== category.id));
        if (formCategoryId === category.id) setFormCategoryId('');
        resetCategoryForm();
        showNotification(`Deleted category "${category.name}"`);
      } else {
        toast.error(data.error || 'Failed to delete category');
      }
    } catch (err: any) {
      toast.error('Error deleting category: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetVariantForm = (product?: ProductItem) => {
    const sample = product?.variants[0];
    setVariantSku('');
    setVariantColor('');
    setVariantSize('');
    setVariantPrice(
      sample
        ? String(variantCatalogPrice(sample))
        : product
          ? String(product.basePrice)
          : ''
    );
    setVariantWholesalePriceInput(
      sample
        ? String(variantWholesalePrice(sample))
        : product?.wholesaleBasePrice
          ? String(product.wholesaleBasePrice)
          : ''
    );
    setVariantImageUrl(null);
    setVariantSkuHint(null);
  };

  const handleOpenAddVariant = (product: ProductItem, e: React.MouseEvent) => {
    e.stopPropagation();
    resetVariantForm(product);
    setAddVariantProductId(product.id);
    setExpandedProductIds((prev) => (prev.includes(product.id) ? prev : [...prev, product.id]));
  };

  const handleAddVariantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addVariantProductId || !variantSku.trim() || !variantColor.trim() || !variantSize.trim()) {
      return;
    }

    const targetProduct = products.find((p) => p.id === addVariantProductId);
    const isManufactured = targetProduct?.sourceType !== 'PURCHASED';

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/products/${addVariantProductId}/variants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: variantSku,
          color: variantColor,
          size: variantSize,
          price: variantPrice,
          ...(isManufactured && variantWholesalePriceInput.trim() !== ''
            ? { wholesalePrice: variantWholesalePriceInput }
            : {}),
          imageUrl: variantImageUrl,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setProducts((prev) =>
          prev.map((p) =>
            p.id === addVariantProductId
              ? {
                  ...p,
                  variants: [...p.variants, data.variant].sort((a, b) =>
                    a.sku.localeCompare(b.sku)
                  ),
                }
              : p
          )
        );
        setAddVariantProductId(null);
        showNotification(`Added variant ${data.variant.sku}. Assign stock in Product Inventory.`);
      } else {
        toast.error(data.error || 'Failed to add variant');
      }
    } catch (err: any) {
      toast.error('Error adding variant: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEditBrand = (brand: BrandOption) => {
    setEditingBrandId(brand.id);
    setBrandName(brand.name);
    setBrandDescription(brand.description || '');
  };

  const handleBrandFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(editingBrandId ? `/api/brands/${editingBrandId}` : '/api/brands', {
        method: editingBrandId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: brandName,
          description: brandDescription,
        }),
      });

      const data = await res.json();
      if (data.success) {
        const brand = data.brand as BrandOption;
        setBrandList((prev) => {
          const exists = prev.some((b) => b.id === brand.id);
          const next = exists
            ? prev.map((b) => (b.id === brand.id ? brand : b))
            : [...prev, brand];
          return next.sort((a, b) => a.name.localeCompare(b.name));
        });
        setProducts((prev) =>
          prev.map((p) =>
            p.brand.id === brand.id ? { ...p, brand: { ...p.brand, name: brand.name } } : p
          )
        );
        const wasEditing = Boolean(editingBrandId);
        if (!wasEditing) setFormBrandId(brand.id);
        resetBrandForm();
        showNotification(
          wasEditing ? `Updated brand "${brand.name}"` : `Added brand "${brand.name}"`
        );
      } else {
        toast.error(data.error || 'Failed to save brand');
      }
    } catch (err: any) {
      toast.error('Error saving brand: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteBrand = async (brand: BrandOption) => {
    const usageCount = products.filter((p) => p.brand.id === brand.id).length;
    if (usageCount > 0) {
      toast.error(
        `Cannot delete "${brand.name}" — ${usageCount} product(s) use it. Reassign or delete those products first.`
      );
      return;
    }
    if (!await confirmAction({ title: `Delete brand "${brand.name}"? This cannot be undone.`, tone: 'danger', confirmLabel: 'Delete' })) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/brands/${brand.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setBrandList((prev) => prev.filter((b) => b.id !== brand.id));
        if (formBrandId === brand.id) setFormBrandId('');
        resetBrandForm();
        showNotification(`Deleted brand "${brand.name}"`);
      } else {
        toast.error(data.error || 'Failed to delete brand');
      }
    } catch (err: any) {
      toast.error('Error deleting brand: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEditProduct = (product: ProductItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveEditProduct(product);
    setEditProductName(product.name);
    setEditCategoryId(product.category.id);
    setEditBrandId(product.brand.id);
    setEditDescription(product.description || '');
    setEditSourceType(product.sourceType === 'PURCHASED' ? 'PURCHASED' : 'MANUFACTURED');
  };

  const handleOpenEditVariant = (product: ProductItem, variant: VariantItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveEditVariant({ productId: product.id, variant });
    setEditVariantSku(variant.sku);
    setEditVariantColor(variant.color);
    setEditVariantSize(variant.size);
    setEditVariantPrice(String(variantCatalogPrice(variant)));
    setEditVariantWholesalePrice(String(variantWholesalePrice(variant)));
    setEditVariantImageUrl(variant.imageUrl ?? null);
  };

  const handleEditVariantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEditVariant || !editVariantSku.trim() || !editVariantColor.trim() || !editVariantSize.trim()) {
      return;
    }

    const { productId, variant } = activeEditVariant;
    const targetProduct = products.find((p) => p.id === productId);
    const isManufactured = targetProduct?.sourceType !== 'PURCHASED';

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/products/${productId}/variants/${variant.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: editVariantSku,
          color: editVariantColor,
          size: editVariantSize,
          price: editVariantPrice,
          ...(isManufactured ? { wholesalePrice: editVariantWholesalePrice } : {}),
          imageUrl: editVariantImageUrl,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setProducts((prev) =>
          prev.map((p) => {
            if (p.id !== productId) return p;
            const nextVariants = p.variants
              .map((v) => (v.id === variant.id ? { ...v, ...data.variant } : v))
              .sort((a, b) => a.sku.localeCompare(b.sku));
            return {
              ...p,
              variants: nextVariants,
              basePrice:
                p.defaultVariantId === variant.id
                  ? variantCatalogPrice(data.variant)
                  : p.basePrice,
              wholesaleBasePrice:
                p.defaultVariantId === variant.id
                  ? variantWholesalePrice(data.variant)
                  : p.wholesaleBasePrice,
            };
          })
        );
        setActiveEditVariant(null);
        showNotification(`Updated variant ${data.variant.sku}`);
      } else {
        toast.error(data.error || 'Failed to update variant');
      }
    } catch (err: unknown) {
      toast.error('Error updating variant: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetDefaultVariant = async (
    product: ProductItem,
    variant: VariantItem,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    if (product.defaultVariantId === variant.id) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultVariantId: variant.id }),
      });
      const data = await res.json();
      if (data.success) {
        setProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, ...data.product } : p))
        );
        showNotification(`Default variant set to ${variant.sku}`);
      } else {
        toast.error(data.error || 'Failed to set default variant');
      }
    } catch (err: unknown) {
      toast.error(
        'Error setting default variant: ' +
          (err instanceof Error ? err.message : 'Unknown error')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEditProduct || !editProductName.trim() || !editCategoryId || !editBrandId) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/products/${activeEditProduct.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editProductName,
          categoryId: editCategoryId,
          brandId: editBrandId,
          description: editDescription,
          sourceType: editSourceType,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setProducts((prev) =>
          prev
            .map((p) => (p.id === data.product.id ? data.product : p))
            .sort((a, b) => a.name.localeCompare(b.name))
        );
        setActiveEditProduct(null);
        showNotification(`Updated product "${data.product.name}"`);
      } else {
        toast.error(data.error || 'Failed to update product');
      }
    } catch (err: any) {
      toast.error('Error updating product: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteProduct = async (product: ProductItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (
      !await confirmAction({ title: `Delete product "${product.name}" and all ${product.variants.length} variant(s)? This cannot be undone.`, tone: 'danger', confirmLabel: 'Delete' })
    ) {
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/products/${product.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setProducts((prev) => prev.filter((p) => p.id !== product.id));
        setExpandedProductIds((prev) => prev.filter((id) => id !== product.id));
        if (activeEditProduct?.id === product.id) setActiveEditProduct(null);
        showNotification(`Deleted product "${product.name}"`);
      } else {
        toast.error(data.error || 'Failed to delete product');
      }
    } catch (err: any) {
      toast.error('Error deleting product: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const canAddProduct = categoryList.length > 0 && brandList.length > 0;

  const existingSkus = useMemo(
    () => new Set(products.flatMap((p) => p.variants.map((v) => v.sku.toUpperCase()))),
    [products]
  );

  const variantProduct = addVariantProductId
    ? products.find((p) => p.id === addVariantProductId)
    : null;
  const editVariantProduct = activeEditVariant
    ? products.find((p) => p.id === activeEditVariant.productId)
    : null;

  const skuGenerateHint =
    'Enter brand, product name, color, and size before generating a SKU.';

  const handleGenerateFormSku = () => {
    const brand = brandList.find((b) => b.id === formBrandId);
    if (!brand || !formName.trim() || !formColor.trim() || !formSize.trim()) {
      setFormSkuHint(skuGenerateHint);
      return;
    }
    setFormSkuHint(null);
    const base = buildProductSku({
      brandName: brand.name,
      productName: formName.trim(),
      color: formColor,
      size: formSize,
    });
    setFormSku(uniqueSku(base, existingSkus));
  };

  const handleGenerateVariantSku = () => {
    if (!variantProduct) return;
    if (!variantColor.trim() || !variantSize.trim()) {
      setVariantSkuHint('Enter color and size before generating a SKU.');
      return;
    }
    setVariantSkuHint(null);
    const base = buildProductSku({
      brandName: variantProduct.brand.name,
      productName: variantProduct.name,
      color: variantColor,
      size: variantSize,
    });
    setVariantSku(uniqueSku(base, existingSkus));
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Products & variants"
        subtitle="Define the product catalog — SKUs, pricing, and variants. Manage stock in Product Inventory."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setShowCategoriesModal(true)}>
              <Tag className="w-4 h-4" /> Manage categories
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setShowBrandsModal(true)}>
              <Building2 className="w-4 h-4" /> Manage brands
            </Button>
            <Button size="sm" onClick={handleOpenAddModal} disabled={!canAddProduct}>
              <Plus className="w-4 h-4" /> Add product
            </Button>
          </div>
        }
      />

      {!canAddProduct && (
        <Card className="p-4 border-dashed text-xs text-text-secondary">
          Add at least one category and one brand before creating a product.{' '}
          <button type="button" className="text-accent font-medium hover:underline" onClick={() => setShowCategoriesModal(true)}>
            Manage categories
          </button>
          {' · '}
          <button type="button" className="text-accent font-medium hover:underline" onClick={() => setShowBrandsModal(true)}>
            Manage brands
          </button>
        </Card>
      )}

      {toastMessage && (
        <div className="bg-surface border border-border border-l-[3px] border-l-ok text-text-primary text-xs font-semibold px-4 py-3 rounded-md flex items-center gap-2 [&>svg]:text-ok">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="p-4 border-b border-border space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-text-secondary" />
              <h2 className="font-semibold text-sm text-text-primary">Catalog products</h2>
            </div>
            <span className="text-xs text-text-secondary">{products.length} products found</span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="flex-1">
              <ServerSearchBar
                value={searchQuery}
                onSearch={setSearchQuery}
                isLoading={isSearching}
                placeholder="Search products by name, SKU, barcode, brand..."
              />
            </div>
            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              density="compact"
              aria-label="Category"
              searchPlaceholder="Find category…"
              className="w-auto min-w-44"
            >
              <option value="ALL">All Categories</option>
              {categoryList.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {products.length === 0 ? (
          <div className="p-8 text-center text-xs text-text-tertiary">
            {searchQuery.trim() || categoryFilter !== 'ALL'
              ? `No products found matching your filters.`
              : 'No products yet. Click "Add product" to create your first catalog entry.'}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {paginatedProducts.map((prod) => {
              const isExpanded = expandedProductIds.includes(prod.id);

              return (
                <div key={prod.id}>
                  <div
                    onClick={() => toggleExpand(prod.id)}
                    className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 cursor-pointer hover:bg-surface-hover transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 sm:flex-1">
                      <button type="button" className="-ml-2 inline-flex size-9 items-center justify-center rounded-md text-text-tertiary hover:text-text-primary shrink-0" aria-label="Toggle variants" aria-expanded={isExpanded}>
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                      <ProductThumb
                        categoryName={prod.category.name}
                        imageUrl={productCatalogImageUrl(prod)}
                        alt={prod.name}
                        className="w-10 h-10 rounded-sm shrink-0"
                      />
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-text-primary flex items-center gap-2 flex-wrap">
                          {prod.name}
                          <Badge variant="neutral">{prod.brand.name}</Badge>
                          <Badge variant="neutral">{prod.category.name}</Badge>
                          {prod.sourceType === 'PURCHASED' && (
                            <Badge variant="success">Purchased</Badge>
                          )}
                        </h3>
                        <p className="text-xs text-text-secondary mt-0.5">
                          {prod.category.name} • {prod.variants.length} variants
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 sm:justify-end sm:shrink-0">
                      {prod.variants.length > 0 && (
                        <div className="flex items-center gap-4 text-left sm:text-right text-xs whitespace-nowrap">
                          <div>
                            <span className="text-text-tertiary block text-2xs">
                              {prod.sourceType !== 'PURCHASED'
                                ? prod.defaultVariantId
                                  ? 'Retail (default)'
                                  : 'Retail'
                                : prod.defaultVariantId
                                  ? 'Price (default)'
                                  : 'Price'}
                            </span>
                            <span className="font-medium text-text-primary tabular-nums">
                              {productListPrice(prod)}
                            </span>
                          </div>
                          {prod.sourceType !== 'PURCHASED' && (
                            <div>
                              <span className="text-text-tertiary block text-2xs">
                                {prod.defaultVariantId ? 'Wholesale (default)' : 'Wholesale'}
                              </span>
                              <span className="font-medium text-wholesale tabular-nums">
                                {productListPrice(prod, variantWholesalePrice)}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(e) => handleOpenEditProduct(prod, e)}
                          className="inline-flex size-9 items-center justify-center rounded-md hover:bg-surface-hover text-text-secondary"
                          title="Edit product"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteProduct(prod, e)}
                          disabled={isSubmitting}
                          className="inline-flex size-9 items-center justify-center rounded-md hover:bg-danger-soft text-text-secondary hover:text-danger disabled:opacity-40"
                          title="Delete product"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-3 sm:px-6 pb-4 bg-canvas border-t border-border">
                      <div className="pt-3 pb-1 flex items-center justify-between gap-2">
                        <span className="text-2xs uppercase tracking-wide text-text-tertiary font-medium">
                          Size &amp; color variants
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={(e) => handleOpenAddVariant(prod, e)}
                        >
                          <Plus className="w-3.5 h-3.5" /> Add variant
                        </Button>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="data-table w-full text-xs text-left">
                          <thead className="text-text-secondary">
                            <tr>
                              <th className="py-2 px-3 font-medium w-12" />
                              <th className="py-2 px-3 font-medium">SKU</th>
                              <th className="py-2 px-3 font-medium">Barcode</th>
                              <th className="py-2 px-3 font-medium">Color / size</th>
                              <th className="py-2 px-3 font-medium text-right">
                                {prod.sourceType !== 'PURCHASED' ? 'Retail price' : 'Price'}
                              </th>
                              {prod.sourceType !== 'PURCHASED' && (
                                <th className="py-2 px-3 font-medium text-right">Wholesale price</th>
                              )}
                              <th className="py-2 px-3 font-medium text-center w-16">Default</th>
                              <th className="py-2 px-3 font-medium w-10 text-right" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {prod.variants.map((v) => {
                              const isDefault = prod.defaultVariantId === v.id;
                              return (
                                <tr key={v.id} className="hover:bg-surface-hover">
                                  <td data-cell="hide-mobile" className="py-2 px-3">
                                    <ProductThumb
                                      categoryName={prod.category.name}
                                      imageUrl={v.imageUrl}
                                      alt={v.sku}
                                      className="w-8 h-8 rounded-sm"
                                    />
                                  </td>
                                  <td data-cell="title" className="py-2 px-3 font-mono text-text-primary">
                                    {v.sku}
                                    {isDefault && (
                                      <Badge variant="neutral" className="ml-2 text-3xs">
                                        Default
                                      </Badge>
                                    )}
                                  </td>
                                  <td data-label="Barcode" className="py-2 px-3 font-mono text-text-secondary">{v.barcode}</td>
                                  <td data-label="Color / size" className="py-2 px-3 text-text-primary md:whitespace-nowrap">
                                    {v.color} / {v.size}
                                  </td>
                                  <td data-label={prod.sourceType !== 'PURCHASED' ? 'Retail price' : 'Price'} className="py-2 px-3 text-right tabular-nums font-medium text-text-primary">
                                    {formatCurrency(variantCatalogPrice(v))}
                                  </td>
                                  {prod.sourceType !== 'PURCHASED' && (
                                    <td data-label="Wholesale price" className="py-2 px-3 text-right tabular-nums font-medium text-wholesale">
                                      {formatCurrency(variantWholesalePrice(v))}
                                    </td>
                                  )}
                                  <td data-label="Default" className="py-2 px-3 text-center">
                                    <button
                                      type="button"
                                      onClick={(e) => handleSetDefaultVariant(prod, v, e)}
                                      disabled={isSubmitting || isDefault}
                                      className={`inline-flex size-9 items-center justify-center rounded-md hover:bg-surface-hover ${
                                        isDefault ? 'text-warn-dot' : 'text-text-tertiary'
                                      }`}
                                      title={
                                        isDefault ? 'Default variant' : 'Set as default variant'
                                      }
                                    >
                                      <Star
                                        className="w-3.5 h-3.5"
                                        fill={isDefault ? 'currentColor' : 'none'}
                                      />
                                    </button>
                                  </td>
                                  <td data-label="" data-cell="actions" className="py-2 px-3 text-right">
                                    <button
                                      type="button"
                                      onClick={(e) => handleOpenEditVariant(prod, v, e)}
                                      className="inline-flex size-9 items-center justify-center rounded-md hover:bg-surface-hover text-text-secondary"
                                      title="Edit variant"
                                    >
                                      <Edit className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemLabel="products"
        />
      </Card>

      {showAddModal && (
        <ModalFrame title="Add product" onClose={() => setShowAddModal(false)} className="md:max-w-2xl">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <h2 className="text-sm font-semibold text-text-primary">Add product</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddProductSubmit} className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="text-2xs text-text-secondary block mb-1">Product name *</label>
                  <Input aria-label="Product name"
                    value={formName}
                    onChange={(e) => {
                      setFormName(e.target.value);
                      setFormSkuHint(null);
                    }}
                    placeholder="e.g. AGV K6 S Full Face Helmet"
                    required
                  />
                </div>

                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Category *</label>
                  <div className="flex gap-2">
                    <Select aria-label="Category"
                      value={formCategoryId}
                      onChange={(e) => setFormCategoryId(e.target.value)}
                      required
                      className="flex-1"
                    >
                      {categoryList.length === 0 ? (
                        <option value="">No categories yet</option>
                      ) : (
                        categoryList.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))
                      )}
                    </Select>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="shrink-0 px-2"
                      onClick={() => setShowCategoriesModal(true)}
                      title="Add category"
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Brand *</label>
                  <div className="flex gap-2">
                    <Select aria-label="Brand"
                      value={formBrandId}
                      onChange={(e) => {
                        setFormBrandId(e.target.value);
                        setFormSkuHint(null);
                      }}
                      required
                      className="flex-1"
                    >
                      {brandList.length === 0 ? (
                        <option value="">No brands yet</option>
                      ) : (
                        brandList.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))
                      )}
                    </Select>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="shrink-0 px-2"
                      onClick={() => setShowBrandsModal(true)}
                      title="Add brand"
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="text-2xs text-text-secondary block mb-1">Product type *</label>
                  <Select aria-label="Product type"
                    value={formSourceType}
                    onChange={(e) => setFormSourceType(e.target.value as ProductSourceType)}
                  >
                    <option value="MANUFACTURED">Manufactured in-house</option>
                    <option value="PURCHASED">Purchased / resold</option>
                  </Select>
                  <p className="text-3xs text-text-tertiary mt-1">
                    {formSourceType === 'PURCHASED'
                      ? 'Not used on production lines. Receive stock in Product Inventory (usually retail).'
                      : 'Used on production lines. Receive stock in Product Inventory after manufacturing.'}
                  </p>
                </div>

                <div className="md:col-span-2">
                  <label className="text-2xs text-text-secondary block mb-1">Description</label>
                  <Input aria-label="Description"
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Optional product description"
                  />
                </div>

              </div>

              <div className="border-t border-border pt-4 space-y-3">
                <h3 className="text-xs font-semibold text-text-primary">Initial variant *</h3>
                <p className="text-2xs text-text-tertiary">
                  Every product needs at least one SKU. You can add more variants later.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">SKU *</label>
                    <div className="flex gap-2">
                      <Input aria-label="SKU"
                        className="flex-1 min-w-0"
                        value={formSku}
                        onChange={(e) => setFormSku(e.target.value.toUpperCase())}
                        placeholder="AGV-K6S-BLK-M"
                        required
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="shrink-0"
                        onClick={handleGenerateFormSku}
                        title="Generate SKU from brand, product name, color, and size"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        Generate
                      </Button>
                    </div>
                    {formSkuHint && (
                      <p className="text-3xs text-danger mt-1.5 font-medium">{formSkuHint}</p>
                    )}
                  </div>

                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Color *</label>
                    <Input aria-label="Color"
                      value={formColor}
                      onChange={(e) => {
                        setFormColor(e.target.value);
                        setFormSkuHint(null);
                      }}
                      placeholder="Matte Black"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Size *</label>
                    <Input aria-label="Size"
                      value={formSize}
                      onChange={(e) => {
                        setFormSize(e.target.value);
                        setFormSkuHint(null);
                      }}
                      placeholder="M"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">
                      {formSourceType === 'MANUFACTURED' ? 'Retail price' : 'Price'}
                    </label>
                    <Input
                      type="number"
                      min={0}
                      value={formPrice}
                      onChange={(e) => setFormPrice(e.target.value)}
                      placeholder="120000"
                    />
                  </div>

                  {formSourceType === 'MANUFACTURED' && (
                    <div className="md:col-span-2">
                      <label className="text-2xs text-text-secondary block mb-1">
                        Wholesale price
                      </label>
                      <Input aria-label="Wholesale price"
                        type="number"
                        min={0}
                        value={formWholesalePrice}
                        onChange={(e) => setFormWholesalePrice(e.target.value)}
                        placeholder="Optional — defaults to retail price"
                      />
                    </div>
                  )}

                  <div className="md:col-span-2">
                    <ImageUploadField
                      label="Variant image"
                      hint="Shown in POS and catalog for this SKU. Optional."
                      value={formVariantImageUrl}
                      onChange={setFormVariantImageUrl}
                      disabled={isSubmitting}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-border flex justify-end gap-2">
                <Button variant="ghost" type="button" onClick={() => setShowAddModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting || !canAddProduct}>
                  {isSubmitting ? 'Saving…' : 'Add product'}
                </Button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {addVariantProductId && (
        <ModalFrame title="Add variant" onClose={() => setAddVariantProductId(null)} className="md:max-w-lg">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <h2 className="text-sm font-semibold text-text-primary">Add variant</h2>
              <button
                type="button"
                onClick={() => setAddVariantProductId(null)}
                className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddVariantSubmit} className="p-5 space-y-3">
              <p className="text-2xs text-text-tertiary">
                New SKUs appear in Retail and Wholesale POS after you refresh the page. Stock is managed in Product Inventory.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-2xs text-text-secondary block mb-1">SKU *</label>
                  <div className="flex gap-2">
                    <Input aria-label="SKU"
                      className="flex-1 min-w-0"
                      value={variantSku}
                      onChange={(e) => setVariantSku(e.target.value.toUpperCase())}
                      placeholder="AGV-K6S-RED-L"
                      required
                      autoFocus
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="shrink-0"
                      onClick={handleGenerateVariantSku}
                      title="Generate SKU from brand, product name, color, and size"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Generate
                    </Button>
                  </div>
                  {variantSkuHint && (
                    <p className="text-3xs text-danger mt-1.5 font-medium">{variantSkuHint}</p>
                  )}
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Color *</label>
                  <Input aria-label="Color"
                    value={variantColor}
                    onChange={(e) => {
                      setVariantColor(e.target.value);
                      setVariantSkuHint(null);
                    }}
                    placeholder="Red"
                    required
                  />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Size *</label>
                  <Input aria-label="Size"
                    value={variantSize}
                    onChange={(e) => {
                      setVariantSize(e.target.value);
                      setVariantSkuHint(null);
                    }}
                    placeholder="L"
                    required
                  />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">
                    {variantProduct?.sourceType !== 'PURCHASED' ? 'Retail price' : 'Price'}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={variantPrice}
                    onChange={(e) => setVariantPrice(e.target.value)}
                  />
                </div>
                {variantProduct?.sourceType !== 'PURCHASED' && (
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">
                      Wholesale price
                    </label>
                    <Input aria-label="Wholesale price"
                      type="number"
                      min={0}
                      value={variantWholesalePriceInput}
                      onChange={(e) => setVariantWholesalePriceInput(e.target.value)}
                      placeholder="Defaults to retail price"
                    />
                  </div>
                )}
                <div className="sm:col-span-2">
                  <ImageUploadField
                    label="Variant image"
                    value={variantImageUrl}
                    onChange={setVariantImageUrl}
                    disabled={isSubmitting}
                  />
                </div>
              </div>
              <div className="pt-2 border-t border-border flex justify-end gap-2">
                <Button variant="ghost" type="button" onClick={() => setAddVariantProductId(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving…' : 'Add variant'}
                </Button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {activeEditVariant && (
        <ModalFrame title="Edit variant" onClose={() => setActiveEditVariant(null)} className="md:max-w-lg">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <h2 className="text-sm font-semibold text-text-primary">Edit variant</h2>
              <button
                type="button"
                onClick={() => setActiveEditVariant(null)}
                className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleEditVariantSubmit} className="p-5 space-y-3 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-2xs text-text-secondary block mb-1">SKU *</label>
                  <Input aria-label="SKU"
                    value={editVariantSku}
                    onChange={(e) => setEditVariantSku(e.target.value.toUpperCase())}
                    required
                  />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Color *</label>
                  <Input aria-label="Color"
                    value={editVariantColor}
                    onChange={(e) => setEditVariantColor(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Size *</label>
                  <Input aria-label="Size"
                    value={editVariantSize}
                    onChange={(e) => setEditVariantSize(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">
                    {editVariantProduct?.sourceType !== 'PURCHASED' ? 'Retail price' : 'Price'}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={editVariantPrice}
                    onChange={(e) => setEditVariantPrice(e.target.value)}
                  />
                </div>
                {editVariantProduct?.sourceType !== 'PURCHASED' && (
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">
                      Wholesale price
                    </label>
                    <Input aria-label="Wholesale price"
                      type="number"
                      min={0}
                      value={editVariantWholesalePrice}
                      onChange={(e) => setEditVariantWholesalePrice(e.target.value)}
                      placeholder="Defaults to retail price"
                    />
                  </div>
                )}
                <div className="sm:col-span-2">
                  <ImageUploadField
                    label="Variant image"
                    value={editVariantImageUrl}
                    onChange={setEditVariantImageUrl}
                    disabled={isSubmitting}
                  />
                </div>
              </div>
              <div className="pt-2 border-t border-border flex justify-end gap-2">
                <Button variant="ghost" type="button" onClick={() => setActiveEditVariant(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving…' : 'Save variant'}
                </Button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}

      {showCategoriesModal && (
        <ModalFrame title="Categories" onClose={() => { resetCategoryForm(); setShowCategoriesModal(false); }} className="md:max-w-lg">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-accent" />
                <h2 className="text-sm font-semibold text-text-primary">Categories</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetCategoryForm();
                  setShowCategoriesModal(false);
                }}
                className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 p-4 space-y-4">
              {categoryList.length === 0 ? (
                <p className="text-xs text-text-tertiary text-center py-4">No categories yet. Add one below.</p>
              ) : (
                <div className="border border-border rounded-sm overflow-hidden">
                  <table className="data-table w-full text-left text-xs">
                    <thead className="bg-surface-hover text-text-tertiary text-3xs uppercase">
                      <tr>
                        <th className="px-3 py-2 font-medium">Name</th>
                        <th className="px-3 py-2 font-medium text-right">Products</th>
                        <th className="px-3 py-2 w-20 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {categoryList.map((c) => {
                        const count = products.filter((p) => p.category.id === c.id).length;
                        return (
                          <tr key={c.id} className="hover:bg-surface-hover/50">
                            <td data-label="Name" className="px-3 py-2.5">
                              <div className="font-medium text-text-primary">{c.name}</div>
                              {c.description && (
                                <div className="text-2xs text-text-tertiary line-clamp-1">{c.description}</div>
                              )}
                            </td>
                            <td data-label="Products" className="px-3 py-2.5 text-right tabular-nums text-text-secondary">{count}</td>
                            <td data-label="" data-cell="actions" className="px-3 py-2.5 text-right">
                              <div className="flex items-center justify-end gap-0.5">
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => handleOpenEditCategory(c)}
                                  className="inline-flex size-9 items-center justify-center rounded-md hover:bg-surface-hover text-text-secondary"
                                  title="Edit category"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isSubmitting || count > 0}
                                  onClick={() => handleDeleteCategory(c)}
                                  className="inline-flex size-9 items-center justify-center rounded-md hover:bg-danger-soft text-text-secondary hover:text-danger disabled:opacity-30"
                                  title={count > 0 ? 'Remove products using this category first' : 'Delete category'}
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
                  {editingCategoryId ? (
                    <>
                      <Edit className="w-3.5 h-3.5 text-accent" /> Edit category
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5 text-accent" /> Add category
                    </>
                  )}
                </h3>
                <form onSubmit={handleCategoryFormSubmit} className="space-y-3">
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Category name *</label>
                    <Input aria-label="Category name"
                      value={categoryName}
                      onChange={(e) => setCategoryName(e.target.value)}
                      placeholder="e.g. Helmets"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Description</label>
                    <Input aria-label="Description"
                      value={categoryDescription}
                      onChange={(e) => setCategoryDescription(e.target.value)}
                      placeholder="Optional — used in POS filters"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    {editingCategoryId && (
                      <Button type="button" variant="ghost" onClick={resetCategoryForm} disabled={isSubmitting}>
                        Cancel
                      </Button>
                    )}
                    <Button type="submit" disabled={isSubmitting}>
                      {isSubmitting ? 'Saving…' : editingCategoryId ? 'Save changes' : 'Add category'}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </ModalFrame>
      )}

      {showBrandsModal && (
        <ModalFrame title="Brands" onClose={() => { resetBrandForm(); setShowBrandsModal(false); }} className="md:max-w-lg">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-accent" />
                <h2 className="text-sm font-semibold text-text-primary">Brands</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetBrandForm();
                  setShowBrandsModal(false);
                }}
                className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 p-4 space-y-4">
              {brandList.length === 0 ? (
                <p className="text-xs text-text-tertiary text-center py-4">No brands yet. Add one below.</p>
              ) : (
                <div className="border border-border rounded-sm overflow-hidden">
                  <table className="data-table w-full text-left text-xs">
                    <thead className="bg-surface-hover text-text-tertiary text-3xs uppercase">
                      <tr>
                        <th className="px-3 py-2 font-medium">Name</th>
                        <th className="px-3 py-2 font-medium text-right">Products</th>
                        <th className="px-3 py-2 w-20 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {brandList.map((b) => {
                        const count = products.filter((p) => p.brand.id === b.id).length;
                        return (
                          <tr key={b.id} className="hover:bg-surface-hover/50">
                            <td data-label="Name" className="px-3 py-2.5">
                              <div className="font-medium text-text-primary">{b.name}</div>
                              {b.description && (
                                <div className="text-2xs text-text-tertiary line-clamp-1">{b.description}</div>
                              )}
                            </td>
                            <td data-label="Products" className="px-3 py-2.5 text-right tabular-nums text-text-secondary">{count}</td>
                            <td data-label="" data-cell="actions" className="px-3 py-2.5 text-right">
                              <div className="flex items-center justify-end gap-0.5">
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => handleOpenEditBrand(b)}
                                  className="inline-flex size-9 items-center justify-center rounded-md hover:bg-surface-hover text-text-secondary"
                                  title="Edit brand"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isSubmitting || count > 0}
                                  onClick={() => handleDeleteBrand(b)}
                                  className="inline-flex size-9 items-center justify-center rounded-md hover:bg-danger-soft text-text-secondary hover:text-danger disabled:opacity-30"
                                  title={count > 0 ? 'Remove products using this brand first' : 'Delete brand'}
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
                  {editingBrandId ? (
                    <>
                      <Edit className="w-3.5 h-3.5 text-accent" /> Edit brand
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5 text-accent" /> Add brand
                    </>
                  )}
                </h3>
                <form onSubmit={handleBrandFormSubmit} className="space-y-3">
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Brand name *</label>
                    <Input aria-label="Brand name"
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      placeholder="e.g. AGV"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-2xs text-text-secondary block mb-1">Description</label>
                    <Input aria-label="Description"
                      value={brandDescription}
                      onChange={(e) => setBrandDescription(e.target.value)}
                      placeholder="Optional description"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    {editingBrandId && (
                      <Button type="button" variant="ghost" onClick={resetBrandForm} disabled={isSubmitting}>
                        Cancel
                      </Button>
                    )}
                    <Button type="submit" disabled={isSubmitting}>
                      {isSubmitting ? 'Saving…' : editingBrandId ? 'Save changes' : 'Add brand'}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </ModalFrame>
      )}

      {activeEditProduct && (
        <ModalFrame title="Edit product" onClose={() => setActiveEditProduct(null)} className="md:max-w-lg">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
              <h2 className="text-sm font-semibold text-text-primary">Edit product</h2>
              <button
                type="button"
                onClick={() => setActiveEditProduct(null)}
                className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-text-tertiary hover:bg-surface-hover hover:text-text-primary" aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleEditProductSubmit} className="p-5 space-y-3">
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Product name *</label>
                <Input aria-label="Product name"
                  value={editProductName}
                  onChange={(e) => setEditProductName(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Category *</label>
                  <Select aria-label="Category"
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    required
                  >
                    {categoryList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-2xs text-text-secondary block mb-1">Brand *</label>
                  <Select aria-label="Brand" value={editBrandId} onChange={(e) => setEditBrandId(e.target.value)} required>
                    {brandList.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Product type</label>
                <Select aria-label="Product type"
                  value={editSourceType}
                  onChange={(e) => setEditSourceType(e.target.value as ProductSourceType)}
                >
                  <option value="MANUFACTURED">Manufactured in-house</option>
                  <option value="PURCHASED">Purchased / resold</option>
                </Select>
              </div>
              <div>
                <label className="text-2xs text-text-secondary block mb-1">Description</label>
                <Input aria-label="Description"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <p className="text-3xs text-text-tertiary">
                Prices and images are set per variant — expand the product row or use the edit icon on each variant.
              </p>
              <div className="pt-2 border-t border-border flex justify-end gap-2">
                <Button variant="ghost" type="button" onClick={() => setActiveEditProduct(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving…' : 'Save product'}
                </Button>
              </div>
            </form>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}
