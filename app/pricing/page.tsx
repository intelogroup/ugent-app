'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckIcon } from '@heroicons/react/24/outline';
import UgentLogo from '@/components/UgentLogo';
import { Button, Chip, SkeletonBlock } from '@/components/ui';
import { PLAN_ORDER, PLANS, type PlanId } from '@/lib/billing/plans';

interface BillingStatus {
  planId: PlanId;
  planName: string;
}

export default function PricingPage() {
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/billing/status')
      .then(async (res) => {
        if (res.status === 401) {
          setSignedIn(false);
          return;
        }
        if (res.ok) {
          setStatus((await res.json()) as BillingStatus);
          setSignedIn(true);
        }
      })
      .catch(() => setSignedIn(false));
  }, []);

  const choose = async (planId: PlanId) => {
    setError(null);
    if (planId === 'free') {
      window.location.assign(signedIn ? '/dashboard' : '/auth/signup');
      return;
    }
    if (!signedIn) {
      window.location.assign('/auth/login?next=/pricing');
      return;
    }
    setBusy(planId);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId }),
      });
      if (res.status === 401) {
        window.location.assign('/auth/login?next=/pricing');
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.url) {
        setError(
          data.error === 'plan_not_configured' || data.error === 'stripe_not_configured'
            ? 'Checkout is not switched on yet. Please check back shortly.'
            : 'Something went wrong starting checkout. Please try again.',
        );
        setBusy(null);
        return;
      }
      window.location.assign(data.url as string);
    } catch {
      setError('Something went wrong starting checkout. Please try again.');
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-background-secondary">
      <header className="max-w-6xl mx-auto flex items-center justify-between px-6 py-5">
        <Link href="/" className="flex items-center gap-2" aria-label="Ugent home">
          <UgentLogo className="w-8 h-8" />
          <span className="font-display text-xl font-semibold text-ink">Ugent</span>
        </Link>
        {signedIn === null ? (
          <SkeletonBlock className="h-4 w-16" />
        ) : signedIn ? (
          <Link href="/dashboard" className="text-sm font-medium text-action hover:text-action-strong">
            Go to dashboard
          </Link>
        ) : (
          <Link href="/auth/login" className="text-sm font-medium text-action hover:text-action-strong">
            Sign in
          </Link>
        )}
      </header>

      <main className="max-w-6xl mx-auto px-6 pb-20">
        <div className="text-center max-w-2xl mx-auto pt-8 pb-12">
          <h1 className="font-display text-4xl font-semibold text-ink mb-3">Pricing</h1>
          <p className="text-text-muted">
            Paid plans add live avatar minutes with Clea, counted only while
            she is live with you, never for text chat or quizzes.
          </p>
        </div>

        <p className="mb-8 border-y border-hairline py-3 text-center text-sm text-text-muted">
          Every plan includes the full question bank and text-mode Clea.
        </p>

        {error && (
          <div className="max-w-2xl mx-auto mb-8 rounded-lg border border-danger/30 bg-danger-tint px-4 py-3 text-sm text-danger">
            {error}
          </div>
        )}

        <div className="grid items-stretch gap-10 md:grid-cols-3 md:gap-0">
          {PLAN_ORDER.map((planId, index) => {
            const plan = PLANS[planId];
            const isCurrent = status?.planId === planId;
            const recommended = planId === 'pro';
            // Video-rules audit V6 (Rule 36): every tier carries the
            // same feature anatomy, drawn from the plan data. The old
            // difference-only filter left the paid cards with a single
            // line while Free listed three.
            const features = plan.features;
            const minutesLine =
              planId === 'free'
                ? `${plan.trialAvatarMinutes} live avatar minutes · one-time`
                : `${plan.avatarMinutesPerPeriod.toLocaleString('en-US')} live avatar minutes / month`;
            return (
              <div
                key={planId}
                className={`flex flex-col px-1 py-2 md:px-7 ${
                  index > 0 ? 'md:border-l md:border-hairline' : 'md:pl-0'
                } ${recommended ? 'rounded-panel bg-sunken md:-my-3 md:py-5' : ''}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <h2 className="text-lg font-semibold text-ink">{plan.name}</h2>
                  <span className="flex items-center gap-2">
                    {recommended && <Chip tone="accent">Recommended</Chip>}
                    {isCurrent && <Chip>Current plan</Chip>}
                  </span>
                </div>
                <p className="text-sm text-text-muted mb-4">{plan.blurb}</p>
                <p className="mb-1">
                  <span className="font-display text-[40px] font-semibold leading-none text-ink tabular-nums">
                    ${plan.priceMonthlyUsd}
                  </span>
                  <span className="text-text-muted"> / month</span>
                </p>
                <p className="mb-5 text-body font-semibold tabular-nums text-ink">{minutesLine}</p>
                <ul className="mb-6 flex-1">
                  {features.map((feature) => (
                    <li key={feature} className="flex gap-2 border-b border-hairline py-2 text-sm text-ink">
                      <CheckIcon className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.75} />
                      {feature}
                    </li>
                  ))}
                </ul>
                {!isCurrent && (
                  <Button
                    variant={recommended ? 'primary' : 'secondary'}
                    loading={busy === planId}
                    onClick={() => choose(planId)}
                    className="w-full"
                  >
                    {planId === 'free'
                      ? 'Start free'
                      : `Start ${plan.name} · $${plan.priceMonthlyUsd}/mo`}
                  </Button>
                )}
                {/* Video-rules audit V6/V8 (Rules 36/37): the safety net
                    sits inside the paid cards, at the moment of
                    hesitation, not only in the footer small print. */}
                {planId !== 'free' && (
                  <p className="mt-3 text-center text-xs text-text-muted">
                    Cancel anytime from Settings → Billing · no overage charges
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <p className="text-center text-sm text-neutral-500 mt-10">
          Paid plans renew monthly and can be cancelled anytime from
          Settings → Billing; access runs to the end of the paid period.
          When your avatar minutes run out, text-mode Clea and the quiz keep
          working. There are no overage charges.
        </p>
      </main>
    </div>
  );
}
