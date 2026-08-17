'use client';

import * as ToggleGroupPrimitive from '@radix-ui/react-toggle-group';
import type * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Segmented control — every option visible at once.
 *
 * Used wherever the choice is small and getting it wrong is costly. Sample type
 * on the reference entry form is the motivating case: it is the field observers
 * get wrong most often, and a dropdown hides the alternatives behind a tap.
 */
export function Segmented({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      className={cn(
        'inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-border bg-surface-sunk p-1',
        className,
      )}
      {...props}
    />
  );
}

export function SegmentedItem({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      className={cn(
        'inline-flex min-h-8 items-center justify-center rounded-[4px] px-3 text-sm text-text-muted transition-colors duration-150 ease-out',
        'hover:text-text data-[state=on]:bg-surface data-[state=on]:text-text data-[state=on]:shadow-none',
        'data-[state=on]:border data-[state=on]:border-border',
        className,
      )}
      {...props}
    />
  );
}
