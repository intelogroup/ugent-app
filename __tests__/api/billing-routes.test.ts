import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({
  getUser: vi.fn(),
  store: null as never,
  stripeCalls: [] as { method: string; args: unknown }[],
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({ auth: { getUser: h.getUser } })),
}));

vi.mock('@/lib/billing/service', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/billing/service')>();
  return { ...original, defaultStore: () => h.store };
});

vi.mock('@/lib/billing/stripe', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/billing/stripe')>();
  return {
    ...original,
    getWebhookSecret: () => 'whsec_test',
    getStripe: () => ({
      webhooks: {
        constructEvent: (body: string, signature: string) => {
          if (signature !== 'sig_valid') throw new Error('bad signature');
          return JSON.parse(body);
        },
      },
      customers: {
        create: async (args: unknown) => {
          h.stripeCalls.push({ method: 'customers.create', args });
          return { id: 'cus_new' };
        },
      },
      checkout: {
        sessions: {
          create: async (args: unknown) => {
            h.stripeCalls.push({ method: 'checkout.sessions.create', args });
            return { id: 'cs_1', url: 'https://checkout.stripe.test/cs_1' };
          },
        },
      },
      billingPortal: {
        sessions: {
          create: async (args: unknown) => {
            h.stripeCalls.push({ method: 'billingPortal.sessions.create', args });
            return { url: 'https://billing.stripe.test/session' };
          },
        },
      },
    }),
  };
});

import { createMemoryStore } from '../__mocks__/billing-store';
import { POST as webhookPOST } from '@/app/api/billing/webhook/route';
import { POST as avatarSessionPOST } from '@/app/api/avatar-session/route';
import { POST as checkoutPOST } from '@/app/api/billing/checkout/route';
import { POST as portalPOST } from '@/app/api/billing/portal/route';
import { ensureEntitlement, startAvatarSession, stopAvatarSession } from '@/lib/billing/service';

const USER = 'user-1';

function jsonRequest(body: unknown) {
  return {
    url: 'http://localhost:3000/api/test',
    json: async () => body,
  } as never;
}

function webhookRequest(event: unknown, signature: string | null) {
  return {
    url: 'http://localhost:3000/api/billing/webhook',
    headers: {
      get: (name: string) => (name === 'stripe-signature' ? signature : null),
    },
    text: async () => JSON.stringify(event),
  } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.store = createMemoryStore() as never;
  h.stripeCalls = [];
  process.env.STRIPE_PRICE_ID_PRO = 'price_pro_test';
  process.env.STRIPE_PRICE_ID_PREMIUM = 'price_premium_test';
  h.getUser.mockResolvedValue({ data: { user: { id: USER, email: 'a@b.c' } } });
});

describe('POST /api/billing/webhook', () => {
  const paidEvent = {
    id: 'evt_route_1',
    type: 'invoice.payment_failed',
    data: {
      object: {
        customer: 'cus_1',
        subscription: 'sub_1',
        period_start: 1796083200,
        period_end: 1798761600,
        lines: { data: [{ period: { start: 1796083200, end: 1798761600 } }] },
      },
    },
  };

  it('rejects a bad signature with 400 and applies nothing', async () => {
    const store = h.store as unknown as ReturnType<typeof createMemoryStore>;
    await ensureEntitlement(store as never, USER);
    const res = await webhookPOST(webhookRequest(paidEvent, 'sig_bad'));
    expect(res.status).toBe(400);
    expect(store.events.size).toBe(0);
  });

  it('rejects a missing signature with 400', async () => {
    const res = await webhookPOST(webhookRequest(paidEvent, null));
    expect(res.status).toBe(400);
  });

  it('applies a validly-signed event to the entitlement', async () => {
    const store = h.store as unknown as ReturnType<typeof createMemoryStore>;
    await ensureEntitlement(store as never, USER);
    await (store as never as { updateEntitlement: Function }).updateEntitlement(USER, {
      planId: 'pro',
      status: 'active',
      stripeCustomerId: 'cus_1',
      stripeSubscriptionId: 'sub_1',
    });
    const res = await webhookPOST(webhookRequest(paidEvent, 'sig_valid'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.received).toBe(true);
    expect(body.handled).toBe(true);
    expect(store.entitlements.get(USER)?.status).toBe('past_due');
  });
});

describe('POST /api/avatar-session — the metering gate', () => {
  it('401s when signed out', async () => {
    h.getUser.mockResolvedValue({ data: { user: null } });
    const res = await avatarSessionPOST(jsonRequest({ action: 'start' }));
    expect(res.status).toBe(401);
  });

  it('start opens a trial session for a fresh free user', async () => {
    const res = await avatarSessionPOST(jsonRequest({ action: 'start' }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.bucket).toBe('trial');
    expect(body.sessionId).toBeTruthy();
  });

  it('start refuses with 402 + cap message once minutes are exhausted', async () => {
    const store = h.store as unknown as ReturnType<typeof createMemoryStore>;
    // Burn the whole 15-minute trial through the real service path.
    const start = await startAvatarSession(store as never, USER, new Date());
    if (!start.ok) throw new Error('expected start ok');
    await stopAvatarSession(
      store as never,
      USER,
      start.session.id,
      new Date(Date.now() + 900 * 1000),
    );
    const res = await avatarSessionPOST(jsonRequest({ action: 'start' }));
    expect(res.status).toBe(402);
    const body = await res.json();
    expect(body.error).toBe('avatar_minutes_exhausted');
    expect(body.message).toContain('live avatar minutes');
  });

  it('stop closes the session and reports accrued seconds', async () => {
    const startRes = await avatarSessionPOST(jsonRequest({ action: 'start' }));
    const { sessionId } = await startRes.json();
    const res = await avatarSessionPOST(jsonRequest({ action: 'stop', sessionId }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.sessionId).toBe(sessionId);
    expect(typeof body.durationSeconds).toBe('number');
  });
});

describe('POST /api/billing/checkout', () => {
  it('401s when signed out', async () => {
    h.getUser.mockResolvedValue({ data: { user: null } });
    const res = await checkoutPOST(jsonRequest({ planId: 'pro' }));
    expect(res.status).toBe(401);
  });

  it('creates a customer once, links it, and opens checkout with env price + user metadata', async () => {
    const res = await checkoutPOST(jsonRequest({ planId: 'pro' }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.url).toBe('https://checkout.stripe.test/cs_1');

    const create = h.stripeCalls.find((c) => c.method === 'customers.create');
    expect(create).toBeTruthy();
    const session = h.stripeCalls.find((c) => c.method === 'checkout.sessions.create');
    const args = session?.args as {
      customer: string;
      client_reference_id: string;
      line_items: { price: string }[];
      metadata: Record<string, string>;
    };
    expect(args.customer).toBe('cus_new');
    expect(args.client_reference_id).toBe(USER);
    expect(args.line_items[0].price).toBe('price_pro_test');
    expect(args.metadata).toEqual({ userId: USER, planId: 'pro' });

    const store = h.store as unknown as ReturnType<typeof createMemoryStore>;
    expect(store.entitlements.get(USER)?.stripeCustomerId).toBe('cus_new');

    // Second checkout reuses the customer — no second customers.create.
    h.stripeCalls = [];
    await checkoutPOST(jsonRequest({ planId: 'premium' }));
    expect(h.stripeCalls.find((c) => c.method === 'customers.create')).toBeUndefined();
    const second = h.stripeCalls.find((c) => c.method === 'checkout.sessions.create');
    expect((second?.args as { line_items: { price: string }[] }).line_items[0].price).toBe(
      'price_premium_test',
    );
  });

  it('rejects the free plan and unknown plans', async () => {
    expect((await checkoutPOST(jsonRequest({ planId: 'free' }))).status).toBe(400);
    expect((await checkoutPOST(jsonRequest({ planId: 'gold' }))).status).toBe(400);
  });
});

describe('POST /api/billing/portal', () => {
  it('404s when the user has no Stripe customer yet', async () => {
    const res = await portalPOST(jsonRequest({}));
    expect(res.status).toBe(404);
  });

  it('returns a portal URL for a customer', async () => {
    const store = h.store as unknown as ReturnType<typeof createMemoryStore>;
    await ensureEntitlement(store as never, USER);
    await (store as never as { updateEntitlement: Function }).updateEntitlement(USER, {
      stripeCustomerId: 'cus_1',
    });
    const res = await portalPOST(jsonRequest({}));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.url).toBe('https://billing.stripe.test/session');
  });
});
