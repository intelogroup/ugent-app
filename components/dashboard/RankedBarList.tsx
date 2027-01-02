/**
 * RankedBarList — UI revamp Dashboard/Analytics PR (study §6).
 *
 * One ranked-bar component, two homes: the dashboard's Current focus
 * (weakest areas) and Analytics coverage (strongest → weakest). Labels
 * are NEVER truncated — a multi-focus label wraps onto a second line
 * instead of clipping mid-string with "…", because the label is the
 * information the row exists to carry. Color encodes exactly one
 * property, supplied by the caller as the row's tone: ink for a normal
 * row, amber for a weakest-group row. Bars are data, not actions — the
 * action accent never fills them (Deslop Tell 3 + §6.05: coverage bars
 * in ink; residuals pass retired the old 'action' bar fill — the tone
 * name remains in the type for caller compatibility and renders ink).
 */

export interface RankedBarRow {
  name: string;
  /** Full label for a shaped display name (e.g. "Primary +3 more") — the tooltip carries the complete set. */
  title?: string;
  detail: string;
  accuracy: number;
  tone: 'action' | 'warning' | 'ink';
  /** Optional next action for the row (Deslop SS6.02: every focus row
   *  carries the study action its number implies). */
  action?: { label: string; href: string };
}

export function RankedBarList({ rows }: { rows: RankedBarRow[] }) {
  return (
    <div className="divide-y divide-neutral-100">
      {rows.map((row) => (
        <div key={row.name} className="py-3.5 first:pt-1 last:pb-0">
          <div className="flex items-start justify-between gap-4">
            <p className="min-w-0 text-sm font-medium leading-snug text-neutral-800" title={row.title}>{row.name}</p>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
              {row.accuracy}%
            </span>
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-4">
            <p className="text-caption text-text-subtle">{row.detail}</p>
            {row.action && (
              <a
                href={row.action.href}
                className="shrink-0 text-caption font-semibold text-action-deep underline decoration-action/40 underline-offset-4 transition-colors hover:text-action"
              >
                {row.action.label}
              </a>
            )}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200/70">
            <div
              className={`h-full rounded-full ${row.tone === 'warning' ? 'bg-amber-500' : 'bg-ink'}`}
              style={{ width: `${row.accuracy}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
