'use client';

import React from 'react';
import { formatCurrency } from '@/lib/pricing-engine';
import { formatDateTime } from '@/lib/datetime';
import { cn } from '@/lib/utils';

export type ReceiptPreviewSale = {
  invoiceNumber: string;
  createdAt: Date | string;
  customerName?: string;
  customer?: {
    businessName?: string | null;
    name?: string;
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
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }>;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  paymentMethod: string;
  paymentBreakdown?: string;
  cashierName?: string;
  dueDate?: Date | string | null;
  notes?: string | null;
};

function formatPaymentMethod(method: string) {
  return method.replace(/_/g, ' ');
}

export function ReceiptPreview({
  sale,
  mode,
  className,
}: {
  sale: ReceiptPreviewSale;
  mode: 'RETAIL' | 'WHOLESALE';
  className?: string;
}) {
  const dateFormatted = formatDateTime(sale.createdAt);
  const customerLabel =
    sale.customer?.businessName || sale.customer?.name || sale.customerName || 'Wholesale dealer';

  return (
    <div
      className={cn(
        'bg-white text-zinc-900 font-mono text-[11px] leading-snug p-4 rounded-sm border border-zinc-300 shadow-inner',
        className
      )}
    >
      <div className="text-center font-bold text-sm mb-1 uppercase tracking-widest text-zinc-900">
        PARADENT ENTERPRISES
      </div>
      <div className="text-center text-[10px] mb-3 border-b border-zinc-400 pb-2 text-zinc-600 leading-tight">
        {/* <div className="font-semibold text-[8px] tracking-wider text-zinc-700 mb-0.5">YOUR SAFETY, OUR PRIORITY</div> */}
        NO:03, &quot;Isuru Uyana&quot;, Industrial Complex,<br />
        Indurupathwila, Baddegama, Sri Lanka<br />
        Tel: 091 229 24 64 / 077 671 4249<br />
        {mode === 'RETAIL' ? 'Retail receipt' : 'Wholesale tax invoice'}
      </div>

      <div className="space-y-0.5 text-[10px] mb-3 text-zinc-700">
        <div>Invoice: {sale.invoiceNumber}</div>
        <div>Date: {dateFormatted}</div>
        {mode === 'WHOLESALE' && (
          <>
            <div>Customer: {customerLabel}</div>
            {sale.customer?.taxId && <div>Tax ID: {sale.customer.taxId}</div>}
          </>
        )}
        {sale.cashierName && <div>Cashier: {sale.cashierName}</div>}
      </div>

      <div className="border-t border-b border-zinc-400 py-2 mb-2">
        {sale.items.map((item, i) => (
          <div key={i} className="mb-2 last:mb-0">
            <div className="font-semibold text-zinc-900">{item.productName}</div>
            <div className="flex justify-between gap-2 text-[10px] text-zinc-600">
              <span>
                {item.quantity} × {formatCurrency(item.unitPrice)}
                {item.sku ? ` · ${item.sku}` : ''} ({item.color}/{item.size})
              </span>
              <span className="font-semibold text-zinc-900 tabular-nums shrink-0">
                {formatCurrency(item.totalPrice)}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-1 text-right text-xs">
        <div className="flex justify-between">
          <span className="text-zinc-600">Subtotal</span>
          <span className="tabular-nums">{formatCurrency(sale.subtotal)}</span>
        </div>
        {sale.discountAmount > 0 && (
          <div className="flex justify-between text-zinc-600">
            <span>Discount</span>
            <span className="tabular-nums">-{formatCurrency(sale.discountAmount)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-sm border-t border-zinc-400 pt-1">
          <span>Total</span>
          <span className="tabular-nums">{formatCurrency(sale.grandTotal)}</span>
        </div>
        <div className="flex justify-between text-[10px] text-zinc-600 gap-2">
          <span className="text-left">
            Paid (
            {sale.paymentBreakdown
              ? sale.paymentBreakdown
              : formatPaymentMethod(sale.paymentMethod)}
            )
          </span>
          <span className="tabular-nums shrink-0">{formatCurrency(sale.paidAmount)}</span>
        </div>
        {sale.balanceDue > 0 && (
          <div className="flex justify-between text-[10px] font-semibold text-red-700">
            <span>Balance due</span>
            <span className="tabular-nums">{formatCurrency(sale.balanceDue)}</span>
          </div>
        )}
        {mode === 'RETAIL' && (
          <div className="flex justify-between text-[10px] text-zinc-600">
            <span>Change</span>
            <span className="tabular-nums">
              {formatCurrency(Math.max(0, sale.paidAmount - sale.grandTotal))}
            </span>
          </div>
        )}
      </div>

      {sale.notes && (
        <p className="mt-3 text-[10px] text-zinc-600 border-t border-dashed border-zinc-300 pt-2">
          Note: {sale.notes}
        </p>
      )}

      <p className="text-center text-[9px] uppercase tracking-wide text-zinc-500 mt-4">
        Thank you for shopping with Paradent Enterprises
      </p>
      <h6 className='text-center text-zinc-500 text-[8px] mt-2 uppercase'>Software by KALLISTIQ</h6>
    </div>
  );
}
