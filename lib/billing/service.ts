// Billing service: entitlement persistence, avatar-session metering, and
// Stripe webhook application. All DB access goes through the BillingStore
// interface; production uses the Supabase service-role adapter below, tests
// use an in-memory store. Webhook application is idempotent: every Stripe
// event id is recorded first, and a duplicate delivery changes nothing.

import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type Stripe from 'stripe';
import {
  computeUsageState,
  sessionSeconds,
  type AvatarSession,
  type Entitlement,
  type EntitlementStatus,
  type UsageState,
} from './entitlement';
import { PLANS, planForPriceId, type PlanId } from './plans';
import { priceIdByPlan } from './stripe';

// ---------------------------------------------------------------------------
// Store interface
// ---------------------------------------------------------------------------

export interface BillingStore {
  getEntitlement(userId: string): Promise<Entitlement | null>;
  createEntitlement(ent: Entitlement): Promise<Entitlement>;
  updateEntitlement(userId: string, patch: Partial<Entitlement>): Promise<void>;
  findEntitlementByCustomer(customerId: string): Promise<Entitlement | null>;
  findEntitlementBySubscription(subscriptionId: string): Promise<Entitlement | null>;
  /** Returns true when the event was newly recorded, false on duplicate. */
  recordEventIfNew(eventId: string, type: string): Promise<boolean>;
  insertSession(session: AvatarSession): Promise<void>;
  getSession(sessionId: string): Promise<AvatarSession | null>;
  closeSession(sessionId: string, endedAt: string, durationSeconds: number): Promise<void>;
  listSessions(userId: string): Promise<AvatarSession[]>;
}

// ---------------------------------------------------------------------------
// Supabase adapter (service role — entitlements/sessions are server-owned)
// ---------------------------------------------------------------------------

interface EntitlementRow {
  user_id: string;
  plan_id: string;
  status: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  trial_minutes_granted: number;
  trial_granted_at: string | null;
}

interface SessionRow {
  id: string;
  user_id: string;
  bucket: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
}

const toEntitlement = (r: EntitlementRow): Entitlement => ({
  userId: r.user_id,
  planId: (r.plan_id as PlanId) || 'free',
  status: (r.status as EntitlementStatus) || 'none',
  stripeCustomerId: r.stripe_customer_id,
  stripeSubscriptionId: r.stripe_subscription_id,
  currentPeriodStart: r.current_period_start,
  currentPeriodEnd: r.current_period_end,
  trialMinutesGranted: r.trial_minutes_granted,
  trialGrantedAt: r.trial_granted_at,
});

const toSession = (r: SessionRow): AvatarSession => ({
  id: r.id,
  userId: r.user_id,
  bucket: r.bucket === 'trial' ? 'trial' : 'plan',
  startedAt: r.started_at,
  endedAt: r.ended_at,
  durationSeconds: r.duration_seconds,
});

export function createServiceRoleClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

type Db = ReturnType<typeof createServiceRoleClient>;

export function supabaseBillingStore(db: Db): BillingStore {
  return {
    async getEntitlement(userId) {
      const { data } = await db
        .from('entitlements')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      return data ? toEntitlement(data as EntitlementRow) : null;
    },
    async createEntitlement(ent) {
      const { data, error } = await db
        .from('entitlements')
        .insert({
          user_id: ent.userId,
          plan_id: ent.planId,
          status: ent.status,
          stripe_customer_id: ent.stripeCustomerId,
          stripe_subscription_id: ent.stripeSubscriptionId,
          current_period_start: ent.currentPeriodStart,
          current_period_end: ent.currentPeriodEnd,
          trial_minutes_granted: ent.trialMinutesGranted,
          trial_granted_at: ent.trialGrantedAt,
        })
        .select('*')
        .single();
      if (error) throw error;
      return toEntitlement(data as EntitlementRow);
    },
    async updateEntitlement(userId, patch) {
      const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (patch.planId !== undefined) row.plan_id = patch.planId;
      if (patch.status !== undefined) row.status = patch.status;
      if (patch.stripeCustomerId !== undefined) row.stripe_customer_id = patch.stripeCustomerId;
      if (patch.stripeSubscriptionId !== undefined) row.stripe_subscription_id = patch.stripeSubscriptionId;
      if (patch.currentPeriodStart !== undefined) row.current_period_start = patch.currentPeriodStart;
      if (patch.currentPeriodEnd !== undefined) row.current_period_end = patch.currentPeriodEnd;
      if (patch.trialMinutesGranted !== undefined) row.trial_minutes_granted = patch.trialMinutesGranted;
      if (patch.trialGrantedAt !== undefined) row.trial_granted_at = patch.trialGrantedAt;
      const { error } = await db.from('entitlements').update(row).eq('user_id', userId);
      if (error) throw error;
    },
    async findEntitlementByCustomer(customerId) {
      const { data } = await db
        .from('entitlements')
        .select('*')
        .eq('stripe_customer_id', customerId)
        .maybeSingle();
      return data ? toEntitlement(data as EntitlementRow) : null;
    },
    async findEntitlementBySubscription(subscriptionId) {
      const { data } = await db
        .from('entitlements')
        .select('*')
        .eq('stripe_subscription_id', subscriptionId)
        .maybeSingle();
      return data ? toEntitlement(data as EntitlementRow) : null;
    },
    async recordEventIfNew(eventId, type) {
      const { error } = await db
        .from('stripe_events')
        .insert({ event_id: eventId, type });
      if (!error) return true;
      // 23505 = unique_violation: this delivery is a duplicate.
      if ((error as { code?: string }).code === '23505') return false;
      throw error;
    },
    async insertSession(session) {
      const { error } = await db.from('avatar_sessions').insert({
        id: session.id,
        user_id: session.userId,
        bucket: session.bucket,
        started_at: session.startedAt,
        ended_at: session.endedAt,
        duration_seconds: session.durationSeconds,
      });
      if (error) throw error;
    },
    async getSession(sessionId) {
      const { data } = await db
        .from('avatar_sessions')
        .select('*')
        .eq('id', sessionId)
        .maybeSingle();
      return data ? toSession(data as SessionRow) : null;
    },
    async closeSession(sessionId, endedAt, durationSeconds) {
      const { error } = await db
        .from('avatar_sessions')
        .update({ ended_at: endedAt, duration_seconds: durationSeconds })
        .eq('id', sessionId);
      if (error) throw error;
    },
    async listSessions(userId) {
      const all: AvatarSession[] = [];
      const windowSize = 1000;
      for (let start = 0; ; start += windowSize) {
        const { data, error } = await db
          .from('avatar_sessions')
          .select('*')
          .eq('user_id', userId)
          .order('started_at')
          .range(start, start + windowSize - 1);
        if (error) throw error;
        const rows = (data ?? []) as SessionRow[];
        for (const r of rows) all.push(toSession(r));
        if (rows.length < windowSize) break;
      }
      return all;
    },
  };
}

export function defaultStore(): BillingStore {
  return supabaseBillingStore(createServiceRoleClient());
}

// ---------------------------------------------------------------------------
// Entitlement lifecycle
// ---------------------------------------------------------------------------

/**
 * Get the user's entitlement, creating the free row on first sight. The
 * one-time trial is granted exactly here — at row creation — and this
 * function never re-grants it: an existing row is returned untouched.
 */
export async function ensureEntitlement(
  store: BillingStore,
  userId: string,
  now: Date = new Date(),
): Promise<Entitlement> {
  const existing = await store.getEntitlement(userId);
  if (existing) return existing;
  const fresh: Entitlement = {
    userId,
    planId: 'free',
    status: 'none',
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    currentPeriodStart: null,
    currentPeriodEnd: null,
    trialMinutesGranted: PLANS.free.trialAvatarMinutes,
    trialGrantedAt: now.toISOString(),
  };
  try {
    return await store.createEntitlement(fresh);
  } catch {
    // Lost a create race with a concurrent first request — read the winner.
    const winner = await store.getEntitlement(userId);
    if (winner) return winner;
    throw new Error('entitlement create failed');
  }
}

export async function getUsageState(
  store: BillingStore,
  userId: string,
  now: Date = new Date(),
): Promise<UsageState> {
  const ent = await ensureEntitlement(store, userId, now);
  const sessions = await store.listSessions(userId);
  return computeUsageState(ent, sessions, now);
}

// ---------------------------------------------------------------------------
// Avatar-session metering
// ---------------------------------------------------------------------------

export type StartResult =
  | { ok: true; session: AvatarSession; state: UsageState }
  | { ok: false; state: UsageState };

export async function startAvatarSession(
  store: BillingStore,
  userId: string,
  now: Date = new Date(),
): Promise<StartResult> {
  const ent = await ensureEntitlement(store, userId, now);
  const sessions = await store.listSessions(userId);
  const state = computeUsageState(ent, sessions, now);
  if (!state.canStartAvatarSession || !state.nextBucket) {
    return { ok: false, state };
  }
  const session: AvatarSession = {
    id: crypto.randomUUID(),
    userId,
    bucket: state.nextBucket,
    startedAt: now.toISOString(),
    endedAt: null,
    durationSeconds: null,
  };
  await store.insertSession(session);
  return { ok: true, session, state };
}

export async function stopAvatarSession(
  store: BillingStore,
  userId: string,
  sessionId: string,
  now: Date = new Date(),
): Promise<AvatarSession | null> {
  const session = await store.getSession(sessionId);
  if (!session || session.userId !== userId) return null;
  if (session.endedAt) return session; // already closed — stop is idempotent
  const duration = sessionSeconds(session, now);
  await store.closeSession(sessionId, now.toISOString(), duration);
  return { ...session, endedAt: now.toISOString(), durationSeconds: duration };
}

// ---------------------------------------------------------------------------
// Stripe webhook application
// ---------------------------------------------------------------------------

const STRIPE_STATUS_MAP: Record<string, EntitlementStatus> = {
  active: 'active',
  trialing: 'trialing',
  past_due: 'past_due',
  canceled: 'canceled',
  unpaid: 'unpaid',
  incomplete: 'incomplete',
  incomplete_expired: 'incomplete_expired',
  paused: 'paused',
};

const isoFromUnix = (secs: number | null | undefined): string | null =>
  typeof secs === 'number' ? new Date(secs * 1000).toISOString() : null;

/** Period fields live on the subscription item in current Stripe APIs and
 *  on the subscription object in older ones — read item first. */
function subscriptionPeriod(sub: Stripe.Subscription): {
  start: string | null;
  end: string | null;
} {
  const item = sub.items?.data?.[0] as unknown as Record<string, unknown> | undefined;
  const legacy = sub as unknown as Record<string, unknown>;
  const start = (item?.current_period_start as number) ?? (legacy.current_period_start as number);
  const end = (item?.current_period_end as number) ?? (legacy.current_period_end as number);
  return { start: isoFromUnix(start), end: isoFromUnix(end) };
}

function subscriptionPriceId(sub: Stripe.Subscription): string | null {
  return sub.items?.data?.[0]?.price?.id ?? null;
}

async function findForSubscription(
  store: BillingStore,
  customerId: string | null,
  subscriptionId: string | null,
): Promise<Entitlement | null> {
  if (subscriptionId) {
    const bySub = await store.findEntitlementBySubscription(subscriptionId);
    if (bySub) return bySub;
  }
  if (customerId) return store.findEntitlementByCustomer(customerId);
  return null;
}

export interface WebhookResult {
  handled: boolean;
  duplicate?: boolean;
  reason?: string;
}

export async function handleStripeEvent(
  store: BillingStore,
  event: Stripe.Event,
): Promise<WebhookResult> {
  const isNew = await store.recordEventIfNew(event.id, event.type);
  if (!isNew) return { handled: false, duplicate: true };

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId =
        (session.metadata?.userId as string) ||
        (typeof session.client_reference_id === 'string'
          ? session.client_reference_id
          : null);
      if (!userId) return { handled: false, reason: 'no user id on checkout session' };
      const ent = await ensureEntitlement(store, userId);
      const patch: Partial<Entitlement> = {};
      const customerId = typeof session.customer === 'string' ? session.customer : null;
      const subscriptionId =
        typeof session.subscription === 'string' ? session.subscription : null;
      if (customerId && customerId !== ent.stripeCustomerId) patch.stripeCustomerId = customerId;
      if (subscriptionId && subscriptionId !== ent.stripeSubscriptionId) {
        patch.stripeSubscriptionId = subscriptionId;
      }
      const planId = session.metadata?.planId as PlanId | undefined;
      if (planId && (planId === 'pro' || planId === 'premium')) patch.planId = planId;
      if (Object.keys(patch).length > 0) await store.updateEntitlement(userId, patch);
      return { handled: true };
    }

    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      const sub = event.data.object as Stripe.Subscription;
      const customerId = typeof sub.customer === 'string' ? sub.customer : null;
      const ent = await findForSubscription(store, customerId, sub.id);
      if (!ent) return { handled: false, reason: 'no entitlement for subscription' };
      const period = subscriptionPeriod(sub);
      const planId = planForPriceId(subscriptionPriceId(sub), priceIdByPlan());
      const patch: Partial<Entitlement> = {
        status: STRIPE_STATUS_MAP[sub.status] ?? ent.status,
        stripeSubscriptionId: sub.id,
      };
      if (customerId) patch.stripeCustomerId = customerId;
      if (planId) patch.planId = planId;
      if (period.start) patch.currentPeriodStart = period.start;
      if (period.end) patch.currentPeriodEnd = period.end;
      // A subscription that ended (cancel_at_period_end already passed or
      // status canceled) drops the user back to the free plan definition.
      if (sub.status === 'canceled') patch.planId = 'free';
      await store.updateEntitlement(ent.userId, patch);
      return { handled: true };
    }

    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription;
      const customerId = typeof sub.customer === 'string' ? sub.customer : null;
      const ent = await findForSubscription(store, customerId, sub.id);
      if (!ent) return { handled: false, reason: 'no entitlement for subscription' };
      // The subscription has ended: back to free. Trial fields are NOT
      // touched — a used trial is never re-granted.
      await store.updateEntitlement(ent.userId, {
        planId: 'free',
        status: 'canceled',
        stripeSubscriptionId: sub.id,
      });
      return { handled: true };
    }

    case 'invoice.paid': {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = typeof invoice.customer === 'string' ? invoice.customer : null;
      const subId = invoiceSubscriptionId(invoice);
      const ent = await findForSubscription(store, customerId, subId);
      if (!ent) return { handled: false, reason: 'no entitlement for invoice' };
      const patch: Partial<Entitlement> = { status: 'active' };
      if (subId) patch.stripeSubscriptionId = subId;
      if (customerId) patch.stripeCustomerId = customerId;
      const lineEnd = invoice.lines?.data?.[0]?.period?.end;
      const endIso = isoFromUnix(lineEnd ?? invoice.period_end);
      const startIso = isoFromUnix(invoice.lines?.data?.[0]?.period?.start ?? invoice.period_start);
      if (startIso) patch.currentPeriodStart = startIso;
      if (endIso) patch.currentPeriodEnd = endIso;
      await store.updateEntitlement(ent.userId, patch);
      return { handled: true };
    }

    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = typeof invoice.customer === 'string' ? invoice.customer : null;
      const subId = invoiceSubscriptionId(invoice);
      const ent = await findForSubscription(store, customerId, subId);
      if (!ent) return { handled: false, reason: 'no entitlement for invoice' };
      await store.updateEntitlement(ent.userId, { status: 'past_due' });
      return { handled: true };
    }

    default:
      return { handled: false, reason: `unhandled event type ${event.type}` };
  }
}

function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const legacy = (invoice as unknown as Record<string, unknown>).subscription;
  if (typeof legacy === 'string') return legacy;
  const parent = (invoice as unknown as Record<string, unknown>).parent as
    | Record<string, unknown>
    | undefined;
  const details = parent?.subscription_details as Record<string, unknown> | undefined;
  const sub = details?.subscription;
  return typeof sub === 'string' ? sub : null;
}
