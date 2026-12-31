'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Chip, RowsSkeleton, StatBlock, StatSkeleton } from '@/components/ui';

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
      <div className="space-y-6">
        <StatSkeleton />
        <StatSkeleton />
        <RowsSkeleton rows={2} />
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
      <StatBlock
        label={
          status.planPriceMonthlyUsd > 0
            ? `Current plan — $${status.planPriceMonthlyUsd} / month`
            : 'Current plan — no charge'
        }
        value={status.planName}
        delta={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Chip tone="accent">{STATUS_LABEL[status.status] ?? status.status}</Chip>
            {isPaid && <span className="text-text-muted">Current period ends {periodEnd}.</span>}
          </span>
        }
      />

      <div className="card">
        <h2 className="text-xl font-semibold text-neutral-900 mb-4">Live avatar minutes</h2>
        {isPaid ? (
          <div className="space-y-3">
            <p className="font-display text-stat font-semibold leading-none text-ink tabular-nums">
              {status.monthlyRemainingMinutes.toLocaleString('en-US')}
              <span className="ml-2 align-middle font-sans text-caption font-normal text-text-muted">
                of {status.monthlyCapMinutes.toLocaleString('en-US')} minutes remaining —{' '}
                {status.monthlyUsedMinutes.toLocaleString('en-US')} used
              </span>
            </p>
            <div className="w-full h-2 bg-neutral-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-action rounded-full"
                style={{ width: `${monthlyPct}%` }}
              />
            </div>
            <p className="text-xs text-neutral-500">
              Minutes are counted while Clea is live with you. Text-mode Clea
              and the quiz are never metered.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="font-display text-stat font-semibold leading-none text-ink tabular-nums">
              {status.trialRemainingMinutes.toLocaleString('en-US')}
              <span className="ml-2 align-middle font-sans text-caption font-normal text-text-muted">
                of {status.trialGrantedMinutes.toLocaleString('en-US')} one-time trial minutes
                remaining — {status.trialUsedMinutes.toLocaleString('en-US')} used
              </span>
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
            <Button variant="secondary" onClick={openPortal} loading={portalBusy}>
              Manage subscription / cancel
            </Button>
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
