'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import DashboardLayout from '@/components/DashboardLayout';
import {
  Sparkline,
  StatBlock,
  StatSkeleton,
  RowsSkeleton,
} from '@/components/ui';
import { RankedBarList } from '@/components/dashboard/RankedBarList';
import {
  getQuizAttempts,
  QuizAttempt,
} from '@/lib/quizAttempts';
import {
  buildAccuracyHero,
  buildFocusRows,
} from '@/lib/performance';

export default function Home() {
  // null = still loading. The page renders skeletons until the history
  // lands — never a flash of zeros that reads as real data.
  const [attempts, setAttempts] = useState<QuizAttempt[] | null>(null);

  useEffect(() => {
    let active = true;

    getQuizAttempts().then((nextAttempts) => {
      if (active) setAttempts(nextAttempts);
    });

    return () => {
      active = false;
    };
  }, []);

  const loaded = attempts ?? [];
  const totalQuestions = loaded.reduce((sum, attempt) => sum + attempt.total, 0);
  const hero = buildAccuracyHero(loaded);
  const systemFocus = buildFocusRows(loaded);
  const recent = loaded.length > 0 ? loaded[loaded.length - 1] : null;
  const recentScore = recent && recent.total > 0 ? Math.round((recent.correct / recent.total) * 100) : 0;

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[1280px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl! font-bold text-neutral-900">Good morning</h1>
          <Link
            href="/create-test"
            className="pressable inline-flex items-center gap-2 rounded-full bg-action py-3 pl-5 pr-4 text-sm font-semibold text-white shadow-card transition-colors hover:bg-action-strong"
          >
            Start new test
            <ArrowRightIcon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </header>

        <section aria-labelledby="progress-heading">
          <div className="mb-3">
            <h2 id="progress-heading" className="text-base! font-semibold text-neutral-900">Your progress</h2>
            <p className="mt-0.5 text-xs text-neutral-400">Lifetime activity across tests and curriculum</p>
          </div>

          {attempts === null ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="sm:col-span-2"><StatSkeleton /></div>
              <StatSkeleton />
              <StatSkeleton />
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {/* Ruling 6: the hero stat is the accuracy trend — the
                  overall accuracy as the numeral, the recent-test trend
                  as its sparkline, the change vs earlier history as the
                  delta. It takes two columns so the hierarchy is size,
                  not just position. */}
              <div data-testid="accuracy-hero" className="sm:col-span-2">
                <StatBlock
                  className="h-full"
                  label="Average accuracy"
                  value={`${hero.value}%`}
                  sparkline={<Sparkline points={hero.sparkline} width={168} height={40} />}
                  delta={
                    hero.deltaPoints === null ? (
                      <span className="text-text-muted">Across all completed tests</span>
                    ) : hero.deltaPoints === 0 ? (
                      <span className="text-text-muted">No change vs your earlier tests</span>
                    ) : (
                      <span className={hero.deltaPoints > 0 ? 'text-emerald-700' : 'text-danger'}>
                        {hero.deltaPoints > 0 ? '↑' : '↓'} {Math.abs(hero.deltaPoints)} pts vs your earlier tests
                      </span>
                    )
                  }
                />
              </div>

              <StatBlock
                className="h-full border-hairline xl:border-l xl:pl-6"
                label="Tests completed"
                value={loaded.length.toString()}
                delta={<span className="text-text-muted">Practice sessions</span>}
              />

              <StatBlock
                className="h-full border-hairline xl:border-l xl:pl-6"
                label="Questions solved"
                value={totalQuestions.toLocaleString()}
                delta={<span className="text-text-muted">Total question volume</span>}
              />

            </div>
          )}
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="focus-heading">
          <div className="mb-3">
            <h2 id="focus-heading" className="text-base! font-semibold text-neutral-900">Current focus</h2>
            <p className="mt-0.5 text-xs text-neutral-400">Your weakest areas by accuracy</p>
          </div>

          {attempts === null ? (
            <RowsSkeleton rows={3} />
          ) : (
            <div className="border-y border-hairline px-1 py-1">
              {loaded.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <p className="text-sm font-medium text-neutral-700">Your focus areas will appear here</p>
                  <p className="mt-1 max-w-sm text-xs leading-5 text-neutral-400">Complete a practice block to establish your first accuracy benchmark.</p>
                  <Link href="/create-test" className="btn-primary mt-4">
                    Create practice block
                  </Link>
                </div>
              ) : systemFocus.length === 0 ? (
                <p className="text-sm text-neutral-400">
                  Complete a few tests to see where to focus.
                </p>
              ) : (
                <RankedBarList
                  rows={systemFocus.map((system) => ({
                    name: system.label,
                    title: system.fullLabel ?? undefined,
                    detail: `${system.total} questions · ${system.tests} ${system.tests === 1 ? 'test' : 'tests'}`,
                    accuracy: system.accuracy,
                    tone: 'warning' as const,
                    // A single-system row can be studied directly; a
                    // shaped multi-focus label cannot, so it carries
                    // no action rather than a wrong one.
                    action: system.fullLabel
                      ? undefined
                      : {
                          label: 'Study 10',
                          href: `/quiz?limit=10&mode=tutor&system=${encodeURIComponent(system.label)}`,
                        },
                  }))}
                />
              )}
            </div>
          )}
        </section>

        {attempts !== null && recent && (
          <aside aria-label="Most recent test" className="rounded-2xl bg-background-primary p-5 shadow-card">
            <p className="text-micro font-semibold uppercase text-text-muted">Most recent test</p>
            <p className="mt-3 text-sm font-semibold text-ink">{recent.subject || recent.system || 'Mixed'} test</p>
            <p className="mt-1 text-xs tabular-nums text-text-muted">
              {new Date(recent.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
              {' · '}{recent.total} questions · {recent.total - recent.correct} incorrect
            </p>
            <p className="mt-3 text-stat leading-none tabular-nums text-ink">{recentScore}%</p>
            <Link href="/tests" className="mt-4 inline-block text-sm font-semibold text-action-deep underline decoration-action/40 underline-offset-4 hover:text-action">
              All tests
            </Link>
          </aside>
        )}
        </div>
      </div>
    </DashboardLayout>
  );
}
