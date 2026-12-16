'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

export function PageLoadingScreen() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [isLoading, setIsLoading] = useState(false);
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
      setProgress(0);
    }, 150);
  }, []);

  const startLoading = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    if (safetyTimeoutRef.current) clearTimeout(safetyTimeoutRef.current);

    setIsLoading(true);
    setProgress(20);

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

  // A thin brand-red bar along the very top — no overlay, the page stays usable.
  return (
    <div
      role="progressbar"
      aria-label="Loading page"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] select-none print:hidden"
    >
      <div
        className="h-full origin-left bg-brand transition-[width] duration-200 ease-out motion-reduce:transition-none"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
