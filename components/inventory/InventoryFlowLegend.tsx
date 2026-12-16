'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Boxes, Factory, Warehouse, ShoppingCart, Building2 } from 'lucide-react';
import { INVENTORY_LAYERS } from '@/lib/inventory-labels';
import { cn } from '@/lib/utils';

const FLOW_ICONS = {
  MATERIAL: Boxes,
  CENTRAL: Warehouse,
  RETAIL: ShoppingCart,
  WHOLESALE: Building2,
} as const;

interface InventoryFlowLegendProps {
  className?: string;
  compact?: boolean;
}

export function InventoryFlowLegend({ className, compact = false }: InventoryFlowLegendProps) {
  const material = INVENTORY_LAYERS.MATERIAL;
  const central = INVENTORY_LAYERS.CENTRAL;
  const retail = INVENTORY_LAYERS.RETAIL;
  const wholesale = INVENTORY_LAYERS.WHOLESALE;

  if (compact) {
    return (
      <div
        className={cn(
          'flex flex-wrap items-center gap-1.5 text-2xs text-text-secondary',
          className
        )}
      >
        <FlowChip layer="MATERIAL" />
        <ArrowRight className="w-3 h-3 text-text-tertiary shrink-0" />
        <Factory className="w-3 h-3 text-text-tertiary shrink-0" />
        <ArrowRight className="w-3 h-3 text-text-tertiary shrink-0" />
        <FlowChip layer="CENTRAL" />
        <ArrowRight className="w-3 h-3 text-text-tertiary shrink-0" />
        <span className="text-text-tertiary">split</span>
        <FlowChip layer="RETAIL" />
        <span className="text-text-tertiary">/</span>
        <FlowChip layer="WHOLESALE" />
      </div>
    );
  }

  return (
    <div className={cn('rounded-md border border-border bg-canvas p-4 space-y-3', className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold text-text-primary">How inventory flows</h3>
          <p className="text-2xs text-text-secondary mt-0.5">
            Four separate stock pools — raw materials are not mixed with finished product counts.
          </p>
        </div>
        <Link
          href="/inventory/materials"
          className="text-2xs font-medium text-text-primary underline underline-offset-2 decoration-chrome-400 hover:decoration-ink shrink-0"
        >
          Manage raw materials →
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr] gap-3 items-stretch">
        <FlowCard layer="MATERIAL" href="/inventory/materials" />
        <FlowArrow label="Production line" />
        <FlowCard layer="CENTRAL" href="/inventory" />
        <FlowArrow label="Stock transfer" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <FlowCard layer="RETAIL" href="/inventory/transfers" />
          <FlowCard layer="WHOLESALE" href="/inventory/transfers" />
        </div>
      </div>
    </div>
  );
}

function FlowChip({ layer }: { layer: keyof typeof FLOW_ICONS }) {
  const config = INVENTORY_LAYERS[layer];
  const Icon = FLOW_ICONS[layer];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-medium',
        config.bgClass,
        config.colorClass
      )}
    >
      <Icon className="w-3 h-3 shrink-0" />
      {config.shortLabel}
    </span>
  );
}

function FlowCard({
  layer,
  href,
}: {
  layer: keyof typeof FLOW_ICONS;
  href: string;
}) {
  const config = INVENTORY_LAYERS[layer];
  const Icon = FLOW_ICONS[layer];

  return (
    <Link
      href={href}
      className={cn(
        'block rounded-md border p-3 transition-colors hover:bg-surface-hover',
        config.bgClass
      )}
    >
      <div className="flex items-center gap-2 mb-1">
        <Icon className={cn('w-4 h-4 shrink-0', config.colorClass)} />
        <span className={cn('text-xs font-semibold', config.colorClass)}>{config.shortLabel}</span>
        <span className="text-3xs text-text-tertiary ml-auto">Step {config.step}</span>
      </div>
      <p className="text-2xs text-text-secondary leading-snug">{config.description}</p>
    </Link>
  );
}

function FlowArrow({ label }: { label: string }) {
  return (
    <div className="hidden lg:flex flex-col items-center justify-center gap-1 px-1 text-text-tertiary">
      <ArrowRight className="w-4 h-4" />
      <span className="text-3xs whitespace-nowrap">{label}</span>
    </div>
  );
}
