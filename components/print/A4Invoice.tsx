'use client';

import { cn } from '@/lib/utils';

export interface A4InvoiceProps {
  sale: {
    invoiceNumber: string;
    saleType: string;
    documentTitle?: string;
    createdAt: Date | string;
    dueDate?: Date | string | null;
    customer: {
      name: string;
      businessName?: string | null;
      contactPerson?: string | null;
      phone?: string | null;
      address?: string | null;
      taxId?: string | null;
      currentBalance?: number;
    } | null;
    items: Array<{
      productName: string;
      sku: string;
      color?: string;
      size?: string;
      serialOrTag?: string;
      quantity: number;
      unitPrice: number;
      discount?: number;
      totalPrice: number;
    }>;
    subtotal: number;
    discountAmount: number;
    taxAmount: number;
    grandTotal: number;
    paidAmount: number;
    balanceDue: number;
    paymentMethod: string;
    notes?: string | null;
    userName?: string | null;
    branchName?: string;
    receivedCash?: number;
    receivedCheque?: number;
  };
}

/* Currency formatting without extra symbol space */
function fmt(amount: number | null | undefined): string {
  const val = typeof amount === 'number' && !isNaN(amount) ? amount : 0;
  return val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(dateVal: Date | string): string {
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  } catch {
    return String(dateVal);
  }
}

function formatTime(dateVal: Date | string): string {
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

export function WholesaleInvoiceDocument({
  sale,
  className,
  id,
}: A4InvoiceProps & { className?: string; id?: string }) {
  const customerName =
    sale.customer?.businessName || sale.customer?.name || 'CASH CUSTOMER';
  const customerPhone = sale.customer?.phone || '—';
  const customerAddress = sale.customer?.address || '';

  const dateStr = formatDate(sale.createdAt);
  const timeStr = formatTime(sale.createdAt);

  const isPaidInFull = sale.balanceDue <= 0.01;
  const paymentDisplay = `${(sale.paymentMethod || 'CASH').replace(/_/g, ' ')}${isPaidInFull ? '  PAID' : ''
    }`;

  const receivedCash =
    sale.receivedCash ??
    (sale.paymentMethod === 'CHEQUE'
      ? 0
      : sale.paymentMethod === 'CASH'
        ? sale.paidAmount
        : sale.paidAmount > 0
          ? sale.paidAmount
          : 0);
  const receivedCheque =
    sale.receivedCheque ??
    (sale.paymentMethod === 'CHEQUE' ? sale.paidAmount : 0);

  // Total quantity of items
  const totalItemCount = sale.items.length;

  // Minimum rows for clean A5 invoice presentation
  const minRows = Math.max(4, sale.items.length);
  const emptyRowCount = Math.max(0, minRows - sale.items.length);

  return (
    <div
      id={id}
      className={cn(
        'bg-white text-black font-sans leading-tight relative select-text',
        'w-full mx-auto text-[8px] sm:text-[9px] print:text-[9px]',
        'flex flex-col min-h-full print:min-h-full print:h-full',
        className
      )}
      style={{
        boxSizing: 'border-box',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      {/* ─────────────────── WATERMARK LOGO (PAGE-CENTERED & LARGE) ─────────────────── */}
      <div
        className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0 overflow-hidden"
        style={{ opacity: 0.08 }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/paradent-invoice-logo.png"
          alt=""
          className="w-[340px] max-w-[85%] h-auto object-contain"
          style={{ mixBlendMode: 'multiply' }}
        />
      </div>

      {/* ─────────────────── TOP HEADER (DUAL-LAYER SWEEPING WAVE) ─────────────────── */}
      <div
        className="relative z-10 w-full flex items-stretch overflow-hidden min-h-[96px] border-b border-neutral-200/80 pb-1 m-0"
      >
        {/* SVG Dual-Layer Wave Background */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none select-none"
          viewBox="0 0 560 98"
          preserveAspectRatio="none"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="headerCrimsonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#72070F" />
              <stop offset="45%" stopColor="#960E1A" />
              <stop offset="85%" stopColor="#7E0911" />
              <stop offset="100%" stopColor="#5E040A" />
            </linearGradient>
            <linearGradient id="headerRoseGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#DEABAB" />
              <stop offset="50%" stopColor="#E5B8B8" />
              <stop offset="100%" stopColor="#DEABAB" />
            </linearGradient>
          </defs>

          {/* Underlayer: Soft Rose Accent Ribbon */}
          <path
            d="M 0,0 L 0,86 C 100,86 190,84 245,81 C 300,77 350,57 385,34 C 408,20 430,0 450,0 Z"
            fill="url(#headerRoseGrad)"
          />

          {/* Top Layer: Deep Crimson Swooping Shape */}
          <path
            d="M 0,0 L 0,78 C 100,78 190,76 240,73 C 292,69 340,50 375,28 C 398,14 418,0 436,0 Z"
            fill="url(#headerCrimsonGrad)"
          />
        </svg>

        {/* Left: Logo & Slogan over the Crimson Wave */}
        <div className="relative z-10 w-[240px] flex flex-col items-center justify-center pt-2 pb-4 pl-3 pr-2 shrink-0">
          <div className="w-full flex justify-center py-0.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/paradent-logo-white.png"
              alt="PARADENT ENTERPRISES"
              className="max-h-11 w-auto object-contain drop-shadow-md"
              style={{ mixBlendMode: 'screen', filter: 'brightness(1.15) contrast(1.05)' }}
              onError={(e) => {
                const target = e.currentTarget;
                target.style.display = 'none';
              }}
            />
          </div>
          <div
            className="text-white text-[6.5px] font-black tracking-[0.2em] uppercase text-center mt-1"
            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
          >
            YOUR SAFETY, OUR PRIORITY
          </div>
        </div>

        {/* Right: Company Contact Details */}
        <div className="relative z-10 flex-1 pl-2 pt-2 pb-2 flex flex-col justify-center text-right pr-4">
          <h1
            className="font-black text-[12px] tracking-tight text-neutral-900 uppercase"
            style={{ fontFamily: 'Impact, Arial Black, sans-serif' }}
          >
            PARADENT ENTERPRISES
          </h1>
          <div className="text-[7px] font-bold text-[#8C0B14] uppercase tracking-wider mb-0.5">
            SHOW ROOM AND OFFICE
          </div>
          <div className="text-[6.5px] text-neutral-700 leading-tight">
            NO:03, &quot;Isuru Uyana&quot;, Industrial Complex,
            <br />
            Indurupathwila, Baddegama, Sri Lanka
          </div>
          <div className="text-[6.5px] text-neutral-800 font-semibold mt-0.5">
            <span className="inline-block mr-0.5">📞</span>
            091 229 24 64 / 077 671 4249 / 076 373 2380
          </div>
          <div className="text-[6px] text-neutral-600">
            <span className="font-semibold text-neutral-700">WhatsApp:</span> 076 373 23 80
            <span className="mx-0.5">|</span>
            paradententerprisess@gmail.com
          </div>
          <div className="text-[6px] text-neutral-600">
            Facebook: <span className="font-medium text-neutral-700">Paradent</span>
            <span className="mx-0.5">|</span>
            Instagram: <span className="font-medium text-neutral-700">@paradent_moto</span>
          </div>
        </div>
      </div>

      {/* ─────────────────── INVOICE BODY CONTENT ─────────────────── */}
      <div className="px-4 sm:px-8 py-1.5 flex-1 flex flex-col">
        {/* ─────────────────── INVOICE TITLE BAR ─────────────────── */}
        <div className="relative z-10 text-center pt-1 pb-1">
          <h2 className="text-[13px] sm:text-[14px] font-black uppercase tracking-wider text-neutral-900 inline-block border-b-2 border-neutral-900 pb-0.5">
            {sale.documentTitle || (sale.saleType === 'PAYMENT_RECEIPT' ? 'Payment Receipt' : sale.saleType === 'RETAIL' ? 'Retail Sales Invoice' : 'Sales Invoice')}
          </h2>
        </div>

      {/* ─────────────────── CUSTOMER & BILL META BOX ─────────────────── */}
      <div className="relative z-10 mt-1 border border-neutral-800 rounded-none p-1.5 text-[7.5px]">
        <div className="grid grid-cols-12 gap-1.5">
          {/* Column 1: Customer Details */}
          <div className="col-span-5 border-r border-neutral-300 pr-1">
            <div className="flex items-start">
              <span className="font-bold text-neutral-700 w-12 shrink-0">Cus Name</span>
              <span className="mr-0.5">:</span>
              <span className="font-black text-neutral-900 uppercase truncate">
                {customerName}
              </span>
            </div>
            <div className="pl-[52px] text-neutral-600 uppercase text-[6.5px] leading-tight truncate">
              {customerAddress}
            </div>
            {sale.customer?.taxId && (
              <div className="flex items-start mt-0.5">
                <span className="font-bold text-neutral-700 w-12 shrink-0">Tax / VAT</span>
                <span className="mr-0.5">:</span>
                <span className="text-neutral-800">{sale.customer.taxId}</span>
              </div>
            )}
          </div>

          {/* Column 2: Bill Number, Mobile, Payment */}
          <div className="col-span-4 border-r border-neutral-300 px-1">
            <div className="flex items-center">
              <span className="font-bold text-neutral-700 w-11 shrink-0">Bill No</span>
              <span className="mr-0.5">:</span>
              <span className="font-black text-neutral-900 font-mono text-[8px]">
                {sale.invoiceNumber}
              </span>
            </div>
            <div className="flex items-center mt-0.5">
              <span className="font-bold text-neutral-700 w-11 shrink-0">Mobile</span>
              <span className="mr-0.5">:</span>
              <span className="text-neutral-900">{customerPhone}</span>
            </div>
            <div className="flex items-center mt-0.5">
              <span className="font-bold text-neutral-700 w-11 shrink-0">Payment</span>
              <span className="mr-0.5">:</span>
              <span className="font-bold text-neutral-900 truncate">
                {paymentDisplay}
              </span>
            </div>
          </div>

          {/* Column 3: Date, Time */}
          <div className="col-span-3 pl-1">
            <div className="flex items-center">
              <span className="font-bold text-neutral-700 w-8 shrink-0">Date</span>
              <span className="mr-0.5">:</span>
              <span className="text-neutral-900 font-mono">{dateStr}</span>
            </div>
            <div className="flex items-center mt-0.5">
              <span className="font-bold text-neutral-700 w-8 shrink-0">Time</span>
              <span className="mr-0.5">:</span>
              <span className="text-neutral-900 font-mono">{timeStr}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ─────────────────── ITEMS TABLE CONTAINER ─────────────────── */}
      <div className="relative z-10 mt-1 min-h-[150px]">
        {/* The Table */}
        <table className="w-full border-collapse text-[7.5px] relative z-10">
          <thead>
            <tr className="border-t border-b border-neutral-800 bg-neutral-100/70 text-neutral-800 font-bold uppercase">
              <th className="py-1 px-1 text-left w-[16%]">Item Code</th>
              <th className="py-1 px-1 text-left w-[44%]">Item Description</th>
              <th className="py-1 px-1 text-center w-[15%]">Serial / Tag</th>
              <th className="py-1 px-1 text-right w-[11%]">Rate</th>
              <th className="py-1 px-1 text-center w-[5%]">Qty</th>
              <th className="py-1 px-1 text-right w-[9%]">Amount Rs</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {sale.items.map((item, idx) => {
              const hasTag =
                item.serialOrTag ||
                (item.color && item.size ? `${item.color}/${item.size}` : null);

              return (
                <tr key={idx} className="hover:bg-neutral-50/50">
                  {/* Item Code */}
                  <td className="py-1 px-1 font-mono font-bold text-neutral-900 align-top">
                    {item.sku || `ITEM-${idx + 1}`}
                  </td>

                  {/* Item Description */}
                  <td className="py-1 px-1 align-top text-neutral-900">
                    <div className="font-semibold leading-tight">{item.productName}</div>
                    {(item.color || item.size) && (
                      <div className="text-[6.5px] text-neutral-500">
                        {item.color} / {item.size}
                      </div>
                    )}
                  </td>

                  {/* Serial / Tag */}
                  <td className="py-1 px-1 text-center align-top font-mono text-neutral-700">
                    {item.serialOrTag || hasTag || '—'}
                  </td>

                  {/* Rate */}
                  <td className="py-1 px-1 text-right align-top font-mono text-neutral-900">
                    {fmt(item.unitPrice)}
                  </td>

                  {/* Qty */}
                  <td className="py-1 px-1 text-center align-top font-mono font-bold text-neutral-900">
                    {Number(item.quantity).toFixed(1)}
                  </td>

                  {/* Amount Rs */}
                  <td className="py-1 px-1 text-right align-top font-mono font-bold text-neutral-900">
                    {fmt(item.totalPrice)}
                  </td>
                </tr>
              );
            })}

            {/* Empty padding rows for layout stability on A5 */}
            {Array.from({ length: emptyRowCount }).map((_, idx) => (
              <tr key={`empty-${idx}`} className="h-5 border-b border-neutral-100">
                <td className="py-0.5 px-1">&nbsp;</td>
                <td className="py-0.5 px-1">&nbsp;</td>
                <td className="py-0.5 px-1">&nbsp;</td>
                <td className="py-0.5 px-1">&nbsp;</td>
                <td className="py-0.5 px-1">&nbsp;</td>
                <td className="py-0.5 px-1">&nbsp;</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Spacer pushes everything below to the bottom of the A5 page */}
      <div className="flex-1" />

      {/* ─────────────────── TOTALS & SUMMARY SECTION ─────────────────── */}
      <div className="relative z-10 mt-1 pt-1 border-t border-neutral-800 grid grid-cols-12 gap-2 text-[7.5px]">
        {/* Left: Item Count & Notes */}
        <div className="col-span-6 flex flex-col justify-between">
          <div>
            <div className="font-bold text-neutral-900">
              {sale.saleType === 'PAYMENT_RECEIPT' ? 'Number of Entries' : 'Number of Item'} : <span className="font-black text-[9px]">{totalItemCount}</span>
            </div>
            {sale.notes && (
              <div className="mt-1 p-1 bg-neutral-50 border border-neutral-200 rounded text-[6.5px] text-neutral-700">
                <span className="font-bold">Notes:</span> {sale.notes}
              </div>
            )}
            {sale.dueDate && (
              <div className="mt-0.5 text-[6.5px] font-semibold text-neutral-700">
                Due Date: {formatDate(sale.dueDate)}
              </div>
            )}
          </div>
        </div>

        {/* Right: Detailed Financials Breakdown */}
        <div className="col-span-6 pl-2">
          <div className="space-y-0.5 font-mono text-[7.5px]">
            {/* Gross Total */}
            <div className="flex justify-between items-center text-neutral-800">
              <span className="font-sans font-semibold">Gross Total</span>
              <div className="flex items-center">
                <span className="mr-2">:</span>
                <span className="w-16 text-right">{fmt(sale.subtotal)}</span>
              </div>
            </div>

            {/* Discount (Whole Invoice) */}
            <div className="flex justify-between items-center text-neutral-800">
              <span className="font-sans font-semibold">Discount</span>
              <div className="flex items-center">
                <span className="mr-2">:</span>
                <span className="w-16 text-right">{fmt(sale.discountAmount)}</span>
              </div>
            </div>

            {/* Net Total */}
            <div className="flex justify-between items-center font-bold text-neutral-900 pt-0.5 border-t border-neutral-400">
              <span className="font-sans font-black">Net Total</span>
              <div className="flex items-center">
                <span className="mr-2 font-bold">:</span>
                <span className="w-16 text-right font-black text-[8.5px]">
                  {fmt(sale.grandTotal)}
                </span>
              </div>
            </div>

            {/* Received Cash */}
            <div className="flex justify-between items-center text-neutral-700">
              <span className="font-sans">Received (Cash)</span>
              <div className="flex items-center">
                <span className="mr-2">:</span>
                <span className="w-16 text-right">{fmt(receivedCash)}</span>
              </div>
            </div>

            {/* Received Cheque */}
            <div className="flex justify-between items-center text-neutral-700">
              <span className="font-sans">Received (Cheque)</span>
              <div className="flex items-center">
                <span className="mr-2">:</span>
                <span className="w-16 text-right">{fmt(receivedCheque)}</span>
              </div>
            </div>

            {/* Balance Amount */}
            <div className="flex justify-between items-center font-bold text-neutral-900 pt-0.5 border-t-2 border-neutral-800">
              <span className="font-sans font-black">Balance Amount</span>
              <div className="flex items-center">
                <span className="mr-2 font-bold">:</span>
                <span
                  className={cn(
                    'w-16 text-right font-black text-[8.5px]',
                    sale.balanceDue > 0 ? 'text-[#8C0B14]' : 'text-neutral-900'
                  )}
                >
                  {fmt(sale.balanceDue)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─────────────────── CONFIRMATION & SIGNATURES ─────────────────── */}
      <div className="relative z-10 mt-2 pt-1">
        <p className="text-[6.5px] text-neutral-700 leading-tight">
          I as the purchaser / representative here confirm all the terms read carefully and
          received above goods in expected condition.
        </p>

        <div className="mt-3 grid grid-cols-12 gap-2 items-end">
          {/* Customer Signature */}
          <div className="col-span-3 text-center">
            <div className="border-b border-dotted border-neutral-700 h-4 w-full mb-0.5" />
            <div className="text-[6.5px] font-bold text-neutral-800 uppercase">
              Customer&apos;s Signature
            </div>
          </div>

          {/* Customer Name & NIC */}
          <div className="col-span-3 text-center">
            <div className="border-b border-dotted border-neutral-700 h-4 w-full mb-0.5" />
            <div className="text-[6.5px] font-bold text-neutral-800 uppercase">
              Customer &amp; Name &amp; NIC
            </div>
          </div>

          {/* Checked by */}
          <div className="col-span-3 text-center">
            <div className="border-b border-dotted border-neutral-700 h-4 w-full mb-0.5" />
            <div className="text-[6.5px] font-bold text-neutral-800 uppercase">
              Checked by
            </div>
          </div>

          {/* Authorized by / Seal Stamp Box */}
          <div className="col-span-3 text-center">
            <div className="border border-dashed border-neutral-400 rounded h-10 w-full flex flex-col justify-between items-center px-0.5 py-0.5 bg-neutral-50/50">
              <span className="text-[6px] text-neutral-400 uppercase tracking-wider font-medium">
                ( Official Seal )
              </span>
              <div className="border-b border-dotted border-neutral-700 w-4/5" />
            </div>
            <div className="text-[6.5px] font-bold text-neutral-800 uppercase mt-0.5">
              Authorized by
            </div>
          </div>
        </div>

        <div className="text-[6px] text-neutral-400 mt-2 mb-1">
          Software By KALLISTIQ
        </div>
      </div>
      </div>

      {/* ─────────────────── SOLID RED FOOTER BAR ─────────────────── */}
      <div
        className="relative z-10 mt-auto py-1.5 text-white flex justify-between items-center text-[6.5px] sm:text-[7.5px] w-full px-4 sm:px-8"
        style={{
          background: 'linear-gradient(135deg, #7A0A12 0%, #9E101B 50%, #7A0A12 100%)',
          margin: 0,
        }}
      >
        {/* Left: Factory Address */}
        <div>
          <div className="font-bold uppercase tracking-wider text-amber-200">
            Factory &amp; Industrial Complex :
          </div>
          <div className="text-white/90">
            Industrial Complex, Indurupathwila, Baddegama, Sri Lanka.
          </div>
          <div className="text-white/90">
            Tel : +94 91 229 24 64 / +94 77 671 4249 / +94 76 373 23 80
          </div>
        </div>

        {/* Right: Showroom & Office */}
        <div className="text-right">
          <div className="font-bold uppercase tracking-wider text-amber-200">
            Showroom &amp; Office :
          </div>
          <div className="text-white/90">
            NO:03, &quot;Isuru Uyana&quot;, Baddegama, Sri Lanka.
          </div>
          <div className="text-white/90">
            WhatsApp : +94 76 373 23 80 | paradententerprisess@gmail.com
          </div>
        </div>
      </div>
    </div>
  );
}

/** On-screen preview with realistic paper container */
export function A4InvoicePreview({ sale }: A4InvoiceProps) {
  return (
    <div className="bg-neutral-100 p-3 sm:p-4 rounded-md overflow-x-auto flex justify-center">
      <div className="bg-white shadow-xl rounded-sm border border-neutral-300 p-4 sm:p-5 w-full max-w-4xl">
        <WholesaleInvoiceDocument sale={sale} />
      </div>
    </div>
  );
}

/** Hidden until printed, formatted to adapt to 100% of any paper size */
export function A4Invoice({ sale }: A4InvoiceProps) {
  return (
    <div
      id="printable-a4-invoice"
      className="hidden print:flex print:flex-col print:justify-between print:w-full print:min-h-full print:p-0 print:m-0"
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
            min-height: 100% !important;
            height: 100% !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #printable-a4-invoice {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            right: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            min-height: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            box-sizing: border-box !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}} />
      <WholesaleInvoiceDocument
        sale={sale}
        className="print:w-full print:max-w-none print:min-h-full print:h-full print:m-0 print:p-0 print:flex print:flex-col print:justify-between"
      />
    </div>
  );
}
