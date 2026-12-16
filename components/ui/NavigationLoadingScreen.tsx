'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

export function PageLoadingScreen() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [isLoading, setIsLoading] = useState(false);
  const [showOverlay, setShowOverlay] = useState(false);
  const [progress, setProgress] = useState(0);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const safetyTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const activeUrlRef = useRef<string>('');

  const stopLoading = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    if (safetyTimeoutRef.current) clearTimeout(safetyTimeoutRef.current);

    setProgress(100);

    setTimeout(() => {
      setIsLoading(false);
      setShowOverlay(false);
      setProgress(0);
    }, 150);
  }, []);

  const startLoading = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    if (safetyTimeoutRef.current) clearTimeout(safetyTimeoutRef.current);

    setIsLoading(true);
    setProgress(20);

    // Show overlay after a tiny 60ms delay so instant transitions don't flicker
    timerRef.current = setTimeout(() => {
      setShowOverlay(true);
    }, 60);

    progressIntervalRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev < 45) return prev + 15;
        if (prev < 75) return prev + 6;
        if (prev < 90) return prev + 2;
        return prev;
      });
    }, 220);

    // Safety timeout: auto-hide after 10 seconds if route change hangs
    safetyTimeoutRef.current = setTimeout(() => {
      stopLoading();
    }, 10000);
  }, [stopLoading]);

  // When pathname or searchParams change, navigation finished!
  useEffect(() => {
    const fullCurrentUrl = `${pathname}${searchParams ? `?${searchParams.toString()}` : ''}`;
    if (activeUrlRef.current && activeUrlRef.current !== fullCurrentUrl) {
      stopLoading();
    }
    activeUrlRef.current = fullCurrentUrl;
  }, [pathname, searchParams, stopLoading]);

  // Global click & history navigation listener
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.defaultPrevented) return;

      const anchor = (e.target as Element)?.closest('a');
      if (!anchor) return;

      const href = anchor.getAttribute('href');
      if (!href) return;

      if (
        href.startsWith('#') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:') ||
        href.startsWith('javascript:')
      ) {
        return;
      }
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      try {
        const targetUrl = new URL(anchor.href, window.location.href);
        if (targetUrl.origin !== window.location.origin) return;

        const currentUrl = new URL(window.location.href);
        if (targetUrl.pathname === currentUrl.pathname && targetUrl.search === currentUrl.search) {
          return;
        }

        startLoading();
      } catch {
        // Ignore invalid URLs
      }
    };

    const handlePopState = () => {
      startLoading();
    };

    document.addEventListener('click', handleClick, { capture: true });
    window.addEventListener('popstate', handlePopState);

    return () => {
      document.removeEventListener('click', handleClick, { capture: true });
      window.removeEventListener('popstate', handlePopState);
    };
  }, [startLoading, stopLoading]);

  if (!isLoading) {
    return null;
  }

  return (
    <div className="absolute inset-0 z-40 pointer-events-none select-none">
      {/* Top progress bar for main content area */}
      <div
        className="absolute top-0 left-0 right-0 h-[3px] bg-accent z-50 transition-all duration-250 ease-out"
        style={{
          width: `${progress}%`,
          boxShadow: '0 0 8px rgba(37, 99, 235, 0.7), 0 0 3px rgba(37, 99, 235, 0.5)',
        }}
      />

      {/* Scoped Page Loading Overlay: only covers the main content area, leaves sidebar and header untouched */}
      {showOverlay && (
        <div className="absolute inset-0 flex items-center justify-center bg-canvas/75 backdrop-blur-[2px] transition-opacity duration-150 animate-in fade-in">
          <div className="bg-surface/95 border border-border rounded-lg shadow-float p-6 flex flex-col items-center gap-3.5 min-w-[240px] max-w-sm text-center">
            {/* Spinning Brand Ring */}
            <div className="relative flex items-center justify-center w-11 h-11">
              <div className="absolute inset-0 rounded-full border-2 border-border border-t-accent animate-spin" />
              <div className="w-7 h-7 rounded-full bg-accent-soft flex items-center justify-center">
                <span className="font-semibold text-xs text-accent font-mono">P</span>
              </div>
            </div>

            {/* Status Label */}
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-text-primary tracking-tight">
                Loading page
              </p>
              <p className="text-xs text-text-secondary">
                Fetching data...
              </p>
            </div>

            {/* Indeterminate animated bar */}
            <div className="w-40 h-1 bg-border/60 rounded-full overflow-hidden mt-0.5">
              <div className="h-full bg-accent rounded-full animate-indeterminate-bar" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
