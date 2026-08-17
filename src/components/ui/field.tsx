'use client';

import { useId } from 'react';
import { cn } from '@/lib/utils';

export type FieldTone = 'neutral' | 'warn' | 'danger';

const toneClass: Record<FieldTone, string> = {
  neutral: 'text-text-muted',
  warn: 'text-warn',
  danger: 'text-danger',
};

/**
 * A labelled control with its unit, hint and validation message.
 *
 * The unit sits beside the label rather than inside the input as placeholder
 * text: a placeholder disappears the moment someone starts typing, which is
 * exactly when they need to know whether the box wants ppt or ppm.
 */
export function Field({
  label,
  unit,
  hint,
  message,
  tone = 'neutral',
  required,
  children,
  className,
}: {
  label: string;
  unit?: string;
  hint?: string;
  message?: string | null;
  tone?: FieldTone;
  required?: boolean;
  children: (props: {
    id: string;
    'aria-describedby': string | undefined;
  }) => React.ReactNode;
  className?: string;
}) {
  const id = useId();
  const describedBy = message || hint ? `${id}-desc` : undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="flex items-baseline gap-1.5 text-sm">
        <span className="text-text">{label}</span>
        {unit && <span className="text-xs text-text-muted">{unit}</span>}
        {required && (
          <span className="text-xs text-danger" aria-hidden>
            *
          </span>
        )}
      </label>

      {children({ id, 'aria-describedby': describedBy })}

      {(message || hint) && (
        <p id={describedBy} className={cn('text-xs', toneClass[tone])}>
          {message ?? hint}
        </p>
      )}
    </div>
  );
}
