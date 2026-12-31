import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { getStripe, getWebhookSecret } from '@/lib/billing/stripe';
import { defaultStore, handleStripeEvent } from '@/lib/billing/service';

export const dynamic = 'force-dynamic';

/**
 * POST /api/billing/webhook — Stripe webhook receiver.
 * Signature-verified against STRIPE_WEBHOOK_SECRET before anything is
 * trusted; events are applied idempotently to the entitlement record by
 * handleStripeEvent. This route is the ONLY writer of plan/status changes
 * driven by Stripe — checkout success alone never grants access.
 */
export async function POST(request: NextRequest) {
  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    return NextResponse.json({ error: 'missing_signature' }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const rawBody = await request.text();
    event = getStripe().webhooks.constructEvent(
      rawBody,
      signature,
      getWebhookSecret(),
    );
  } catch {
    return NextResponse.json({ error: 'invalid_signature' }, { status: 400 });
  }

  try {
    const result = await handleStripeEvent(defaultStore(), event);
    return NextResponse.json({ received: true, ...result });
  } catch (err) {
    // 500 (not 200) so Stripe retries — a transient DB failure must not be
    // recorded as handled. Duplicate redelivery is safe: idempotent.
    console.error('stripe webhook handling failed', event.type, err);
    return NextResponse.json({ error: 'handler_failed' }, { status: 500 });
  }
}
