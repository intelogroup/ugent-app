import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { AVATAR_CAP_MESSAGE } from '@/lib/billing/entitlement';
import {
  defaultStore,
  startAvatarSession,
  stopAvatarSession,
} from '@/lib/billing/service';

export const dynamic = 'force-dynamic';

/**
 * Avatar-session metering gate.
 *
 * POST { action: 'start' } — checks the user's remaining avatar minutes
 * (monthly pool for paying plans, one-time trial otherwise) and, when
 * allowed, opens a ledger session. At cap: 402 with the user-facing cap
 * message — the avatar must not go live. Text-mode Clea and the quiz do
 * NOT pass through this route and are never gated by it.
 *
 * POST { action: 'stop', sessionId } — closes the session and accrues its
 * wall-clock minutes. Idempotent.
 *
 * The avatar is FloatingAvatar backed by the FlashHead serving layer
 * (services/flashhead): the component takes the voice surface client-side,
 * calls start here, then allocates a face stream at the pod gateway with
 * the returned sessionId as the meter binding. Stop fires when it leaves
 * the surface — and the component also stops the session the moment its
 * face socket drops, so a dead connection never accrues orphan minutes
 * (see components/FloatingAvatar.tsx).
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body: { action?: unknown; sessionId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const store = defaultStore();

  if (body.action === 'start') {
    const result = await startAvatarSession(store, user.id);
    if (!result.ok) {
      return NextResponse.json(
        {
          error: 'avatar_minutes_exhausted',
          message: AVATAR_CAP_MESSAGE,
          state: result.state,
        },
        { status: 402 },
      );
    }
    return NextResponse.json({
      sessionId: result.session.id,
      bucket: result.session.bucket,
      state: result.state,
    });
  }

  if (body.action === 'stop') {
    if (typeof body.sessionId !== 'string') {
      return NextResponse.json({ error: 'invalid_session' }, { status: 400 });
    }
    const closed = await stopAvatarSession(store, user.id, body.sessionId);
    if (!closed) {
      return NextResponse.json({ error: 'session_not_found' }, { status: 404 });
    }
    return NextResponse.json({
      sessionId: closed.id,
      durationSeconds: closed.durationSeconds,
    });
  }

  return NextResponse.json({ error: 'invalid_action' }, { status: 400 });
}
