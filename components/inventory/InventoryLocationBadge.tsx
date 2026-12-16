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
        // Whole label on the layer's soft colour, ink text (no dot, no same-colour text).
        'inline-flex items-center rounded-sm border px-2 py-0.5 text-2xs font-semibold text-text-primary',
        config.softClass,
        className
      )}
    >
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
