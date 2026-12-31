'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface BillingStatus {
  planId: 'free' | 'pro' | 'premium';
  planName: string;
  planPriceMonthlyUsd: number;
  status: string;
  monthlyCapMinutes: number;
  monthlyUsedMinutes: number;
  monthlyRemainingMinutes: number;
  trialGrantedMinutes: number;
  trialUsedMinutes: number;
  trialRemainingMinutes: number;
  periodEnd: string;
  hasBillingAccount: boolean;
}

const STATUS_LABEL: Record<string, string> = {
  none: 'Free',
  active: 'Active',
  trialing: 'Trialing',
  past_due: 'Payment past due',
  canceled: 'Cancelled',
  unpaid: 'Unpaid',
  incomplete: 'Incomplete',
  incomplete_expired: 'Expired',
  paused: 'Paused',
};

export default function BillingTab() {
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/billing/status')
      .then(async (res) => {
        if (!res.ok) throw new Error('status failed');
        setStatus((await res.json()) as BillingStatus);
      })
      .catch(() => setFailed(true));
  }, []);

  const openPortal = async () => {
    setPortalError(null);
    setPortalBusy(true);
    try {
      const res = await fetch('/api/billing/portal', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setPortalError('Could not open the billing portal. Please try again.');
        setPortalBusy(false);
        return;
      }
      window.location.assign(data.url as string);
    } catch {
      setPortalError('Could not open the billing portal. Please try again.');
      setPortalBusy(false);
    }
  };

  if (failed) {
    return (
      <div className="card">
        <h2 className="text-xl font-semibold text-neutral-900 mb-2">Billing</h2>
        <p className="text-sm text-neutral-600">
          We could not load your billing details. Please refresh the page.
        </p>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="card">
        <h2 className="text-xl font-semibold text-neutral-900 mb-2">Billing</h2>
        <p className="text-sm text-neutral-600">Loading your plan…</p>
      </div>
    );
  }

  const isPaid = status.planId !== 'free';
  const monthlyPct =
    status.monthlyCapMinutes > 0
      ? Math.min(100, (status.monthlyUsedMinutes / status.monthlyCapMinutes) * 100)
      : 0;
  const periodEnd = new Date(status.periodEnd).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-6">
      <div className="card">
        <h2 className="text-xl font-semibold text-neutral-900 mb-4">Current plan</h2>
        <div className="flex items-baseline gap-3 mb-1">
          <p className="text-2xl font-bold text-neutral-900">{status.planName}</p>
          <p className="text-sm text-neutral-500">
            {status.planPriceMonthlyUsd > 0
              ? `$${status.planPriceMonthlyUsd} / month`
              : 'No charge'}
          </p>
          <span className="text-xs font-medium text-primary-700 bg-primary-50 px-2 py-1 rounded-full">
            {STATUS_LABEL[status.status] ?? status.status}
          </span>
        </div>
        {isPaid && (
          <p className="text-sm text-neutral-500">
            Current period ends {periodEnd}.
          </p>
        )}
      </div>

      <div className="card">
        <h2 className="text-xl font-semibold text-neutral-900 mb-4">Live avatar minutes</h2>
        {isPaid ? (
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-neutral-700">
                {status.monthlyUsedMinutes} of {status.monthlyCapMinutes} minutes used
              </span>
              <span className="font-medium text-neutral-900">
                {status.monthlyRemainingMinutes} remaining
              </span>
            </div>
            <div className="w-full h-2 bg-neutral-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary-600 rounded-full"
                style={{ width: `${monthlyPct}%` }}
              />
            </div>
            <p className="text-xs text-neutral-500">
              Minutes are counted while Clea is live with you. Text-mode Clea
              and the quiz are never metered.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-neutral-700">
              One-time trial: {status.trialUsedMinutes} of{' '}
              {status.trialGrantedMinutes} minutes used —{' '}
              <span className="font-medium text-neutral-900">
                {status.trialRemainingMinutes} remaining
              </span>
              .
            </p>
            <p className="text-xs text-neutral-500">
              The trial is granted once per account and does not renew.
              Upgrade for a monthly pool of live avatar minutes.
            </p>
          </div>
        )}
      </div>

      <div className="card">
        <h2 className="text-xl font-semibold text-neutral-900 mb-4">Manage</h2>
        <div className="flex flex-wrap gap-3">
          <Link href="/pricing" className="btn-primary inline-block">
            {isPaid ? 'Change plan' : 'Upgrade'}
          </Link>
          {status.hasBillingAccount && (
            <button onClick={openPortal} disabled={portalBusy} className="btn-secondary">
              {portalBusy ? 'Opening…' : 'Manage subscription / cancel'}
            </button>
          )}
        </div>
        {portalError && <p className="text-sm text-red-600 mt-3">{portalError}</p>}
        {status.hasBillingAccount && (
          <p className="text-xs text-neutral-500 mt-3">
            Plan changes and cancellation happen in the secure billing
            portal. Cancellation takes effect at the end of the paid period.
          </p>
        )}
      </div>
    </div>
  );
}
