import { describe, it, expect } from 'vitest';
import {
  computeUsageState,
  sessionSeconds,
  type AvatarSession,
  type Entitlement,
} from '@/lib/billing/entitlement';

const NOW = new Date('2026-12-15T12:00:00Z');

function ent(overrides: Partial<Entitlement> = {}): Entitlement {
  return {
    userId: 'user-1',
    planId: 'free',
    status: 'none',
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    currentPeriodStart: null,
    currentPeriodEnd: null,
    trialMinutesGranted: 15,
    trialGrantedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

function session(overrides: Partial<AvatarSession> = {}): AvatarSession {
  const started = overrides.startedAt ?? '2026-12-15T10:00:00Z';
  return {
    id: Math.random().toString(36).slice(2),
    userId: 'user-1',
    bucket: 'trial',
    startedAt: started,
    endedAt: '2026-12-15T10:10:00Z',
    durationSeconds: 600,
    ...overrides,
  };
}

const closedSession = (
  bucket: 'trial' | 'plan',
  seconds: number,
  startedAt = '2026-12-15T08:00:00Z',
): AvatarSession => {
  const start = Date.parse(startedAt);
  return {
    id: Math.random().toString(36).slice(2),
    userId: 'user-1',
    bucket,
    startedAt,
    endedAt: new Date(start + seconds * 1000).toISOString(),
    durationSeconds: seconds,
  };
};

describe('sessionSeconds', () => {
  it('measures wall-clock seconds for a closed session', () => {
    const s = session({
      startedAt: '2026-12-15T10:00:00Z',
      endedAt: '2026-12-15T10:03:30Z',
      durationSeconds: null,
    });
    expect(sessionSeconds(s, NOW)).toBe(210);
  });

  it('measures an open session up to now', () => {
    const s = session({
      startedAt: '2026-12-15T11:58:00Z',
      endedAt: null,
      durationSeconds: null,
    });
    expect(sessionSeconds(s, NOW)).toBe(120);
  });
});

describe('computeUsageState — free plan / trial', () => {
  it('fresh free user: full 15 trial minutes, trial bucket', () => {
    const state = computeUsageState(ent(), [], NOW);
    expect(state.canStartAvatarSession).toBe(true);
    expect(state.nextBucket).toBe('trial');
    expect(state.availableMinutes).toBe(15);
    expect(state.trialRemainingMinutes).toBe(15);
    expect(state.monthlyCapMinutes).toBe(0);
  });

  it('partial trial use leaves the remainder', () => {
    const state = computeUsageState(ent(), [closedSession('trial', 600)], NOW);
    expect(state.trialUsedMinutes).toBe(10);
    expect(state.trialRemainingMinutes).toBe(5);
    expect(state.availableMinutes).toBe(5);
    expect(state.canStartAvatarSession).toBe(true);
  });

  it('at exactly the trial cap the avatar refuses', () => {
    const state = computeUsageState(ent(), [closedSession('trial', 900)], NOW);
    expect(state.trialRemainingMinutes).toBe(0);
    expect(state.availableMinutes).toBe(0);
    expect(state.canStartAvatarSession).toBe(false);
    expect(state.nextBucket).toBeNull();
  });

  it('trial use counts all-time, across calendar months', () => {
    const november = closedSession('trial', 900, '2026-11-20T08:00:00Z');
    const state = computeUsageState(ent(), [november], NOW);
    expect(state.trialRemainingMinutes).toBe(0);
    expect(state.canStartAvatarSession).toBe(false);
  });
});

describe('computeUsageState — paid plans', () => {
  const proEnt = () =>
    ent({
      planId: 'pro',
      status: 'active',
      stripeCustomerId: 'cus_1',
      stripeSubscriptionId: 'sub_1',
      currentPeriodStart: '2026-12-01T00:00:00Z',
      currentPeriodEnd: '2027-01-01T00:00:00Z',
    });

  it('pro: monthly pool is the cap, plan bucket', () => {
    const state = computeUsageState(proEnt(), [], NOW);
    expect(state.monthlyCapMinutes).toBe(1000);
    expect(state.monthlyRemainingMinutes).toBe(1000);
    expect(state.nextBucket).toBe('plan');
    expect(state.availableMinutes).toBe(1000);
  });

  it('pro: 999 of 1000 minutes used leaves exactly 1', () => {
    const state = computeUsageState(proEnt(), [closedSession('plan', 999 * 60)], NOW);
    expect(state.monthlyUsedMinutes).toBe(999);
    expect(state.monthlyRemainingMinutes).toBe(1);
    expect(state.canStartAvatarSession).toBe(true);
  });

  it('pro: at exactly 1,000 minutes the avatar refuses — no dip into leftover trial', () => {
    const state = computeUsageState(proEnt(), [closedSession('plan', 1000 * 60)], NOW);
    expect(state.monthlyRemainingMinutes).toBe(0);
    expect(state.trialRemainingMinutes).toBe(15); // untouched, but not drawable
    expect(state.canStartAvatarSession).toBe(false);
    expect(state.nextBucket).toBeNull();
  });

  it('pro: sessions from a previous period do not count', () => {
    const november = closedSession('plan', 500 * 60, '2026-11-15T08:00:00Z');
    const state = computeUsageState(proEnt(), [november], NOW);
    expect(state.monthlyUsedMinutes).toBe(0);
    expect(state.monthlyRemainingMinutes).toBe(1000);
  });

  it('premium: cap is 2,500 minutes', () => {
    const state = computeUsageState(
      ent({
        planId: 'premium',
        status: 'active',
        currentPeriodStart: '2026-12-01T00:00:00Z',
        currentPeriodEnd: '2027-01-01T00:00:00Z',
      }),
      [closedSession('plan', 2500 * 60)],
      NOW,
    );
    expect(state.monthlyCapMinutes).toBe(2500);
    expect(state.canStartAvatarSession).toBe(false);
  });

  it('past_due paid plan falls back to the free-tier definition (trial only)', () => {
    const state = computeUsageState(
      ent({
        planId: 'pro',
        status: 'past_due',
        currentPeriodStart: '2026-12-01T00:00:00Z',
        currentPeriodEnd: '2027-01-01T00:00:00Z',
        trialMinutesGranted: 15,
      }),
      [closedSession('trial', 600)],
      NOW,
    );
    expect(state.nextBucket).toBe('trial');
    expect(state.availableMinutes).toBe(5);
  });

  it('period rollover resets monthly minutes (stored period already ended)', () => {
    const state = computeUsageState(
      ent({
        planId: 'pro',
        status: 'active',
        currentPeriodStart: '2026-11-01T00:00:00Z',
        currentPeriodEnd: '2026-12-01T00:00:00Z',
      }),
      [closedSession('plan', 1000 * 60, '2026-11-15T08:00:00Z')],
      NOW,
    );
    expect(state.monthlyUsedMinutes).toBe(0);
    expect(state.canStartAvatarSession).toBe(true);
    expect(state.nextBucket).toBe('plan');
  });
});
