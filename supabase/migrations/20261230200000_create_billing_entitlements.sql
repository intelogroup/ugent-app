-- Payments + avatar-minute metering (adopted pricing package, Jim, Dec 30 2026).
-- Free: legacy quiz + ONE-TIME 15 avatar minutes. Pro $49/mo: 1,000 avatar
-- minutes/month. Premium $99/mo: 2,500 avatar minutes/month. Metering unit =
-- wall-clock minutes while Clea is live in an avatar session.
--
-- entitlements: one row per user; the ONLY source of truth for "paid".
-- avatar_sessions: the usage ledger — each session is stamped at start with
--   the bucket it draws from ('trial' | 'plan'); duration is wall-clock.
-- stripe_events: webhook idempotency ledger (one row per processed event).
-- All writes are service-role only (server routes + webhook). Users may
-- read their own entitlement/sessions; stripe_events has no user access.

CREATE TABLE IF NOT EXISTS entitlements (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id),
  plan_id TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'none',
  stripe_customer_id TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  trial_minutes_granted INTEGER NOT NULL DEFAULT 15,
  trial_granted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_entitlements_customer ON entitlements(stripe_customer_id);
CREATE INDEX IF NOT EXISTS idx_entitlements_subscription ON entitlements(stripe_subscription_id);

ALTER TABLE entitlements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users can view own entitlement"
  ON entitlements FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE TABLE IF NOT EXISTS avatar_sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  bucket TEXT NOT NULL CHECK (bucket IN ('trial', 'plan')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_avatar_sessions_user_started ON avatar_sessions(user_id, started_at);

ALTER TABLE avatar_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users can view own avatar sessions"
  ON avatar_sessions FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE TABLE IF NOT EXISTS stripe_events (
  event_id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE stripe_events ENABLE ROW LEVEL SECURITY;
