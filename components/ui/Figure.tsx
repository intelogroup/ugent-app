'use client';

import { useEffect, useState } from 'react';
import { ArrowPathIcon, PhotoIcon } from '@heroicons/react/24/outline';

/**
 * Figure — UI revamp foundations (study §12, the highest-value primitive).
 *
 * Owns the whole life of a question/book image so no surface ever shows the
 * browser's broken-image glyph again:
 *  - the slot reserves its aspect before anything loads (no layout shift);
 *  - while loading it shows a skeleton block, never a blank;
 *  - on error (or a missing src) it renders the designed failure tile —
 *    icon, what happened, and a retry when the caller can provide one;
 *  - the caption line carries the figure label in ink + caption in muted.
 *
 * Plain <img> on purpose: bank figure URLs are arbitrary remote sources and
 * several are already dead; the failure path is a feature, not an edge case.
 */

export interface FigureProps {
  src?: string | null;
  alt: string;
  caption?: string;
  /** e.g. "Figure 1" — rendered ahead of the caption in ink. */
  figureLabel?: string;
  /** Tailwind aspect class for the reserved slot. */
  aspectClassName?: string;
  onRetry?: () => void;
  className?: string;
}

type Phase = 'loading' | 'ready' | 'failed';

export function Figure({
  src,
  alt,
  caption,
  figureLabel,
  aspectClassName = 'aspect-[4/3]',
  onRetry,
  className = '',
}: FigureProps) {
  const [phase, setPhase] = useState<Phase>(src ? 'loading' : 'failed');

  useEffect(() => {
    setPhase(src ? 'loading' : 'failed');
  }, [src]);

  return (
    <figure className={className}>
      <div className={`relative w-full overflow-hidden rounded-xl bg-white ${aspectClassName}`}>
        {phase !== 'failed' && src ? (
          <>
            {phase === 'loading' && (
              <div
                data-testid="figure-loading"
                aria-hidden="true"
                className="absolute inset-0 animate-pulse bg-neutral-100 motion-reduce:animate-none"
              />
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt}
              onLoad={() => setPhase('ready')}
              onError={() => setPhase('failed')}
              className={`h-full w-full object-contain transition-opacity duration-200 ${
                phase === 'ready' ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </>
        ) : (
          <div
            role="img"
            aria-label={`Figure unavailable: ${alt}`}
            className="flex h-full w-full flex-col items-center justify-center gap-2 bg-sunken px-6 text-center"
          >
            <PhotoIcon className="h-6 w-6 text-text-faint" strokeWidth={1.75} aria-hidden="true" />
            <p className="text-ui font-semibold text-ink">Figure unavailable</p>
            <p className="max-w-[38ch] text-caption text-text-muted">
              This question references a chart or image that didn&apos;t load. The stem text is
              complete without it.
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="btn-ghost inline-flex !min-h-9 items-center gap-1.5 px-3 text-[13px]"
              >
                <ArrowPathIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Retry
              </button>
            )}
          </div>
        )}
      </div>
      {(figureLabel || caption) && (
        <figcaption className="mt-2 text-caption text-text-muted">
          {figureLabel && <span className="font-semibold text-ink">{figureLabel} </span>}
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
