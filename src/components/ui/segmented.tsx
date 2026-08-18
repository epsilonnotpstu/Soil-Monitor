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
 *
 * The selected option is filled with the accent rather than merely raised,
 * because on a phone in daylight a tone shift alone is close to invisible.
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
        'inline-flex min-h-8 items-center justify-center rounded-[4px] border border-transparent px-3 text-sm text-text-muted transition-colors duration-150 ease-out',
        'hover:bg-accent-tint hover:text-accent-ink',
        'data-[state=on]:border-transparent data-[state=on]:bg-accent data-[state=on]:font-medium data-[state=on]:text-accent-contrast',
        className,
      )}
      {...props}
    />
  );
}
