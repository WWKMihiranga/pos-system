import React from 'react';
import { cn } from '@/lib/utils';

const fieldBase = [
  'w-full rounded-sm border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary',
  'outline-none transition-[border-color,box-shadow] duration-150',
  'hover:border-chrome-400',
  'focus:border-ink focus:ring-3 focus:ring-ink/10',
  'aria-invalid:border-danger aria-invalid:ring-danger/15',
  'disabled:cursor-not-allowed disabled:bg-canvas disabled:opacity-60',
  // Taller hit area on touch devices (text stays 16px there — see globals.css).
  'pointer-coarse:min-h-11',
].join(' ');

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(fieldBase, 'placeholder:text-text-tertiary', className)}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select ref={ref} className={cn(fieldBase, 'pr-8', className)} {...props} />
  )
);
Select.displayName = 'Select';
