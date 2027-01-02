/**
 * Sparkline — UI revamp Dashboard/Analytics PR (study §5).
 *
 * A word-sized trend for the StatBlock sparkline slot: the caller's data
 * as one INK polyline with the latest point dotted in the accent (Deslop
 * Tell 3/§6.05 — the line is data, the accent marks "now"). The domain
 * is fixed at 0–100 because the values are percents — a sparkline that
 * rescales to its own min/max would lie about the size of a change
 * (Tufte: bars and lines start at zero). Fewer than two points draw no
 * line; a single point still dots.
 */

export interface SparklineProps {
  points: number[];
  width?: number;
  height?: number;
  className?: string;
}

export function Sparkline({ points, width = 96, height = 28, className = '' }: SparklineProps) {
  if (points.length === 0) return null;

  const pad = 3;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const coords = points.map((raw, i) => {
    const value = Math.min(100, Math.max(0, raw));
    const x = points.length > 1 ? pad + (i / (points.length - 1)) * innerW : width / 2;
    const y = pad + (1 - value / 100) * innerH;
    return [x, y] as const;
  });
  const [lastX, lastY] = coords[coords.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className={`shrink-0 text-ink ${className}`}
    >
      {coords.length > 1 && (
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          points={coords.map(([x, y]) => `${x},${y}`).join(' ')}
        />
      )}
      <circle cx={lastX} cy={lastY} r={2.5} fill="var(--color-action)" />
    </svg>
  );
}
