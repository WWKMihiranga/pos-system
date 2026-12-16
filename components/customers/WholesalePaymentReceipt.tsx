'use client';

import React from 'react';
import { formatCurrency } from '@/lib/pricing-engine';
import { formatDateTime } from '@/lib/datetime';

export type WholesalePaymentReceiptData = {
  receiptNumber: string;
  paymentDate: string;
  customerName: string;
  /** Omit for advance / on-account payments (before an invoice). */
  invoiceNumber?: string | null;
  amountPaid: number;
  paymentMethod: string;
  /** When several methods were used in one receipt. */
  paymentBreakdown?: string;
  invoiceRemaining?: number;
  accountBalance: number;
  prepaidCredit?: number;
  referenceNo?: string | null;
  notes?: string | null;
};

export function WholesalePaymentReceipt({ data }: { data: WholesalePaymentReceiptData }) {
  return (
    <div
      id="printable-payment-receipt"
      className="hidden print:block text-black bg-white font-sans text-sm p-8 max-w-[210mm] mx-auto"
    >
      <div className="text-center border-b-2 border-black pb-4 mb-6">
        <h1 className="text-xl font-black uppercase tracking-wide">Payment receipt</h1>
        <p className="text-xs text-zinc-600 mt-1">Paradent POS · Wholesale accounts</p>
      </div>

      <div className="grid grid-cols-2 gap-4 text-xs mb-6">
        <div>
          <p className="text-zinc-500 uppercase tracking-wide text-[10px]">Receipt no.</p>
          <p className="font-mono font-bold">{data.receiptNumber}</p>
        </div>
        <div className="text-right">
          <p className="text-zinc-500 uppercase tracking-wide text-[10px]">Date</p>
          <p>{formatDateTime(data.paymentDate)}</p>
        </div>
        <div className="col-span-2">
          <p className="text-zinc-500 uppercase tracking-wide text-[10px]">Customer</p>
          <p className="font-semibold">{data.customerName}</p>
        </div>
      </div>

      <div className="border border-zinc-300 rounded p-4 mb-6 space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-zinc-600">
            {data.invoiceNumber ? 'Applied to invoice' : 'Payment type'}
          </span>
          <span className="font-mono font-bold">
            {data.invoiceNumber ?? 'Payment on account'}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-600">Payment method</span>
          <span>
            {data.paymentBreakdown
              ? data.paymentBreakdown
              : data.paymentMethod.replace(/_/g, ' ')}
          </span>
        </div>
        {data.referenceNo && (
          <div className="flex justify-between">
            <span className="text-zinc-600">Reference</span>
            <span className="font-mono">{data.referenceNo}</span>
          </div>
        )}
        <div className="flex justify-between text-base font-bold border-t border-zinc-300 pt-2 mt-2">
          <span>Amount received</span>
          <span className="tabular-nums">{formatCurrency(data.amountPaid)}</span>
        </div>
        {data.invoiceNumber != null && data.invoiceRemaining != null && (
          <div className="flex justify-between text-rose-700 font-semibold">
            <span>Remaining on this invoice</span>
            <span className="tabular-nums">{formatCurrency(data.invoiceRemaining)}</span>
          </div>
        )}
        {(data.prepaidCredit ?? 0) > 0 && (
          <div className="flex justify-between text-emerald-700 font-semibold">
            <span>Prepaid credit available</span>
            <span className="tabular-nums">{formatCurrency(data.prepaidCredit!)}</span>
          </div>
        )}
        <div className="flex justify-between font-semibold">
          <span>{data.accountBalance < 0 ? 'Account credit balance' : 'Customer balance owed'}</span>
          <span className="tabular-nums">
            {formatCurrency(Math.abs(data.accountBalance))}
            {data.accountBalance < 0 ? ' CR' : ''}
          </span>
        </div>
      </div>

      {data.notes && (
        <p className="text-xs text-zinc-600 italic mb-4">Note: {data.notes}</p>
      )}

      <p className="text-center text-xs text-zinc-500 mt-10">
        This receipt confirms payment received against the invoice listed above.
      </p>
    </div>
  );
}
