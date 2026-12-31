/**
 * The avatar tile's presentation state (UI revamp, study §14 / Ruling 8).
 *
 * The FlashHead/meter lifecycle lives in components/FloatingAvatar.tsx;
 * this module only decides which designed state the contained tile shows
 * for a given set of lifecycle signals, so the mapping is testable in
 * isolation. Precedence is deliberate:
 *  - capped beats everything — at the minute cap the face never starts
 *    and the student must see the cap message + upgrade path, not a
 *    spinner (PR #8/#9 behavior, preserved exactly);
 *  - connecting beats speaking/listening — a (re)connect in progress is
 *    the honest state even if the mic is already open;
 *  - speaking (the streamed face is talking) beats listening.
 */
export type AvatarTilePhase = 'idle' | 'connecting' | 'listening' | 'speaking' | 'capped';

export interface AvatarTileSignals {
  /** Non-null when the meter refused the session (402 at cap). */
  capMessage: string | null;
  /** Metered-session lifecycle mirror. */
  sessionState: 'idle' | 'starting' | 'live' | 'blocked';
  /** FlashHead face-socket lifecycle mirror. */
  faceState: 'down' | 'connecting' | 'live';
  /** Mic is capturing (the student may speak). */
  micActive: boolean;
  /** The face is streaming speech frames right now. */
  speaking: boolean;
}

export function deriveAvatarTilePhase(signals: AvatarTileSignals): AvatarTilePhase {
  if (signals.capMessage) return 'capped';
  if (signals.sessionState === 'starting' || signals.faceState === 'connecting') return 'connecting';
  if (signals.speaking) return 'speaking';
  if (signals.micActive) return 'listening';
  return 'idle';
}

export const AVATAR_TILE_PHASE_LABEL: Record<AvatarTilePhase, string> = {
  idle: 'Idle',
  connecting: 'Connecting…',
  listening: 'Listening…',
  speaking: 'Speaking…',
  capped: 'Live minutes used up',
};

/** DOM id of the slot the conversation surface renders for the tile. */
export const AVATAR_TILE_SLOT_ID = 'clea-avatar-tile-slot';
