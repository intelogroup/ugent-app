import type { ReactNode } from 'react';

/**
 * Chip — UI revamp foundations (study §10).
 *
 * Small value/status chips only (counts, statuses, plan names). Never a
 * filter control — filters are the Tabs grammar or a select. Tones map to
 * the status system; `accent` is for values tied to the current selection,
 * not decoration.
 */

export type ChipTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

const TONE_CLASS: Record<ChipTone, string> = {
  neutral: 'bg-neutral-100 text-text-muted',
  accent: 'bg-action-tint text-action-deep',
  success: 'bg-emerald-50 text-emerald-700',
  warning: 'bg-amber-50 text-amber-700',
  danger: 'bg-danger-tint text-danger',
};

export interface ChipProps {
  tone?: ChipTone;
  className?: string;
  children: ReactNode;
}

export function Chip({ tone = 'neutral', className = '', children }: ChipProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-caption font-semibold tabular-nums ${TONE_CLASS[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
