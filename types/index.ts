export type UserRole = 'SUPER_ADMIN' | 'MANAGER' | 'CASHIER' | 'WHOLESALE_STAFF';

export type CustomerType = 'RETAIL' | 'WHOLESALE';

export type SaleType = 'RETAIL' | 'WHOLESALE';

export type SaleStatus = 'COMPLETED' | 'PARTIAL' | 'PENDING_CREDIT' | 'REFUNDED' | 'CANCELLED';

export type PaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE' | 'CREDIT' | 'SPLIT';

/** One portion of a wholesale checkout (multiple methods allowed on one invoice). */
export type SalePaymentLine = {
  paymentMethod: Exclude<PaymentMethod, 'SPLIT' | 'CREDIT'>;
  amount: number;
  chequeNumber?: string;
  /** Company deposit account (legacy wholesale POS). */
  chequeBankAccountId?: string;
  bankName?: string;
  branchName?: string;
  chequeDate?: string;
};

export type StockAdjustmentType = 'IN' | 'OUT' | 'CORRECTION' | 'DAMAGE' | 'RETURN';

export type POStatus = 'DRAFT' | 'ORDERED' | 'PARTIAL' | 'RECEIVED' | 'CANCELLED';

export interface UserSession {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
}

export interface CartItem {
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  color: string;
  size: string;
  retailPrice: number;
  wholesalePrice: number;
  effectiveUnitPrice: number;
  costPrice: number;
  quantity: number;
  stockQuantity: number;
  discount: number;
  appliedTier?: {
    minQuantity: number;
    maxQuantity: number | null;
    tierPrice: number;
  };
  imageUrl?: string;
}

export interface RetailCheckoutPayload {
  customerId?: string;
  items: Array<{
    variantId: string;
    quantity: number;
    unitPrice: number;
    costPrice: number;
    discount: number;
  }>;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  paymentMethod: PaymentMethod;
  notes?: string;
}

export interface WholesaleCheckoutPayload {
  customerId: string;
  items: Array<{
    variantId: string;
    quantity: number;
    unitPrice: number;
    costPrice: number;
    discount: number;
  }>;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  paymentMethod: PaymentMethod;
  dueDate?: string;
  notes?: string;
}

export interface PricingTierEval {
  originalPrice: number;
  effectivePrice: number;
  appliedTier: {
    minQuantity: number;
    maxQuantity: number | null;
    tierPrice: number;
  } | null;
  savingsPerUnit: number;
}

export type StockLocation = 'CENTRAL' | 'RETAIL' | 'WHOLESALE';

export type ProductionStatus = 'PLANNED' | 'IN_PRODUCTION' | 'COMPLETED' | 'CANCELLED';

export interface MaterialType {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  defaultUnit: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface MaterialItem {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  stockQuantity: number;
  reorderPoint: number;
  unitCost: number;
  supplierName?: string | null;
  notes?: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface MaterialRecipeItemLine {
  id: string;
  materialId: string;
  quantity: number;
  material: MaterialItem;
}

export interface MaterialRecipeRunLine {
  id: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
}

export interface MaterialRecipeRun {
  id: string;
  batches: number;
  outputQuantity: number;
  materialCost: number;
  labourCost: number;
  totalCost: number;
  unitCost: number;
  outputMaterialId: string;
  outputCode: string;
  outputName: string;
  createdAt: string | Date;
  lines: MaterialRecipeRunLine[];
}

export interface MaterialRecipe {
  id: string;
  code: string;
  name: string;
  notes?: string | null;
  labourCost: number;
  outputCode: string;
  outputName: string;
  outputCategory: string;
  outputUnit: string;
  outputQuantity: number;
  outputMaterialId?: string | null;
  outputMaterial?: MaterialItem | null;
  items: MaterialRecipeItemLine[];
  runs?: MaterialRecipeRun[];
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface ProductionLineItemPayload {
  materialId: string;
  quantityRequired: number;
  unitCost: number;
  totalCost: number;
}

export interface ProductionLineItem {
  id: string;
  productionLineId: string;
  materialId: string;
  material: MaterialItem;
  quantityRequired: number;
  unitCost: number;
  totalCost: number;
}

export interface ProductionLineOutput {
  id: string;
  productionLineId: string;
  variantId: string;
  variant: {
    id: string;
    sku: string;
    color: string;
    size: string;
    retailPrice: number;
    wholesalePrice: number;
    costPrice: number;
    product: {
      id: string;
      name: string;
    };
  };
  plannedQuantity: number;
  completedQuantity: number;
  suggestedRetailPrice?: number | null;
  suggestedWholesalePrice?: number | null;
}

export interface ProductionLine {
  id: string;
  lineCode: string;
  name: string;
  targetProductId?: string | null;
  targetVariantId?: string | null;
  targetVariant?: {
    id: string;
    sku: string;
    color: string;
    size: string;
    retailPrice: number;
    wholesalePrice: number;
    costPrice: number;
    product: {
      name: string;
    };
  } | null;
  plannedQuantity: number;
  completedQuantity: number;
  status: ProductionStatus;
  laborOverheadCost: number;
  totalMaterialCost: number;
  totalProductionCost: number;
  unitMaterialCost: number;
  unitProductionCost: number;
  suggestedRetailPrice: number;
  suggestedWholesalePrice: number;
  notes?: string | null;
  startedAt?: string | Date | null;
  completedAt?: string | Date | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  items: ProductionLineItem[];
  outputs?: ProductionLineOutput[];
}

export interface StockTransferRecord {
  id: string;
  transferNumber: string;
  variantId: string;
  variant: {
    sku: string;
    color: string;
    size: string;
    product: {
      name: string;
    };
  };
  sourceLocation: StockLocation;
  destinationLocation: StockLocation;
  quantity: number;
  transferredBy?: string | null;
  notes?: string | null;
  createdAt: string | Date;
}

