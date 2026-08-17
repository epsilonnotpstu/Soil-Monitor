'use client';

import type * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Form controls sized for a phone held one-handed in a field.
 *
 * 44px minimum height throughout — the smallest target that is reliably hit
 * without looking, which matters when the other hand is holding a probe.
 */
export function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-base text-text',
        'transition-colors duration-150 ease-out placeholder:text-text-muted/60',
        'focus:border-accent disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

/**
 * A numeric field.
 *
 * `inputMode="decimal"` raises the numeric keypad on Android without the
 * spinner arrows and scroll-wheel hazards of `type="number"`, which can silently
 * change a value when the page scrolls under a focused field. The value stays a
 * string here and is parsed once, at submit, by the Zod schema.
 */
export function NumberInput({
  className,
  ...props
}: React.ComponentProps<'input'>) {
  return (
    <Input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      className={cn('numeric', className)}
      {...props}
    />
  );
}

export function TextArea({
  className,
  ...props
}: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'min-h-20 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 py-2 text-base text-text',
        'transition-colors duration-150 ease-out placeholder:text-text-muted/60',
        'focus:border-accent disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
