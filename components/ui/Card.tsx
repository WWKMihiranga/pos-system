import React from 'react';
import { cn } from '@/lib/utils';

/** Flat surface; depth comes from contrast with the canvas, not drop shadows. */
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-md border border-border bg-surface', className)}
      {...props}
    />
  );
}
