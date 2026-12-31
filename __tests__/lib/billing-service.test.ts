import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type Stripe from 'stripe';
import { createMemoryStore } from '../__mocks__/billing-store';
import {
  ensureEntitlement,
  getUsageState,
  handleStripeEvent,
  startAvatarSession,
  stopAvatarSession,
} from '@/lib/billing/service';

const USER = 'user-1';
const T0 = new Date('2026-12-15T12:00:00Z');

const OLD_ENV = { ...process.env };
beforeEach(() => {
  process.env.STRIPE_PRICE_ID_PRO = 'price_pro_test';
  process.env.STRIPE_PRICE_ID_PREMIUM = 'price_premium_test';
});
afterEach(() => {
  process.env = { ...OLD_ENV };
});

let seq = 0;
function evt(type: string, object: unknown): Stripe.Event {
  seq += 1;
  return {
    id: `evt_${seq}`,
    type,
    data: { object },
  } as unknown as Stripe.Event;
}

const subscription = (overrides: Record<string, unknown> = {}) => ({
  id: 'sub_1',
  customer: 'cus_1',
  status: 'active',
  items: {
    data: [
      {
        price: { id: 'price_pro_test' },
        current_period_start: 1796083200, // 2026-12-01T00:00:00Z
        current_period_end: 1798761600, // 2027-01-01T00:00:00Z
      },
    ],
  },
  ...overrides,
});

const invoice = (overrides: Record<string, unknown> = {}) => ({
  customer: 'cus_1',
  subscription: 'sub_1',
  period_start: 1796083200,
  period_end: 1798761600,
  lines: {
    data: [{ period: { start: 1796083200, end: 1798761600 } }],
  },
  ...overrides,
});

describe('ensureEntitlement — the one-time trial grant', () => {
  it('creates a free row granting exactly 15 trial minutes', async () => {
    const store = createMemoryStore();
    const ent = await ensureEntitlement(store, USER, T0);
    expect(ent.planId).toBe('free');
    expect(ent.trialMinutesGranted).toBe(15);
    expect(ent.trialGrantedAt).toBe(T0.toISOString());
  });

  it('never re-grants: a second ensure returns the original grant untouched', async () => {
    const store = createMemoryStore();
    const first = await ensureEntitlement(store, USER, T0);
    const later = new Date('2027-03-01T00:00:00Z');
    const second = await ensureEntitlement(store, USER, later);
    expect(second.trialMinutesGranted).toBe(15);
    expect(second.trialGrantedAt).toBe(first.trialGrantedAt);
  });
});

describe('metering — session accrual', () => {
  it('start draws the trial bucket for a free user; stop accrues wall-clock minutes', async () => {
    const store = createMemoryStore();
    const start = await startAvatarSession(store, USER, T0);
    expect(start.ok).toBe(true);
    if (!start.ok) return;
    expect(start.session.bucket).toBe('trial');

    const stopAt = new Date(T0.getTime() + 180 * 1000);
    const closed = await stopAvatarSession(store, USER, start.session.id, stopAt);
    expect(closed?.durationSeconds).toBe(180);

    const state = await getUsageState(store, USER, stopAt);
    expect(state.trialUsedMinutes).toBe(3);
    expect(state.trialRemainingMinutes).toBe(12);
  });

  it('stop is idempotent and refuses to close another user\u2019s session', async () => {
    const store = createMemoryStore();
    const start = await startAvatarSession(store, USER, T0);
    if (!start.ok) throw new Error('expected start ok');
    const stopAt = new Date(T0.getTime() + 60 * 1000);
    await stopAvatarSession(store, USER, start.session.id, stopAt);
    const again = await stopAvatarSession(
      store,
      USER,
      start.session.id,
      new Date(T0.getTime() + 3600 * 1000),
    );
    expect(again?.durationSeconds).toBe(60);
    const foreign = await stopAvatarSession(store, 'someone-else', start.session.id, stopAt);
    expect(foreign).toBeNull();
  });

  it('start refuses once the trial is exhausted', async () => {
    const store = createMemoryStore();
    const start = await startAvatarSession(store, USER, T0);
    if (!start.ok) throw new Error('expected start ok');
    await stopAvatarSession(store, USER, start.session.id, new Date(T0.getTime() + 900 * 1000));
    const refused = await startAvatarSession(store, USER, new Date(T0.getTime() + 901 * 1000));
    expect(refused.ok).toBe(false);
    expect(refused.state.canStartAvatarSession).toBe(false);
  });
});

describe('handleStripeEvent', () => {
  it('checkout.session.completed links customer, subscription and plan to the user', async () => {
    const store = createMemoryStore();
    const result = await handleStripeEvent(
      store,
      evt('checkout.session.completed', {
        customer: 'cus_1',
        subscription: 'sub_1',
        client_reference_id: USER,
        metadata: { userId: USER, planId: 'pro' },
      }),
    );
    expect(result.handled).toBe(true);
    const ent = await store.getEntitlement(USER);
    expect(ent?.stripeCustomerId).toBe('cus_1');
    expect(ent?.stripeSubscriptionId).toBe('sub_1');
    expect(ent?.planId).toBe('pro');
  });

  it('customer.subscription.created sets plan, status and period from the price', async () => {
    const store = createMemoryStore();
    await ensureEntitlement(store, USER, T0);
    await store.updateEntitlement(USER, { stripeCustomerId: 'cus_1' });
    const result = await handleStripeEvent(store, evt('customer.subscription.created', subscription()));
    expect(result.handled).toBe(true);
    const ent = await store.getEntitlement(USER);
    expect(ent?.planId).toBe('pro');
    expect(ent?.status).toBe('active');
    expect(ent?.currentPeriodStart).toBe('2026-12-01T00:00:00.000Z');
    expect(ent?.currentPeriodEnd).toBe('2027-01-01T00:00:00.000Z');
  });

  it('premium price id maps to the premium plan', async () => {
    const store = createMemoryStore();
    await ensureEntitlement(store, USER, T0);
    await store.updateEntitlement(USER, { stripeCustomerId: 'cus_1' });
    await handleStripeEvent(
      store,
      evt(
        'customer.subscription.created',
        subscription({
          items: {
            data: [
              {
                price: { id: 'price_premium_test' },
                current_period_start: 1796083200,
                current_period_end: 1798761600,
              },
            ],
          },
        }),
      ),
    );
    const ent = await store.getEntitlement(USER);
    expect(ent?.planId).toBe('premium');
  });

  it('invoice.paid reactivates and advances the period', async () => {
    const store = createMemoryStore();
    await ensureEntitlement(store, USER, T0);
    await store.updateEntitlement(USER, {
      planId: 'pro',
      status: 'past_due',
      stripeCustomerId: 'cus_1',
      stripeSubscriptionId: 'sub_1',
    });
    const result = await handleStripeEvent(store, evt('invoice.paid', invoice()));
    expect(result.handled).toBe(true);
    const ent = await store.getEntitlement(USER);
    expect(ent?.status).toBe('active');
    expect(ent?.currentPeriodEnd).toBe('2027-01-01T00:00:00.000Z');
  });

  it('invoice.payment_failed moves the entitlement to past_due, and the avatar falls back to trial', async () => {
    const store = createMemoryStore();
    await ensureEntitlement(store, USER, T0);
    await store.updateEntitlement(USER, {
      planId: 'pro',
      status: 'active',
      stripeCustomerId: 'cus_1',
      stripeSubscriptionId: 'sub_1',
      currentPeriodStart: '2026-12-01T00:00:00Z',
      currentPeriodEnd: '2027-01-01T00:00:00Z',
    });
    await handleStripeEvent(store, evt('invoice.payment_failed', invoice()));
    const ent = await store.getEntitlement(USER);
    expect(ent?.status).toBe('past_due');
    const state = await getUsageState(store, USER, T0);
    expect(state.nextBucket).toBe('trial');
    expect(state.availableMinutes).toBe(15);
  });

  it('customer.subscription.deleted returns the user to free and never re-grants the trial', async () => {
    const store = createMemoryStore();
    const created = await ensureEntitlement(store, USER, T0);
    await store.updateEntitlement(USER, {
      planId: 'pro',
      status: 'active',
      stripeCustomerId: 'cus_1',
      stripeSubscriptionId: 'sub_1',
    });
    await handleStripeEvent(store, evt('customer.subscription.deleted', subscription({ status: 'canceled' })));
    const ent = await store.getEntitlement(USER);
    expect(ent?.planId).toBe('free');
    expect(ent?.status).toBe('canceled');
    expect(ent?.trialMinutesGranted).toBe(15);
    expect(ent?.trialGrantedAt).toBe(created.trialGrantedAt);
  });

  it('duplicate delivery is idempotent: recorded once, applied once', async () => {
    const store = createMemoryStore();
    await ensureEntitlement(store, USER, T0);
    await store.updateEntitlement(USER, {
      planId: 'pro',
      status: 'active',
      stripeCustomerId: 'cus_1',
      stripeSubscriptionId: 'sub_1',
    });
    const failed = evt('invoice.payment_failed', invoice());
    const first = await handleStripeEvent(store, failed);
    expect(first.handled).toBe(true);
    // A late invoice.paid (different event) reactivates…
    await handleStripeEvent(store, evt('invoice.paid', invoice()));
    expect((await store.getEntitlement(USER))?.status).toBe('active');
    // …and the duplicate of the OLD failure must not re-apply.
    const dup = await handleStripeEvent(store, failed);
    expect(dup.duplicate).toBe(true);
    expect((await store.getEntitlement(USER))?.status).toBe('active');
  });

  it('unhandled event types are recorded but change nothing', async () => {
    const store = createMemoryStore();
    await ensureEntitlement(store, USER, T0);
    const e = evt('payment_intent.succeeded', { customer: 'cus_1' });
    const result = await handleStripeEvent(store, e);
    expect(result.handled).toBe(false);
    const again = await handleStripeEvent(store, e);
    expect(again.duplicate).toBe(true);
    expect((await store.getEntitlement(USER))?.planId).toBe('free');
  });
});
