import { cn } from '@/lib/utils';

/**
 * A placeholder shaped like the content it stands in for, never a spinner in
 * the middle of an empty page. Matching the final layout means nothing jumps
 * when the data lands.
 */
export function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-[var(--radius-control)] bg-surface-sunk',
        className,
      )}
      aria-hidden
      {...props}
    />
  );
}

export function MetricCardSkeleton() {
  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
      <Skeleton className="h-3 w-24" />
      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <Skeleton className="h-7 w-20" />
          <Skeleton className="mt-2 h-3 w-28" />
        </div>
        <Skeleton className="h-7 w-30" />
      </div>
    </div>
  );
}
