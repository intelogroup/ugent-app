// Plan definitions — the single source of truth for Ugent's pricing shape.
//
// ADOPTED BY JIM, Dec 30, 2026 (rulings, not proposals):
// - Free: legacy quiz + a ONE-TIME 15 avatar minutes (trial, once per
//   account, never re-granted, not monthly).
// - Pro $49/mo: 1,000 avatar minutes per month.
// - Premium $99/mo: 2,500 avatar minutes per month.
// - Metering unit: wall-clock minutes while Clea is live in an avatar
//   session. At cap the avatar refuses; text Clea and the quiz keep working.
//   No top-up packs, no overage charges.
//
// Stripe price ids are NOT literals here — they come from env at runtime
// (see lib/billing/stripe.ts) so test/live products swap without code edits.

export type PlanId = 'free' | 'pro' | 'premium';

export interface PlanDef {
  id: PlanId;
  name: string;
  /** USD per month. 0 for the free plan. */
  priceMonthlyUsd: number;
  /**
   * Avatar minutes included per billing period. 0 for free: free users draw
   * only on the one-time trial balance below.
   */
  avatarMinutesPerPeriod: number;
  /** One-time avatar minutes granted once per account (free plan trial). */
  trialAvatarMinutes: number;
  /** Env var holding this plan's Stripe price id (paid plans only). */
  stripePriceEnvVar: string | null;
  blurb: string;
  features: string[];
}

export const TRIAL_AVATAR_MINUTES = 15;

export const PLANS: Record<PlanId, PlanDef> = {
  free: {
    id: 'free',
    name: 'Free',
    priceMonthlyUsd: 0,
    avatarMinutesPerPeriod: 0,
    trialAvatarMinutes: TRIAL_AVATAR_MINUTES,
    stripePriceEnvVar: null,
    blurb: 'The full question bank, plus a first taste of Clea live.',
    features: [
      'Full legacy quiz bank',
      'Text-mode Clea tutoring',
      `${TRIAL_AVATAR_MINUTES} live avatar minutes, once`,
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceMonthlyUsd: 49,
    avatarMinutesPerPeriod: 1000,
    trialAvatarMinutes: 0,
    stripePriceEnvVar: 'STRIPE_PRICE_ID_PRO',
    blurb: 'For students in a dedicated study block.',
    features: [
      'Everything in Free',
      '1,000 live avatar minutes / month',
      'Text-mode Clea tutoring',
    ],
  },
  premium: {
    id: 'premium',
    name: 'Premium',
    priceMonthlyUsd: 99,
    avatarMinutesPerPeriod: 2500,
    trialAvatarMinutes: 0,
    stripePriceEnvVar: 'STRIPE_PRICE_ID_PREMIUM',
    blurb: 'For the final stretch before exam day.',
    features: [
      'Everything in Pro',
      '2,500 live avatar minutes / month',
      'Text-mode Clea tutoring',
    ],
  },
};

export const PLAN_ORDER: PlanId[] = ['free', 'pro', 'premium'];

export function isPlanId(value: unknown): value is PlanId {
  return value === 'free' || value === 'pro' || value === 'premium';
}

export function planForPriceId(
  priceId: string | null | undefined,
  priceIdByPlan: Partial<Record<PlanId, string>>,
): PlanId | null {
  if (!priceId) return null;
  for (const planId of PLAN_ORDER) {
    if (priceIdByPlan[planId] && priceIdByPlan[planId] === priceId) return planId;
  }
  return null;
}
