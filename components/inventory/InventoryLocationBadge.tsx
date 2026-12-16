'use client';

import React from 'react';
import { StockLocation } from '@/types';
import { getInventoryLayer, InventoryLayer } from '@/lib/inventory-labels';
import { cn } from '@/lib/utils';

interface InventoryLocationBadgeProps {
  location: InventoryLayer;
  short?: boolean;
  className?: string;
}

export function InventoryLocationBadge({
  location,
  short = false,
  className,
}: InventoryLocationBadgeProps) {
  const config = getInventoryLayer(location);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-2xs font-semibold',
        config.bgClass,
        config.colorClass,
        className
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', config.dotClass)} />
      {short ? config.shortLabel : config.label}
    </span>
  );
}

export function StockLocationBadge({
  location,
  short = true,
  className,
}: {
  location: StockLocation;
  short?: boolean;
  className?: string;
}) {
  return <InventoryLocationBadge location={location} short={short} className={className} />;
}
