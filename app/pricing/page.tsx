'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckIcon } from '@heroicons/react/24/outline';
import UgentLogo from '@/components/UgentLogo';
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
            ? 'Checkout is not switched on yet — please check back shortly.'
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
    <div className="min-h-screen bg-neutral-50">
      <header className="max-w-6xl mx-auto flex items-center justify-between px-6 py-5">
        <Link href="/" className="flex items-center gap-2" aria-label="Ugent home">
          <UgentLogo className="w-8 h-8" />
          <span className="text-xl font-bold text-neutral-900">Ugent</span>
        </Link>
        <Link href="/auth/login" className="text-sm font-medium text-primary-600 hover:text-primary-700">
          Sign in
        </Link>
      </header>

      <main className="max-w-6xl mx-auto px-6 pb-20">
        <div className="text-center max-w-2xl mx-auto pt-8 pb-12">
          <h1 className="text-4xl font-bold text-neutral-900 mb-3">Pricing</h1>
          <p className="text-neutral-600">
            Every plan includes the full question bank and text-mode Clea.
            Paid plans add live avatar minutes with Clea — counted only while
            she is live with you, never for text chat or quizzes.
          </p>
        </div>

        {error && (
          <div className="max-w-2xl mx-auto mb-8 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-3 items-stretch">
          {PLAN_ORDER.map((planId) => {
            const plan = PLANS[planId];
            const isCurrent = status?.planId === planId;
            const highlighted = planId === 'pro';
            return (
              <div
                key={planId}
                className={`card flex flex-col ${highlighted ? 'ring-2 ring-primary-600' : ''}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <h2 className="text-lg font-semibold text-neutral-900">{plan.name}</h2>
                  {isCurrent && (
                    <span className="text-xs font-medium text-primary-700 bg-primary-50 px-2 py-1 rounded-full">
                      Current plan
                    </span>
                  )}
                </div>
                <p className="text-sm text-neutral-500 mb-4">{plan.blurb}</p>
                <p className="mb-4">
                  <span className="text-4xl font-bold text-neutral-900">
                    ${plan.priceMonthlyUsd}
                  </span>
                  <span className="text-neutral-500"> / month</span>
                </p>
                <ul className="space-y-2 mb-6 flex-1">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-2 text-sm text-neutral-700">
                      <CheckIcon className="w-5 h-5 text-primary-600 shrink-0" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => choose(planId)}
                  disabled={isCurrent || busy === planId}
                  className={highlighted ? 'btn-primary w-full' : 'btn-secondary w-full'}
                >
                  {isCurrent
                    ? 'Current plan'
                    : busy === planId
                      ? 'Starting checkout…'
                      : planId === 'free'
                        ? 'Start free'
                        : `Choose ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>

        <p className="text-center text-sm text-neutral-500 mt-10">
          Paid plans renew monthly and can be cancelled anytime from
          Settings → Billing; access runs to the end of the paid period.
          When your avatar minutes run out, text-mode Clea and the quiz keep
          working — there are no overage charges.
        </p>
      </main>
    </div>
  );
}
