// In-memory BillingStore for tests — mirrors the semantics of the Supabase
// adapter (unique event ids, create-race surfaces as a throw) without a DB.
import type { BillingStore } from '@/lib/billing/service';
import type { AvatarSession, Entitlement } from '@/lib/billing/entitlement';

export function createMemoryStore(): BillingStore & {
  entitlements: Map<string, Entitlement>;
  sessions: Map<string, AvatarSession>;
  events: Set<string>;
} {
  const entitlements = new Map<string, Entitlement>();
  const sessions = new Map<string, AvatarSession>();
  const events = new Set<string>();

  return {
    entitlements,
    sessions,
    events,
    async getEntitlement(userId) {
      return entitlements.get(userId) ?? null;
    },
    async createEntitlement(ent) {
      if (entitlements.has(ent.userId)) throw new Error('duplicate entitlement');
      entitlements.set(ent.userId, { ...ent });
      return ent;
    },
    async updateEntitlement(userId, patch) {
      const cur = entitlements.get(userId);
      if (!cur) throw new Error('entitlement not found');
      entitlements.set(userId, { ...cur, ...patch });
    },
    async findEntitlementByCustomer(customerId) {
      for (const e of entitlements.values()) {
        if (e.stripeCustomerId === customerId) return e;
      }
      return null;
    },
    async findEntitlementBySubscription(subscriptionId) {
      for (const e of entitlements.values()) {
        if (e.stripeSubscriptionId === subscriptionId) return e;
      }
      return null;
    },
    async recordEventIfNew(eventId) {
      if (events.has(eventId)) return false;
      events.add(eventId);
      return true;
    },
    async insertSession(session) {
      sessions.set(session.id, { ...session });
    },
    async getSession(sessionId) {
      return sessions.get(sessionId) ?? null;
    },
    async closeSession(sessionId, endedAt, durationSeconds) {
      const cur = sessions.get(sessionId);
      if (!cur) throw new Error('session not found');
      sessions.set(sessionId, { ...cur, endedAt, durationSeconds });
    },
    async listSessions(userId) {
      return [...sessions.values()].filter((s) => s.userId === userId);
    },
  };
}
