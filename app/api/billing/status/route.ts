import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { PLANS } from '@/lib/billing/plans';
import {
  defaultStore,
  ensureEntitlement,
  getUsageState,
} from '@/lib/billing/service';

export const dynamic = 'force-dynamic';

/**
 * GET /api/billing/status — the signed-in user's plan + avatar-minute
 * state, for the Settings billing tab and the pricing page.
 */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const store = defaultStore();
  const ent = await ensureEntitlement(store, user.id);
  const state = await getUsageState(store, user.id);
  return NextResponse.json({
    ...state,
    planName: PLANS[state.planId].name,
    planPriceMonthlyUsd: PLANS[state.planId].priceMonthlyUsd,
    hasBillingAccount: Boolean(ent.stripeCustomerId),
  });
}
