import React from 'react';
import { cn } from '@/lib/utils';

type BadgeVariant = 'success' | 'warning' | 'danger' | 'neutral';

/**
 * Status badge: neutral surface + ink text, status colour carried by a small dot
 * (or by the badge's own icon when it has one). Avoids the pastel-pill-with-
 * same-colour-text look. Variant names are unchanged from the original.
 */
const variantClasses: Record<BadgeVariant, string> = {
  success: 'before:bg-ok [&>svg]:text-ok',
  warning: 'before:bg-warn-dot [&>svg]:text-warn',
  danger: 'border-danger-soft-border before:bg-danger [&>svg]:text-danger',
  neutral: 'text-text-secondary before:hidden',
};

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({ variant = 'neutral', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-sm border border-border bg-surface px-2 py-0.5 text-xs font-medium leading-normal text-text-primary',
        "before:size-1.5 before:shrink-0 before:rounded-full before:content-['']",
        'has-[>svg]:before:hidden',
        variantClasses[variant],
        className
      )}
      {...props}
    />
  );
}
