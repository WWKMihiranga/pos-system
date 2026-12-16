import type { ReceiptPreviewSale } from '@/components/pos/ReceiptPreview';
import type { ThermalReceiptProps } from '@/components/print/ThermalReceipt';
import type { A4InvoiceProps } from '@/components/print/A4Invoice';

export type ApiSaleForPrint = {
  invoiceNumber: string;
  saleType: string;
  createdAt: string;
  dueDate?: string | null;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  paymentMethod: string;
  notes?: string | null;
  user?: {
    name: string;
    role: string;
  } | null;
  cashierName?: string | null;
  customer?: {
    name: string;
    businessName?: string | null;
    contactPerson?: string | null;
    phone?: string | null;
    address?: string | null;
    taxId?: string | null;
  } | null;
  items: Array<{
    productName: string;
    sku?: string;
    color: string;
    size: string;
    serialOrTag?: string;
    quantity: number;
    unitPrice: number;
    discount?: number;
    totalPrice: number;
  }>;
};

export function mapSaleToThermalReceipt(sale: ApiSaleForPrint): ThermalReceiptProps['sale'] {
  return {
    invoiceNumber: sale.invoiceNumber,
    saleType: sale.saleType,
    createdAt: sale.createdAt,
    customerName: sale.customer?.businessName || sale.customer?.name,
    items: sale.items.map((item) => ({
      productName: item.productName,
      color: item.color,
      size: item.size,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
    })),
    subtotal: sale.subtotal,
    discountAmount: sale.discountAmount,
    taxAmount: sale.taxAmount,
    grandTotal: sale.grandTotal,
    paidAmount: sale.paidAmount,
    balanceDue: sale.balanceDue,
    paymentMethod: sale.paymentMethod,
    cashierName: sale.user ? `${sale.user.name} / ${sale.user.role}` : sale.cashierName || 'Terminal Cashier',
  };
}

export function receiptPreviewToThermalReceipt(sale: ReceiptPreviewSale): ThermalReceiptProps['sale'] {
  return {
    invoiceNumber: sale.invoiceNumber,
    saleType: 'RETAIL',
    createdAt: sale.createdAt,
    customerName: sale.customerName || sale.customer?.name || sale.customer?.businessName || undefined,
    items: sale.items.map((item) => ({
      productName: item.productName,
      color: item.color,
      size: item.size,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
    })),
    subtotal: sale.subtotal,
    discountAmount: sale.discountAmount,
    taxAmount: sale.taxAmount,
    grandTotal: sale.grandTotal,
    paidAmount: sale.paidAmount,
    balanceDue: sale.balanceDue,
    paymentMethod: sale.paymentMethod,
    cashierName: sale.cashierName || 'Terminal Cashier',
  };
}

function toIsoDate(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  return typeof value === 'string' ? value : value.toISOString();
}

/** Map ledger / modal preview data to the same shape used for A4 print. */
export function receiptPreviewToA4Invoice(sale: ReceiptPreviewSale): A4InvoiceProps['sale'] {
  return mapSaleToA4Invoice({
    invoiceNumber: sale.invoiceNumber,
    saleType: 'WHOLESALE',
    createdAt: toIsoDate(sale.createdAt) ?? new Date().toISOString(),
    dueDate: toIsoDate(sale.dueDate ?? null),
    subtotal: sale.subtotal,
    discountAmount: sale.discountAmount,
    taxAmount: sale.taxAmount,
    grandTotal: sale.grandTotal,
    paidAmount: sale.paidAmount,
    balanceDue: sale.balanceDue,
    paymentMethod: sale.paymentMethod,
    notes: sale.notes,
    cashierName: sale.cashierName,
    customer: sale.customer
      ? {
          name: sale.customer.name ?? 'Wholesale Client',
          businessName: sale.customer.businessName,
          contactPerson: sale.customer.contactPerson,
          phone: sale.customer.phone,
          address: sale.customer.address,
          taxId: sale.customer.taxId,
        }
      : sale.customerName
      ? { name: sale.customerName }
      : null,
    items: sale.items.map((item) => ({
      productName: item.productName,
      sku: item.sku,
      color: item.color,
      size: item.size,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discount: (item as any).discount ?? 0,
      totalPrice: item.totalPrice,
    })),
  });
}

export function mapSaleToA4Invoice(sale: ApiSaleForPrint): A4InvoiceProps['sale'] {
  return {
    invoiceNumber: sale.invoiceNumber,
    saleType: sale.saleType,
    createdAt: sale.createdAt,
    dueDate: sale.dueDate ?? null,
    userName: sale.user ? `${sale.user.name} / ${sale.user.role}` : sale.cashierName || 'tharuka / Admin',
    customer: sale.customer
      ? {
          name: sale.customer.name,
          businessName: sale.customer.businessName,
          contactPerson: sale.customer.contactPerson,
          phone: sale.customer.phone,
          address: sale.customer.address,
          taxId: sale.customer.taxId,
        }
      : null,
    items: sale.items.map((item) => ({
      productName: item.productName,
      sku: item.sku ?? '—',
      color: item.color,
      size: item.size,
      serialOrTag: item.serialOrTag || item.sku || '—',
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discount: item.discount ?? 0,
      totalPrice: item.totalPrice,
    })),
    subtotal: sale.subtotal,
    discountAmount: sale.discountAmount,
    taxAmount: sale.taxAmount,
    grandTotal: sale.grandTotal,
    paidAmount: sale.paidAmount,
    balanceDue: sale.balanceDue,
    paymentMethod: sale.paymentMethod,
    notes: sale.notes,
  };
}
