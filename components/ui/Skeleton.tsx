import type { ReactNode } from 'react';

/**
 * Skeletons — UI revamp foundations (study §11 + skeleton-states corpus).
 *
 * A skeleton is shaped like the content it replaces — same card, same rows,
 * same proportions — so the layout never moves when data lands. Every
 * loading surface uses one of these instead of a spinner, a blank, or a
 * flash of zeros. Pulse is motion-safe only (reduced-motion users get a
 * static shape), and the whole block is one polite "Loading" status.
 */

function Shell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        {children}
      </div>
    </div>
  );
}

function Bar({ className = '' }: { className?: string }) {
  return <div className={`rounded bg-neutral-200/80 ${className}`} />;
}

/** One stat in the data band: numeral block + label line, on canvas. */
export function StatSkeleton() {
  return (
    <Shell label="Loading statistics">
      <div className="flex flex-col gap-2">
        <Bar className="h-9 w-24" />
        <Bar className="h-3 w-32" />
      </div>
    </Shell>
  );
}

/** A list of Row-shaped lines inside a card surface. */
export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Shell label="Loading list">
      <div className="card !p-4">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="flex min-h-14 items-center gap-3 border-b border-neutral-200/70 py-2 last:border-b-0"
          >
            <div className="flex-1 space-y-2">
              <Bar className="h-3.5 w-2/5" />
              <Bar className="h-3 w-1/4" />
            </div>
            <Bar className="h-4 w-12" />
          </div>
        ))}
      </div>
    </Shell>
  );
}

/** A chart card: plot area + axis line, in a real .card. */
export function ChartSkeleton() {
  return (
    <Shell label="Loading chart">
      <div className="card">
        <Bar className="mb-4 h-4 w-40" />
        <Bar className="h-48 w-full !rounded-xl" />
        <Bar className="mt-3 h-3 w-full" />
      </div>
    </Shell>
  );
}

/** The quiz question shape (Deslop specimen): stem lines on canvas + four
 * answer rows — no card shell, matching the rebuilt page it precedes. */
export function QuizSkeleton() {
  return (
    <Shell label="Loading question">
      <div>
        <Bar className="mb-5 h-3 w-44" />
        <div className="space-y-3">
          <Bar className="h-4 w-full" />
          <Bar className="h-4 w-11/12" />
          <Bar className="h-4 w-3/5" />
        </div>
        <div className="mt-6 space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Bar key={i} className="h-14 w-full !rounded-lg" />
          ))}
        </div>
      </div>
    </Shell>
  );
}

/** Generic shaped block for one-off surfaces. */
export function SkeletonBlock({ className = '' }: { className?: string }) {
  return (
    <Shell label="Loading">
      <Bar className={className} />
    </Shell>
  );
}
