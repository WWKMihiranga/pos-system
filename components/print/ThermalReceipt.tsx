'use client';

import React from 'react';
import { formatCurrency } from '@/lib/pricing-engine';
import { formatDateTime } from '@/lib/datetime';

export interface ThermalReceiptProps {
  sale: {
    invoiceNumber: string;
    saleType: string;
    createdAt: Date | string;
    customerName?: string;
    items: Array<{
      productName: string;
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
    cashierName?: string;
  };
}

export function ThermalReceipt({ sale }: ThermalReceiptProps) {
  const dateFormatted = formatDateTime(sale.createdAt);

  return (
    <div
      id="printable-thermal-receipt"
      className="hidden print:block print:w-full print:h-auto print:m-0 print:p-2 text-black bg-white font-mono text-xs leading-tight box-border select-text font-bold"
    >
      <style dangerouslySetInnerHTML={{
        __html: `
        @page {
          size: auto;
          margin: 0 !important;
        }
        @media print {
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #printable-thermal-receipt {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 6px 10px !important;
            box-sizing: border-box !important;
            display: block !important;
            font-weight: bold !important;
            color: #000000 !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}} />

      {/* ─────────────────── TOP HEADER ─────────────────── */}
      <div className="text-center font-bold">
        <div className="font-black text-base uppercase tracking-wider mb-0.5">
          PARADENT ENTERPRISES
        </div>
        <div className="text-[10px] text-black font-bold leading-tight">
          NO:03, &quot;Isuru Uyana&quot;, Industrial Complex, Indurupathwila, Baddegama, Sri Lanka<br />
          Tel: 091 229 24 64 / 077 671 4249
        </div>
        <div className="inline-block font-black text-xs uppercase tracking-widest border-y-2 border-black py-0.5 mt-1.5 mb-1.5 w-full max-w-lg mx-auto">
          *** RETAIL OFFICIAL RECEIPT ***
        </div>
      </div>

      {/* ─────────────────── INVOICE META ─────────────────── */}
      <div className="text-[10.5px] font-bold border-b border-black pb-1.5 mb-1.5 text-black">
        <div className="flex justify-between items-center py-0.5">
          <span className="font-bold">Invoice #: {sale.invoiceNumber}</span>
          <span className="font-bold">Date/Time: {dateFormatted}</span>
        </div>
        <div className="flex justify-between items-center py-0.5">
          <span className="font-bold">Cashier: {sale.cashierName || 'Terminal 01'}</span>
          <span className="font-bold">Sale Type: RETAIL</span>
        </div>
        {sale.customerName && (
          <div className="flex justify-between items-center py-0.5">
            <span className="font-bold">Customer: {sale.customerName}</span>
          </div>
        )}
      </div>

      {/* ─────────────────── ITEMS LIST ─────────────────── */}
      <div className="border-t-2 border-b-2 border-black py-1.5 mb-1.5">
        <div className="flex justify-between font-black uppercase text-[10px] border-b border-dashed border-black pb-1 mb-1.5">
          <span>QTY ITEM / SPEC</span>
          <span className="text-right">AMOUNT</span>
        </div>
        <div className="space-y-1.5">
          {sale.items.map((item, i) => {
            const spec = [item.color, item.size].filter(Boolean).join('/');
            return (
              <div key={i} className="text-black">
                <div className="font-bold text-[11px] leading-tight">
                  {item.productName}
                </div>
                <div className="flex justify-between items-baseline text-[10px] font-bold mt-0.5">
                  <span className="text-black">
                    {item.quantity} × {formatCurrency(item.unitPrice)}
                    {spec ? ` (${spec})` : ''}
                  </span>
                  <span className="font-mono font-black tabular-nums text-right shrink-0 ml-2">
                    {formatCurrency(item.totalPrice)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ─────────────────── TOTALS & PAYMENTS ─────────────────── */}
      <div className="pt-1 pb-1.5 text-black font-bold border-b-2 border-black">
        <div className="w-full space-y-0.5 text-[11px]">
          <div className="flex justify-between">
            <span className="font-bold">Subtotal:</span>
            <span className="font-mono font-bold">{formatCurrency(sale.subtotal)}</span>
          </div>
          {sale.discountAmount > 0 && (
            <div className="flex justify-between">
              <span className="font-bold">Discount:</span>
              <span className="font-mono font-bold">-{formatCurrency(sale.discountAmount)}</span>
            </div>
          )}
          {sale.taxAmount > 0 && (
            <div className="flex justify-between">
              <span className="font-bold">Tax:</span>
              <span className="font-mono font-bold">{formatCurrency(sale.taxAmount)}</span>
            </div>
          )}
          <div className="flex justify-between text-xs sm:text-sm font-black border-t border-dashed border-black pt-1 mt-0.5">
            <span>TOTAL:</span>
            <span className="font-mono font-black">{formatCurrency(sale.grandTotal)}</span>
          </div>
          <div className="flex justify-between text-[10.5px] pt-0.5 font-bold">
            <span>Paid ({sale.paymentMethod}):</span>
            <span className="font-mono font-bold">{formatCurrency(sale.paidAmount)}</span>
          </div>
          <div className="flex justify-between text-[10.5px] font-black">
            <span>Change Due:</span>
            <span className="font-mono font-black">{formatCurrency(Math.max(0, sale.paidAmount - sale.grandTotal))}</span>
          </div>
        </div>
      </div>

      {/* ─────────────────── FOOTER ─────────────────── */}
      <div className="mt-1.5 pt-1 text-center text-[9.5px] uppercase tracking-wider space-y-0.5 font-bold text-black">
        <p className="font-bold">Thank you for shopping with Paradent Enterprises!</p>
        <p className="font-bold">Keep your receipt for 7-day exchange warranty.</p>
        <p className="font-black tracking-widest text-[11px]">*** THANK YOU &amp; COME AGAIN ***</p>
        <p className="text-[8.5px] font-bold mt-1">Software by KALLISTIQ</p>
      </div>
    </div>
  );
}
