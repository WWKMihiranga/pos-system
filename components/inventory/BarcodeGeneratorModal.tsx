'use client';

import React, { useEffect, useRef } from 'react';
import { X, Printer, Barcode as BarcodeIcon } from 'lucide-react';
import JsBarcode from 'jsbarcode';
import { formatCurrency } from '@/lib/pricing-engine';
import { Button } from '@/components/ui/Button';

interface BarcodeVariant {
  sku: string;
  barcode: string;
  color: string;
  size: string;
  productName: string;
  brandName: string;
  retailPrice: number;
}

interface BarcodeGeneratorModalProps {
  variant: BarcodeVariant | null;
  onClose: () => void;
}

export function BarcodeGeneratorModal({
  variant,
  onClose,
}: BarcodeGeneratorModalProps) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (variant && svgRef.current) {
      try {
        JsBarcode(svgRef.current, variant.barcode, {
          format: 'CODE128',
          width: 2,
          height: 50,
          displayValue: true,
          font: 'monospace',
          fontSize: 12,
          margin: 5,
        });
      } catch (err) {
        console.error('Barcode Generation Error:', err);
      }
    }
  }, [variant]);

  if (!variant) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-surface border border-border rounded-lg w-full max-w-md overflow-hidden shadow-float">
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarcodeIcon className="w-4 h-4 text-text-secondary" />
            <h2 className="text-sm font-semibold text-text-primary">Barcode label</h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-sm hover:bg-surface-hover text-text-tertiary hover:text-text-primary flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content & Label Preview Sheet */}
        <div className="p-6 flex flex-col items-center justify-center space-y-4 bg-canvas">
          {/* Sticker Label Container */}
          <div
            id="printable-barcode-tag"
            className="w-64 bg-white text-black p-4 rounded-sm shadow-float border border-zinc-300 flex flex-col items-center text-center leading-tight"
          >
            <div className="text-3xs font-semibold tracking-widest text-zinc-500 uppercase mb-0.5">
              {variant.brandName}
            </div>
            <div className="font-semibold text-xs text-black leading-tight line-clamp-1 mb-1">
              {variant.productName}
            </div>

            <div className="text-2xs font-medium bg-zinc-100 px-2 py-0.5 rounded-sm border border-zinc-300 mb-2">
              {variant.color} / {variant.size}
            </div>

            {/* Rendered SVG Barcode */}
            <svg ref={svgRef} className="my-1 max-w-full"></svg>

            <div className="text-xs font-semibold text-black border-t border-zinc-300 pt-1 mt-1 w-full flex justify-between">
              <span className="text-3xs text-zinc-500 font-normal">RETAIL PRICE</span>
              <span className="tabular-nums">{formatCurrency(variant.retailPrice)}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border flex items-center justify-between">
          <span className="text-2xs text-text-tertiary font-mono">{variant.sku}</span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="w-4 h-4" />
              Print label
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
