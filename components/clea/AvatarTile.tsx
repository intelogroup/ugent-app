'use client';

import { ReactNode } from 'react';
import Link from 'next/link';
import {
  AVATAR_TILE_PHASE_LABEL,
  type AvatarTilePhase,
} from '@/lib/avatar-tile';

/**
 * The contained avatar tile (Ruling 8): a fixed-aspect tile that lives
 * inside the conversation layout — at the head of the Clea panel/page,
 * transcript below — and never floats over content. FloatingAvatar owns
 * the session/face logic and renders its media stack as this tile's
 * children; this component owns only the designed states (study §14):
 *  - idle / connecting / listening / speaking: quiet status line under
 *    the media, phase shown by label, not by layout changes;
 *  - capped: the media rests under an overlay carrying the meter's cap
 *    message and the upgrade path — the face never starts at cap
 *    (PR #8/#9 behavior), and text Clea keeps working below.
 */
export interface AvatarTileProps {
  phase: AvatarTilePhase;
  /** The meter's 402 message, shown verbatim in the capped state. */
  capMessage?: string | null;
  /** Secondary status line (e.g. a face-drop notice). */
  notice?: string | null;
  /** Media stack (idle video + face canvas) rendered by FloatingAvatar. */
  children: ReactNode;
  /** Tile controls (close / replay / mic) rendered by FloatingAvatar. */
  controls?: ReactNode;
  /** Minutes left for live sessions, from the meter's start response. */
  minutesRemaining?: number | null;
}

export function AvatarTile({ phase, capMessage, notice, children, controls, minutesRemaining }: AvatarTileProps) {
  const capped = phase === 'capped';
  // State by treatment (Deslop SS6.15): a still frame is idle; the accent
  // ring is listening; a softened accent ring is speaking. The caption
  // below the media names the phase for anyone who cannot see the ring.
  const frameRing =
    phase === 'listening'
      ? ' ring-2 ring-action'
      : phase === 'speaking'
        ? ' ring-2 ring-action/50'
        : '';
  return (
    <div data-testid="avatar-tile" className="mx-auto w-full max-w-[300px]">
      <div className="mb-2 flex items-baseline justify-between">
        <p className="text-sm font-semibold text-ink">
          Clea <span className="font-medium text-text-muted">· Live</span>
        </p>
        {typeof minutesRemaining === 'number' && (
          <p className="text-micro tabular-nums text-text-muted">{minutesRemaining} min left</p>
        )}
      </div>
      <div className={`relative aspect-[4/5] w-full overflow-hidden rounded-[20px] bg-neutral-800 shadow-float${frameRing}`}>
        {children}
        {capped && (
          <div
            role="alert"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/95 px-5 text-center"
          >
            <p className="text-ui font-semibold text-ink">{AVATAR_TILE_PHASE_LABEL.capped}</p>
            <p className="text-caption leading-relaxed text-text-muted">
              {capMessage ??
                'You have used all of your live avatar minutes for now. Text-mode Clea and the quiz are still available.'}
            </p>
            <Link href="/pricing" className="btn-primary inline-flex items-center px-4 text-[13px]">
              View plans
            </Link>
          </div>
        )}
        {controls}
      </div>
      <p aria-live="polite" className="mt-2 text-center text-caption font-medium text-text-muted">
        {capped ? AVATAR_TILE_PHASE_LABEL.capped : AVATAR_TILE_PHASE_LABEL[phase]}
        {notice && !capped ? ` · ${notice}` : ''}
      </p>
    </div>
  );
}
