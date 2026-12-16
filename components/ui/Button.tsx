import React from 'react';
import { Slot } from 'radix-ui';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/**
 * App button. Variant and size names are unchanged from the original component
 * (primary | secondary | ghost | danger, sm | md | lg) so every existing call
 * site keeps working; xl / icon / icon-sm are additive.
 *
 * Colour rule (PLAN.md §3.4): icons inherit the text colour, which is never in
 * the same colour family as the button background.
 */
export const buttonVariants = cva(
  [
    'relative inline-flex items-center justify-center whitespace-nowrap font-semibold select-none',
    'transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out',
    'active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 disabled:active:translate-y-0',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
    '[&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary: 'bg-ink text-white shadow-raise hover:bg-chrome-800',
        secondary:
          'border border-border-strong bg-surface text-text-primary hover:border-chrome-400 hover:bg-chrome-50',
        ghost: 'text-text-secondary hover:bg-surface-hover hover:text-text-primary',
        danger: 'bg-danger text-white shadow-raise hover:bg-danger/90',
      },
      // Sizes raised in Phase 2 (client: "clickable elements should be larger").
      size: {
        sm: 'h-9 gap-1.5 rounded-sm px-3.5 text-sm pointer-coarse:h-11 pointer-coarse:px-4',
        md: 'h-11 gap-2 rounded-md px-4.5 text-sm pointer-coarse:h-12',
        lg: 'h-13 gap-2 rounded-md px-6 text-base',
        xl: 'h-15 gap-2.5 rounded-md px-7 text-lg',
        icon: 'size-11 rounded-md pointer-coarse:size-12',
        'icon-sm': 'size-9 rounded-sm pointer-coarse:size-11',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
);

type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>['variant']>;
type ButtonSize = NonNullable<VariantProps<typeof buttonVariants>['size']>;

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Render the child element (e.g. a Next <Link>) with button styling. */
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', asChild = false, className, ...props }, ref) => {
    const Comp = asChild ? Slot.Root : 'button';
    return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
  }
);
Button.displayName = 'Button';
