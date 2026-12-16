import React from 'react';
import { cn } from '@/lib/utils';
import { fieldClasses } from '@/components/ui/field-styles';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(fieldClasses, 'placeholder:text-text-tertiary', className)}
      {...props}
    />
  )
);
Input.displayName = 'Input';

/** Upgraded dropdown, same API as the old native Select — see SelectField.tsx. */
export { Select } from '@/components/ui/SelectField';
