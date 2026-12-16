'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

type ModalPortalProps = {
  open: boolean;
  children: React.ReactNode;
};

/** Renders modals on document.body so fixed overlays cover the full viewport. */
export function ModalPortal({ open, children }: ModalPortalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open || !mounted) return null;
  return createPortal(children, document.body);
}
