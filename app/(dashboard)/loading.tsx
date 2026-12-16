import React from 'react';

export default function DashboardLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Page Header Skeleton */}
      <div className="flex items-center justify-between pb-2 border-b border-border/50">
        <div className="space-y-2">
          <div className="h-6 w-48 bg-border/60 rounded-sm" />
          <div className="h-3.5 w-72 bg-border/40 rounded-sm" />
        </div>
        <div className="h-8 w-28 bg-border/40 rounded-sm" />
      </div>

      {/* Metric Cards Skeleton Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <div
            key={i}
            className="p-4 rounded-md border border-border bg-surface shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-24 bg-border/50 rounded-sm" />
              <div className="h-6 w-6 bg-border/30 rounded-full" />
            </div>
            <div className="h-7 w-32 bg-border/70 rounded-sm" />
            <div className="h-3 w-40 bg-border/30 rounded-sm" />
          </div>
        ))}
      </div>

      {/* Main Content Area Skeleton */}
      <div className="p-5 rounded-md border border-border bg-surface shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="h-5 w-36 bg-border/60 rounded-sm" />
          <div className="h-8 w-24 bg-border/40 rounded-sm" />
        </div>
        <div className="space-y-3 pt-2">
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between py-2 border-b border-border/40 last:border-b-0"
            >
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 bg-border/40 rounded-sm" />
                <div className="space-y-1.5">
                  <div className="h-4 w-48 bg-border/60 rounded-sm" />
                  <div className="h-3 w-32 bg-border/30 rounded-sm" />
                </div>
              </div>
              <div className="h-4 w-20 bg-border/40 rounded-sm" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
