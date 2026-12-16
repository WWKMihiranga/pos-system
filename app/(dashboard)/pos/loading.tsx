import React from 'react';
import { Skeleton } from '@/components/shadcn/skeleton';

/** Till-shaped placeholder: product grid + cart column (cart is a bar on phones). */
export default function PosLoading() {
  return (
    <div className="flex h-full flex-col gap-4 p-3 sm:p-4 lg:flex-row" aria-busy="true" aria-label="Loading till">
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <Skeleton className="h-11 w-full" />
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-24 shrink-0 bg-chrome-100/70" />
          ))}
        </div>
        <div className="grid flex-1 grid-cols-2 content-start gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="space-y-2 rounded-lg border border-border bg-surface p-3">
              <Skeleton className="aspect-square w-full bg-chrome-100/70" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      </div>
      <div className="hidden w-full shrink-0 flex-col gap-3 rounded-lg border border-border bg-surface p-4 lg:flex lg:w-[24rem]">
        <Skeleton className="h-6 w-32" />
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full bg-chrome-100/70" />
        ))}
        <div className="mt-auto space-y-2">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-13 w-full" />
        </div>
      </div>
    </div>
  );
}
