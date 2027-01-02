'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, RowsSkeleton, StatSkeleton } from '@/components/ui';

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
      <div>
        <h2 className="text-xl font-semibold text-ink mb-2">Billing</h2>
        <p className="text-sm text-text-muted">
          We could not load your billing details. Please refresh the page.
        </p>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="space-y-6">
        <StatSkeleton />
        <StatSkeleton />
        <RowsSkeleton rows={2} />
      </div>
    );
  }

  const isPaid = status.planId !== 'free';
  const monthlyRemainingPct =
    status.monthlyCapMinutes > 0
      ? Math.min(100, (status.monthlyRemainingMinutes / status.monthlyCapMinutes) * 100)
      : 0;
  const trialRemainingPct =
    status.trialGrantedMinutes > 0
      ? Math.min(100, (status.trialRemainingMinutes / status.trialGrantedMinutes) * 100)
      : 0;
  const periodEnd = new Date(status.periodEnd).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // SS6.11 ledger: plan line, minutes as a data band, actions as rows.
  // "Free" appears once in this viewport (the plan line); the status
  // word is plain text beside it, never a second chip saying the same.
  const statusLine = isPaid
    ? `${STATUS_LABEL[status.status] ?? status.status} · current period ends ${periodEnd}`
    : status.status === 'none'
      ? `${status.trialGrantedMinutes} trial minutes · ${status.trialUsedMinutes} used · never renews`
      : (STATUS_LABEL[status.status] ?? status.status);
  const remainingPct = isPaid ? monthlyRemainingPct : trialRemainingPct;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-hairline pb-5">
        <div>
          <p className="text-micro font-semibold uppercase text-text-muted">Current plan</p>
          <p className="mt-1 font-display text-stat font-semibold leading-none text-ink">
            {status.planName}
            {status.planPriceMonthlyUsd > 0 && (
              <span className="ml-2 align-middle font-sans text-body font-normal tabular-nums text-text-muted">
                ${status.planPriceMonthlyUsd} / month
              </span>
            )}
          </p>
          <p className="mt-2 text-caption text-text-muted">{statusLine}</p>
        </div>
        <Link href="/pricing" className="btn-primary inline-block">
          {isPaid ? 'Change plan' : 'Upgrade'}
        </Link>
      </div>

      <div className="border-b border-hairline py-5">
        <p className="text-micro font-semibold uppercase text-text-muted">Live avatar minutes</p>
        {isPaid ? (
          <div className="mt-2 space-y-3">
            <p className="text-stat leading-none text-ink tabular-nums">
              {status.monthlyRemainingMinutes.toLocaleString('en-US')}
              <span className="ml-2 align-middle font-sans text-caption font-normal text-text-muted">
                of {status.monthlyCapMinutes.toLocaleString('en-US')} minutes remaining —{' '}
                {status.monthlyUsedMinutes.toLocaleString('en-US')} used
              </span>
            </p>
            <MinutesTrack remainingPct={remainingPct} />
            <p className="text-xs text-text-muted">
              Minutes are counted while Clea is live with you. Text-mode Clea
              and the quiz are never metered.
            </p>
          </div>
        ) : (
          <div className="mt-2 space-y-3">
            <p className="text-stat leading-none text-ink tabular-nums">
              {status.trialRemainingMinutes.toLocaleString('en-US')}
              <span className="ml-2 align-middle font-sans text-caption font-normal text-text-muted">
                of {status.trialGrantedMinutes.toLocaleString('en-US')} one-time trial minutes
                remaining — {status.trialUsedMinutes.toLocaleString('en-US')} used
              </span>
            </p>
            <MinutesTrack remainingPct={remainingPct} />
            <p className="text-xs text-text-muted">
              The trial is granted once per account and does not renew.
              Upgrade for a monthly pool of live avatar minutes.
            </p>
          </div>
        )}
      </div>

      {status.hasBillingAccount && (
        <div className="flex flex-wrap items-center justify-between gap-3 py-5">
          <div>
            <p className="text-body font-medium text-ink">Billing portal</p>
            <p className="mt-0.5 text-xs text-text-muted">
              Plan changes and cancellation happen in the secure billing
              portal. Cancellation takes effect at the end of the paid period.
            </p>
          </div>
          <Button variant="secondary" onClick={openPortal} loading={portalBusy}>
            Open billing portal
          </Button>
        </div>
      )}
      {portalError && <p className="text-sm text-error">{portalError}</p>}
    </div>
  );
}

/** Ink track of what remains, with the accent marking the remaining point (SS6.11). */
function MinutesTrack({ remainingPct }: { remainingPct: number }) {
  return (
    <div className="relative h-1.5 w-full rounded-full bg-sunken" role="presentation">
      <div className="h-full rounded-full bg-ink" style={{ width: `${remainingPct}%` }} />
      <span
        aria-hidden="true"
        className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-action ring-2 ring-white"
        style={{ left: `${remainingPct}%` }}
      />
    </div>
  );
}
