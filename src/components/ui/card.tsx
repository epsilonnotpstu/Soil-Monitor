import type * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Cards sit on a colour-washed ground, so they are slightly translucent rather
 * than opaque rectangles punched out of it. Separation still comes from a
 * hairline and a tone shift — never a drop shadow, which is reserved for
 * popovers.
 */
export function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card"
      className={cn(
        'surface-glass rounded-[var(--radius-card)] border border-border',
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn('flex flex-col gap-1 px-4 pt-4', className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: React.ComponentProps<'h2'>) {
  return (
    // h2, not h3: a card sits directly under the page's h1, and skipping a
    // level breaks the document outline screen readers navigate by.
    <h2
      data-slot="card-title"
      className={cn('text-sm font-semibold text-text', className)}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.ComponentProps<'p'>) {
  return (
    <p
      data-slot="card-description"
      className={cn('text-xs text-text-muted', className)}
      {...props}
    />
  );
}

export function CardContent({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div data-slot="card-content" className={cn('p-4', className)} {...props} />
  );
}

export function CardFooter({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        'flex items-center gap-2 border-t border-border px-4 py-3',
        className,
      )}
      {...props}
    />
  );
}
