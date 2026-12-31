import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isPlanId, PLANS } from '@/lib/billing/plans';
import {
  appBaseUrl,
  getStripe,
  stripePriceIdForPlan,
} from '@/lib/billing/stripe';
import { defaultStore, ensureEntitlement } from '@/lib/billing/service';

export const dynamic = 'force-dynamic';

/**
 * POST /api/billing/checkout { planId: 'pro' | 'premium' }
 * Creates a Stripe Checkout session for the signed-in user and returns its
 * URL. The Stripe customer is created on first checkout and reused after;
 * the customer id is stored on the entitlement so webhooks can find the
 * user. Signed-out callers get 401 — the pricing page routes them through
 * signup first.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body: { planId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  if (!isPlanId(body.planId) || body.planId === 'free') {
    return NextResponse.json({ error: 'invalid_plan' }, { status: 400 });
  }
  const planId = body.planId;

  const priceId = stripePriceIdForPlan(planId);
  if (!priceId) {
    return NextResponse.json(
      { error: 'plan_not_configured', plan: planId },
      { status: 503 },
    );
  }

  const store = defaultStore();
  const ent = await ensureEntitlement(store, user.id);

  let stripe;
  try {
    stripe = getStripe();
  } catch {
    return NextResponse.json({ error: 'stripe_not_configured' }, { status: 503 });
  }

  let customerId = ent.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: user.email ?? undefined,
      metadata: { userId: user.id },
    });
    customerId = customer.id;
    await store.updateEntitlement(user.id, { stripeCustomerId: customerId });
  }

  const base = appBaseUrl(new URL(request.url).origin);
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    client_reference_id: user.id,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${base}/settings?tab=billing&checkout=success`,
    cancel_url: `${base}/pricing?checkout=cancelled`,
    metadata: { userId: user.id, planId },
    subscription_data: { metadata: { userId: user.id, planId } },
  });

  return NextResponse.json({ url: session.url, plan: PLANS[planId].id });
}
