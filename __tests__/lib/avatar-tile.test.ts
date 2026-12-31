/**
 * Avatar tile phase derivation (UI revamp, Ruling 8). The tile's five
 * designed states are derived, never stored: capped outranks everything
 * (the face must not start at cap — PR #8/#9 behavior), then connecting,
 * speaking, listening, idle.
 */
import { deriveAvatarTilePhase } from '@/lib/avatar-tile';

const base = {
  capMessage: null,
  sessionState: 'idle' as const,
  faceState: 'down' as const,
  micActive: false,
  speaking: false,
};

describe('deriveAvatarTilePhase', () => {
  it('is capped whenever a cap message is present, whatever else is true', () => {
    expect(
      deriveAvatarTilePhase({ ...base, capMessage: 'Trial minutes used up.', sessionState: 'blocked' }),
    ).toBe('capped');
    expect(
      deriveAvatarTilePhase({ ...base, capMessage: 'x', faceState: 'live', speaking: true }),
    ).toBe('capped');
  });

  it('is connecting while the metered session or the face socket is starting', () => {
    expect(deriveAvatarTilePhase({ ...base, sessionState: 'starting' })).toBe('connecting');
    expect(deriveAvatarTilePhase({ ...base, sessionState: 'live', faceState: 'connecting' })).toBe(
      'connecting',
    );
  });

  it('is speaking while frames stream, listening while the mic is live, idle otherwise', () => {
    expect(deriveAvatarTilePhase({ ...base, faceState: 'live', speaking: true })).toBe('speaking');
    expect(deriveAvatarTilePhase({ ...base, faceState: 'live', micActive: true })).toBe('listening');
    expect(deriveAvatarTilePhase({ ...base, faceState: 'live' })).toBe('idle');
    expect(deriveAvatarTilePhase(base)).toBe('idle');
  });

  it('speaking outranks listening when both are true', () => {
    expect(
      deriveAvatarTilePhase({ ...base, faceState: 'live', speaking: true, micActive: true }),
    ).toBe('speaking');
  });
});
