import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { appBaseUrl, getStripe } from '@/lib/billing/stripe';
import { defaultStore, ensureEntitlement } from '@/lib/billing/service';

export const dynamic = 'force-dynamic';

/**
 * POST /api/billing/portal — creates a Stripe Billing Portal session for
 * the signed-in user's customer (manage plan / cancel) and returns its URL.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const store = defaultStore();
  const ent = await ensureEntitlement(store, user.id);
  if (!ent.stripeCustomerId) {
    return NextResponse.json({ error: 'no_billing_account' }, { status: 404 });
  }

  let stripe;
  try {
    stripe = getStripe();
  } catch {
    return NextResponse.json({ error: 'stripe_not_configured' }, { status: 503 });
  }

  const base = appBaseUrl(new URL(request.url).origin);
  const session = await stripe.billingPortal.sessions.create({
    customer: ent.stripeCustomerId,
    return_url: `${base}/settings?tab=billing`,
  });

  return NextResponse.json({ url: session.url });
}
