'use client';

import { Figure } from '@/components/ui';
import type { ShownImage } from '@/lib/clea-message';

/**
 * Rendering for the images a show_image call surfaced in Clea's
 * conversation — one component, two placements (study §13/§14):
 *  - 'inline' (the floating widget): each figure renders in the message
 *    flow through the foundations Figure primitive;
 *  - 'column' (the /clea page): figures render in the page's figure
 *    column, numbered, through the same primitive — the transcript
 *    carries a CleaFigureReference line in their place.
 * Either way a dead image URL degrades to Figure's designed
 * "Figure unavailable" tile instead of the browser's broken glyph.
 */
export function CleaFigures({ images, startIndex = 0 }: { images: ShownImage[]; startIndex?: number }) {
  if (images.length === 0) return null;
  return (
    <>
      {images.map((img, i) => (
        <Figure
          key={`${img.url}-${i}`}
          src={img.url}
          alt={img.alt}
          caption={img.caption}
          figureLabel={`Figure ${startIndex + i + 1}`}
          className="mt-2"
        />
      ))}
    </>
  );
}

/** The transcript-side marker used on /clea, where the figure itself
 *  renders in the figure column. */
export function CleaFigureReference({ index, caption }: { index: number; caption?: string }) {
  return (
    <p className="mt-2 text-caption font-medium text-text-muted">
      Figure {index + 1}
      {caption ? ` · ${caption}` : ''} — shown in the figure column
    </p>
  );
}
