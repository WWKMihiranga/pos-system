import React from 'react';
import { cn } from '@/lib/utils';

type BadgeVariant = 'success' | 'warning' | 'danger' | 'neutral';

const variantClasses: Record<BadgeVariant, string> = {
  success: 'bg-success-soft text-success border-success-soft-border',
  warning: 'bg-accent-soft text-accent border-accent-soft-border',
  danger: 'bg-danger-soft text-danger border-danger-soft-border',
  neutral: 'bg-surface-hover text-text-secondary border-border',
};

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ variant = 'neutral', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-xs font-medium leading-normal',
        variantClasses[variant],
        className
      )}
      {...props}
    />
  );
}
