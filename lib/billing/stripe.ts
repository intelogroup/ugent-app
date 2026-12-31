// Stripe client factory. All Stripe configuration comes from env so the
// same code runs against test-mode or live keys with no code change:
//   STRIPE_SECRET_KEY       — secret key (test or live)
//   STRIPE_WEBHOOK_SECRET   — webhook signing secret
//   STRIPE_PRICE_ID_PRO     — price id for the $49/mo plan
//   STRIPE_PRICE_ID_PREMIUM — price id for the $99/mo plan
// No live Stripe call is made at import time; the client is built lazily.

import Stripe from 'stripe';
import { PLANS, type PlanId } from './plans';

let cached: Stripe | null = null;

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error('STRIPE_SECRET_KEY is not set');
  }
  if (!cached) cached = new Stripe(key);
  return cached;
}

export function getWebhookSecret(): string {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error('STRIPE_WEBHOOK_SECRET is not set');
  }
  return secret;
}

/** Price id configured for a paid plan, or null when unset. */
export function stripePriceIdForPlan(planId: PlanId): string | null {
  const envVar = PLANS[planId].stripePriceEnvVar;
  if (!envVar) return null;
  return process.env[envVar] || null;
}

/** Map of plan -> configured Stripe price id (for webhook plan lookup). */
export function priceIdByPlan(): Partial<Record<PlanId, string>> {
  const out: Partial<Record<PlanId, string>> = {};
  for (const planId of ['pro', 'premium'] as PlanId[]) {
    const id = stripePriceIdForPlan(planId);
    if (id) out[planId] = id;
  }
  return out;
}

/** Base URL for checkout/portal return URLs. */
export function appBaseUrl(requestOrigin?: string): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    requestOrigin ||
    'http://localhost:3000'
  );
}
