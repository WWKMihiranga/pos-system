import React from 'react';
import { Building2, Factory, Landmark, Store } from 'lucide-react';
import { cn } from '@/lib/utils';

export type Channel = 'RETAIL' | 'WHOLESALE' | 'CENTRAL' | 'MAIN';

/**
 * Consistent identification for sales channels, stock pools and cash trays.
 * Neutral chip, coloured edge + coloured glyph on a white tile — the icon never
 * sits on a background of its own colour family (PLAN.md §3.4).
 */
const CHANNELS: Record<Channel, { label: string; icon: React.ElementType; edge: string; glyph: string }> = {
  RETAIL: { label: 'Retail', icon: Store, edge: 'border-l-retail', glyph: 'text-retail' },
  WHOLESALE: { label: 'Wholesale', icon: Building2, edge: 'border-l-wholesale', glyph: 'text-wholesale' },
  CENTRAL: { label: 'Central', icon: Factory, edge: 'border-l-central', glyph: 'text-central' },
  MAIN: { label: 'Main cash', icon: Landmark, edge: 'border-l-central', glyph: 'text-central' },
};

interface ChannelTagProps {
  channel: Channel;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function ChannelTag({ channel, label, size = 'sm', className }: ChannelTagProps) {
  const config = CHANNELS[channel];
  const Icon = config.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-sm border border-border border-l-[3px] bg-surface font-semibold text-text-primary',
        size === 'sm' ? 'h-6 px-2 text-xs' : 'h-8 px-2.5 text-sm',
        config.edge,
        className
      )}
    >
      <Icon className={cn(size === 'sm' ? 'size-3.5' : 'size-4', config.glyph)} aria-hidden />
      {label ?? config.label}
    </span>
  );
}
