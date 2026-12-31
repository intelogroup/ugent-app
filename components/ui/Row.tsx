import type { ReactNode } from 'react';

/**
 * Row — UI revamp foundations (study §9).
 *
 * The one list/table row grammar (tests, sessions, transactions, topics):
 * identity block left (title + muted meta), value and status chip right,
 * 56px minimum height, hairline divider, no card-per-row. Interactive rows
 * get the accent-soft hover and the press scale; static rows render a plain
 * div. Rows live inside a list container that owns the card surface.
 */

export interface RowProps {
  title: ReactNode;
  meta?: ReactNode;
  value?: ReactNode;
  chip?: ReactNode;
  href?: string;
  onClick?: () => void;
  className?: string;
}

export function Row({ title, meta, value, chip, href, onClick, className = '' }: RowProps) {
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui font-medium text-ink">{title}</span>
        {meta ? <span className="block truncate text-caption text-text-muted">{meta}</span> : null}
      </span>
      {value ? (
        <span className="flex-none font-semibold text-ink tabular-nums">{value}</span>
      ) : null}
      {chip ? <span className="flex-none">{chip}</span> : null}
    </>
  );

  const base = `flex min-h-14 w-full items-center gap-3 border-b border-neutral-200/70 px-1 py-2 text-left last:border-b-0 ${className}`;

  if (href) {
    return (
      <a href={href} className={`${base} pressable transition-colors hover:bg-action-soft`}>
        {content}
      </a>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${base} pressable transition-colors hover:bg-action-soft`}>
        {content}
      </button>
    );
  }
  return <div className={base}>{content}</div>;
}
