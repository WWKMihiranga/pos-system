import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/Card';

type StatTone = 'neutral' | 'success' | 'danger' | 'accent' | 'central' | 'retail' | 'wholesale';

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  subValue?: React.ReactNode;
  icon: LucideIcon;
  tone?: StatTone;
  className?: string;
}

const toneClasses: Record<StatTone, string> = {
  neutral: 'text-text-secondary',
  success: 'text-success',
  danger: 'text-danger',
  accent: 'text-accent',
  central: 'text-central',
  retail: 'text-retail',
  wholesale: 'text-wholesale',
};

/** Channel tones: coloured glyph + top edge, figure stays ink (PLAN §3.4). */
const channelEdge: Partial<Record<StatTone, string>> = {
  central: 'border-t-[3px] border-t-central pt-[14px]',
  retail: 'border-t-[3px] border-t-retail pt-[14px]',
  wholesale: 'border-t-[3px] border-t-wholesale pt-[14px]',
};

export function StatCard({ label, value, subValue, icon: Icon, tone = 'neutral', className }: StatCardProps) {
  return (
    <Card className={cn('p-4', channelEdge[tone], className)}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-text-secondary">{label}</span>
        <Icon className={cn('w-4 h-4 shrink-0', toneClasses[tone])} strokeWidth={2} />
      </div>
      <div
        className={cn(
          'text-2xl font-semibold mt-2 tabular-nums',
          tone === 'neutral' || tone in channelEdge ? 'text-text-primary' : toneClasses[tone]
        )}
      >
        {value}
      </div>
      {subValue && <div className="text-xs text-text-secondary mt-1">{subValue}</div>}
    </Card>
  );
}
