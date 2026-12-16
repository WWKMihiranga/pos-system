import React from 'react';
import { cn } from '@/lib/utils';

type BadgeVariant = 'success' | 'warning' | 'danger' | 'neutral';

/**
 * Status badge: the whole label sits on its status colour (a soft tint with a matching
 * border). Text and icons stay ink, never the badge's own colour family, and there is
 * no dot in front of the word. Variant names are unchanged from the original.
 */
const variantClasses: Record<BadgeVariant, string> = {
  success: 'border-ok-border bg-ok-soft',
  warning: 'border-warn-border bg-warn-soft',
  danger: 'border-danger-soft-border bg-danger-soft',
  neutral: 'border-border bg-surface text-text-secondary',
};

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ variant = 'neutral', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-medium leading-normal text-text-primary [&>svg]:text-text-primary',
        variantClasses[variant],
        className
      )}
      {...props}
    />
  );
}
