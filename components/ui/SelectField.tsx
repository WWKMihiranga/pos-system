'use client';

import React, { useCallback, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/shadcn/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/shadcn/command';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';
import { fieldClasses } from '@/components/ui/field-styles';

/**
 * Drop-in replacement for the original `Select` (same props as a native <select>).
 *
 * - A real native <select> is ALWAYS rendered and owns value/onChange/ref/name/id,
 *   so every existing `onChange={(e) => …e.target.value…}` keeps working unchanged.
 * - Mouse/keyboard devices: the native element is visually hidden and a styled list
 *   (keyboard navigation, check mark, search box for long lists) drives it by setting
 *   its value and dispatching a real `change` event — React fires the same onChange.
 * - Touch devices: the native element is shown (restyled) so phones keep the fast,
 *   accessible OS picker.
 */

const SEARCH_THRESHOLD = 8;

type OptionModel = {
  value: string;
  label: React.ReactNode;
  text: string;
  disabled: boolean;
};

function textOf(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

function collectOptions(children: React.ReactNode, out: OptionModel[] = []): OptionModel[] {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const props = child.props as {
      value?: string | number | readonly string[];
      children?: React.ReactNode;
      disabled?: boolean;
    };
    if (child.type === 'option') {
      const text = textOf(props.children);
      out.push({
        value: props.value !== undefined ? String(props.value) : text,
        label: props.children,
        text,
        disabled: Boolean(props.disabled),
      });
    } else if (child.type === React.Fragment || child.type === 'optgroup') {
      collectOptions(props.children, out);
    }
  });
  return out;
}


export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  /** "compact" for filter bars and table toolbars. */
  density?: 'default' | 'compact';
  /** Text for the search box shown on long lists (desktop). */
  searchPlaceholder?: string;
}

const nativeValueSetter =
  typeof window !== 'undefined'
    ? Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
    : undefined;

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, children, density = 'default', searchPlaceholder = 'Search…', disabled, ...nativeProps },
  forwardedRef
) {
  const isFinePointer = useMediaQuery('(hover: hover) and (pointer: fine)', false);
  const nativeRef = useRef<HTMLSelectElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const listId = useId();

  const options = useMemo(() => collectOptions(children), [children]);

  // Track the value for uncontrolled usage (defaultValue); controlled uses props.value.
  const [uncontrolledValue, setUncontrolledValue] = useState<string>(() =>
    nativeProps.defaultValue !== undefined ? String(nativeProps.defaultValue) : options[0]?.value ?? ''
  );
  const currentValue = nativeProps.value !== undefined ? String(nativeProps.value) : uncontrolledValue;
  const selected = options.find((o) => o.value === currentValue);
  const isPlaceholder = !selected || selected.value === '';

  const setRefs = useCallback(
    (node: HTMLSelectElement | null) => {
      nativeRef.current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [forwardedRef]
  );

  const choose = (value: string) => {
    const el = nativeRef.current;
    setOpen(false);
    if (!el || value === currentValue) return;
    nativeValueSetter?.call(el, value);
    el.dispatchEvent(new Event('change', { bubbles: true }));
    if (nativeProps.value === undefined) setUncontrolledValue(value);
    triggerRef.current?.focus();
  };

  const densityClass = density === 'compact' ? 'min-h-9 py-1.5' : '';

  if (!isFinePointer) {
    return (
      <select
        ref={setRefs}
        disabled={disabled}
        className={cn(fieldClasses, 'select-native', densityClass, isPlaceholder && 'text-text-tertiary', className)}
        {...nativeProps}
        onChange={(e) => {
          if (nativeProps.value === undefined) setUncontrolledValue(e.target.value);
          nativeProps.onChange?.(e);
        }}
      >
        {children}
      </select>
    );
  }

  const searchable = options.length > SEARCH_THRESHOLD;
  // cmdk matches on `value`; make it unique and searchable by label + raw value.
  const itemKey = (o: OptionModel, i: number) => `${o.text} ${o.value} #${i}`;
  const selectedIndex = options.findIndex((o) => o.value === currentValue);

  return (
    <>
      {/* Real select: owns value/onChange/ref/name/id. Hidden from view and from AT. */}
      <select
        ref={setRefs}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        {...nativeProps}
        // The id belongs to the visible trigger so <label htmlFor> names and focuses it.
        id={undefined}
        onFocus={() => triggerRef.current?.focus()}
        onChange={(e) => {
          if (nativeProps.value === undefined) setUncontrolledValue(e.target.value);
          nativeProps.onChange?.(e);
        }}
      >
        {children}
      </select>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            ref={triggerRef}
            id={nativeProps.id}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-haspopup="listbox"
            aria-label={nativeProps['aria-label']}
            aria-invalid={nativeProps['aria-invalid']}
            disabled={disabled}
            title={selected?.text || undefined}
            className={cn(
              fieldClasses,
              densityClass,
              'flex items-center justify-between gap-2 text-left',
              open && 'border-ink ring-3 ring-ink/10',
              className
            )}
          >
            <span className={cn('min-w-0 flex-1 truncate', isPlaceholder && 'text-text-tertiary')}>
              {selected ? selected.label : ' '}
            </span>
            <ChevronDown
              aria-hidden
              className={cn(
                'size-4.5 shrink-0 text-chrome-500 transition-transform duration-150',
                open && 'rotate-180'
              )}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          id={listId}
          align="start"
          sideOffset={6}
          className="w-(--radix-popover-trigger-width) min-w-48 overflow-hidden rounded-md border-border p-0 shadow-float"
          onOpenAutoFocus={(e) => {
            // Let cmdk own focus (search box, or the list for short lists).
            if (!searchable) e.preventDefault();
          }}
        >
          <Command
            defaultValue={selectedIndex >= 0 ? itemKey(options[selectedIndex], selectedIndex) : undefined}
            className="rounded-md"
            loop
            ref={(node) => {
              if (node && !searchable) node.focus();
            }}
            tabIndex={searchable ? undefined : -1}
          >
            {searchable && <CommandInput placeholder={searchPlaceholder} className="h-11 text-sm" />}
            <CommandList className="max-h-72 p-1">
              <CommandEmpty className="py-6 text-center text-sm text-text-secondary">No matches</CommandEmpty>
              <CommandGroup className="p-0">
                {options.map((o, i) => {
                  const isSelected = o.value === currentValue;
                  return (
                    <CommandItem
                      key={itemKey(o, i)}
                      value={itemKey(o, i)}
                      disabled={o.disabled}
                      onSelect={() => choose(o.value)}
                      className={cn(
                        'flex min-h-10 cursor-pointer items-center gap-2 rounded-sm px-2.5 py-2 text-sm text-text-primary',
                        'data-[selected=true]:bg-chrome-100',
                        o.value === '' && 'text-text-secondary',
                        isSelected && 'font-semibold'
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">{o.label || ' '}</span>
                      <Check
                        aria-hidden
                        className={cn('size-4 shrink-0 text-ink', isSelected ? 'opacity-100' : 'opacity-0')}
                      />
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </>
  );
});
