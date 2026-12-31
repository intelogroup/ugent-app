// Entitlement + avatar-minute math. The pure functions in this module are
// the rules engine for the adopted pricing package (lib/billing/plans.ts);
// DB access lives in lib/billing/service.ts behind a store interface so
// these rules are testable without a database.
//
// Model:
// - One entitlement row per user: plan, status, current period, Stripe ids,
//   and the one-time trial grant (granted once at row creation, never again).
// - Avatar usage is a ledger of sessions (avatar_sessions). Each session is
//   stamped at start with the bucket it draws from: 'trial' or 'plan'.
//   Minutes used = sum of closed-session wall-clock seconds per bucket.
// - Monthly ("plan") usage counts only sessions started inside the current
//   period. Trial usage counts all-time — the trial never refills.
// - Period rollover: paid plans take their period from Stripe (webhook
//   maintained). Free-plan periods are calendar months, computed here.
//   Rollover resets monthly minutes; it never touches the trial.

import { PLANS, type PlanId } from './plans';

export type EntitlementStatus =
  | 'none'
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'canceled'
  | 'unpaid'
  | 'incomplete'
  | 'incomplete_expired'
  | 'paused';

export interface Entitlement {
  userId: string;
  planId: PlanId;
  status: EntitlementStatus;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  /** Current billing period [start, end) for paid plans; null for free. */
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  /** One-time trial grant. Granted exactly once, when the row is created. */
  trialMinutesGranted: number;
  trialGrantedAt: string | null;
}

export interface AvatarSession {
  id: string;
  userId: string;
  bucket: 'trial' | 'plan';
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number | null;
}

/** Wall-clock seconds of a session; an open session counts up to `now`. */
export function sessionSeconds(session: AvatarSession, now: Date): number {
  const start = Date.parse(session.startedAt);
  const end = session.endedAt ? Date.parse(session.endedAt) : now.getTime();
  return Math.max(0, Math.floor((end - start) / 1000));
}

/** The period that applies at `now` for this entitlement. */
export function effectivePeriod(
  ent: Entitlement,
  now: Date,
): { start: Date; end: Date } {
  if (ent.planId !== 'free' && ent.currentPeriodStart && ent.currentPeriodEnd) {
    return {
      start: new Date(ent.currentPeriodStart),
      end: new Date(ent.currentPeriodEnd),
    };
  }
  // Free plan (or a paid row missing Stripe period data): calendar month.
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start, end };
}

/**
 * True when a paid entitlement's stored period has ended by `now` and the
 * monthly balance must roll over. The webhook normally keeps the period
 * current (invoice.paid advances it); this covers the gap between period
 * end and the renewal webhook landing.
 */
export function periodRolledOver(ent: Entitlement, now: Date): boolean {
  if (ent.planId === 'free' || !ent.currentPeriodEnd) return false;
  return now.getTime() >= Date.parse(ent.currentPeriodEnd);
}

export interface UsageState {
  planId: PlanId;
  status: EntitlementStatus;
  /** Monthly cap in minutes for the current plan (0 on free). */
  monthlyCapMinutes: number;
  /** Wall-clock minutes used against the monthly cap this period. */
  monthlyUsedMinutes: number;
  monthlyRemainingMinutes: number;
  /** One-time trial balance. */
  trialGrantedMinutes: number;
  trialUsedMinutes: number;
  trialRemainingMinutes: number;
  /** Total minutes available for a new avatar session right now. */
  availableMinutes: number;
  /** Which bucket a new session would draw from, or null when at cap. */
  nextBucket: 'trial' | 'plan' | null;
  canStartAvatarSession: boolean;
  periodStart: string;
  periodEnd: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function computeUsageState(
  ent: Entitlement,
  sessions: AvatarSession[],
  now: Date,
): UsageState {
  const plan = PLANS[ent.planId];
  const period = effectivePeriod(ent, now);
  const rolled = periodRolledOver(ent, now);

  let planSeconds = 0;
  let trialSeconds = 0;
  for (const s of sessions) {
    if (s.userId !== ent.userId) continue;
    const secs = sessionSeconds(s, now);
    if (s.bucket === 'trial') {
      trialSeconds += secs;
    } else if (!rolled) {
      const started = Date.parse(s.startedAt);
      if (started >= period.start.getTime() && started < period.end.getTime()) {
        planSeconds += secs;
      }
    }
  }

  const monthlyUsed = planSeconds / 60;
  const monthlyRemaining = Math.max(0, plan.avatarMinutesPerPeriod - monthlyUsed);
  const trialUsed = trialSeconds / 60;
  const trialRemaining = Math.max(0, ent.trialMinutesGranted - trialUsed);

  // Draw order (the adopted package, literally): an actively-paying plan
  // draws its monthly pool ONLY — at the monthly cap the avatar refuses,
  // it does not dip into leftover trial minutes. Everyone else (free plan,
  // or a paid plan in a non-paying state — past_due, canceled, unpaid)
  // gets exactly the free-tier definition: whatever one-time trial balance
  // is left.
  const paidActive =
    ent.planId !== 'free' &&
    (ent.status === 'active' || ent.status === 'trialing');
  let nextBucket: 'trial' | 'plan' | null = null;
  if (paidActive) nextBucket = monthlyRemaining > 0 ? 'plan' : null;
  else if (trialRemaining > 0) nextBucket = 'trial';

  const available = paidActive ? monthlyRemaining : trialRemaining;

  return {
    planId: ent.planId,
    status: ent.status,
    monthlyCapMinutes: plan.avatarMinutesPerPeriod,
    monthlyUsedMinutes: round2(monthlyUsed),
    monthlyRemainingMinutes: round2(monthlyRemaining),
    trialGrantedMinutes: ent.trialMinutesGranted,
    trialUsedMinutes: round2(trialUsed),
    trialRemainingMinutes: round2(trialRemaining),
    availableMinutes: round2(available),
    nextBucket,
    canStartAvatarSession: nextBucket !== null,
    periodStart: period.start.toISOString(),
    periodEnd: period.end.toISOString(),
  };
}

/** The exact message shown when an avatar session is refused at cap. */
export const AVATAR_CAP_MESSAGE =
  'You have used all of your live avatar minutes for now. Text-mode Clea and the quiz are still available — upgrade or wait for your minutes to renew to go live again.';
