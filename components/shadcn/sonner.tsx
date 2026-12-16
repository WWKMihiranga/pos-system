"use client"

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

/**
 * Toasts sit on a white surface with ink text; only the leading icon carries the
 * status colour (see PLAN.md §3.4 — never icon colour on same-colour background).
 */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-5 text-ok" />,
        info: <InfoIcon className="size-5 text-text-secondary" />,
        warning: <TriangleAlertIcon className="size-5 text-warn" />,
        error: <OctagonXIcon className="size-5 text-danger" />,
        loading: <Loader2Icon className="size-5 animate-spin text-text-secondary" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-lg !border-border !bg-surface !text-text-primary !shadow-float !font-sans !gap-3 !py-3.5",
          title: "!text-sm !font-semibold",
          description: "!text-sm !text-text-secondary",
          actionButton: "!bg-ink !text-white !rounded-sm !font-semibold",
          cancelButton: "!bg-surface-hover !text-text-primary !rounded-sm",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
