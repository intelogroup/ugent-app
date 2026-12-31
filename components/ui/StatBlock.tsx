import type { ReactNode } from 'react';

/**
 * StatBlock — UI revamp foundations (study §7, Ruling 6).
 *
 * The dashboard numeral grammar: value in the display face at the stat size,
 * tabular figures so digits never dance, label below in muted caption, delta
 * line beneath the label (direction sign + comparison, supplied by the
 * caller — the block never invents a delta). Sparkline slot sits at the
 * value's baseline on the right; it is the only chart a stat may carry.
 * No per-stat icon chip.
 */

export interface StatBlockProps {
  label: string;
  value: ReactNode;
  delta?: ReactNode;
  sparkline?: ReactNode;
  className?: string;
}

export function StatBlock({ label, value, delta, sparkline, className = '' }: StatBlockProps) {
  return (
    <div className={`stat-card flex flex-col gap-1 ${className}`}>
      <div className="flex items-end justify-between gap-3">
        <span className="font-display text-stat font-semibold leading-none text-ink tabular-nums">
          {value}
        </span>
        {sparkline}
      </div>
      <span className="text-caption text-text-muted">{label}</span>
      {delta ? <div className="text-caption">{delta}</div> : null}
    </div>
  );
}
