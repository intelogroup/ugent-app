'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ChartPieIcon,
  Squares2X2Icon,
} from '@heroicons/react/24/outline';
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
  const [blocksCompleted, setBlocksCompleted] = useState(0);
  const [totalBlocks, setTotalBlocks] = useState(0);

  useEffect(() => {
    let active = true;

    getQuizAttempts().then((nextAttempts) => {
      if (active) setAttempts(nextAttempts);
    });

    fetch('/api/curriculum-progress')
      .then((r) => r.json())
      .then((json) => {
        if (active && Array.isArray(json.blockIds)) setBlocksCompleted(json.blockIds.length);
      })
      .catch(() => {});

    fetch('/api/curriculum')
      .then((r) => r.json())
      .then((json) => {
        if (!active || !json.curriculum?.weeks) return;
        let total = 0;
        for (const week of json.curriculum.weeks) {
          for (const day of week.days ?? []) {
            total += (day.blocks ?? []).length;
          }
        }
        setTotalBlocks(total);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const loaded = attempts ?? [];
  const totalQuestions = loaded.reduce((sum, attempt) => sum + attempt.total, 0);
  const hero = buildAccuracyHero(loaded);
  const systemFocus = buildFocusRows(loaded);
  const curriculumProgress = totalBlocks > 0 ? Math.min(Math.round((blocksCompleted / totalBlocks) * 100), 100) : 0;

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[1280px] space-y-6">
        <header>
          <h1 className="text-2xl! font-bold text-neutral-900">Good morning</h1>
          <p className="mt-1 text-sm text-neutral-500">Here is your study progress at a glance.</p>
        </header>

        <section aria-label="Study actions" className="grid gap-3 md:grid-cols-[1.6fr_1fr]">
          <Link
            href="/create-test"
            className="pressable group flex min-h-20 items-center gap-4 rounded-[20px] bg-action px-5 py-4 text-white shadow-card transition-colors hover:bg-action-strong"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/15">
              <Squares2X2Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">Start new test</span>
              <span className="mt-0.5 block text-xs text-white/80">Build a focused practice block</span>
            </span>
          </Link>

          <Link
            href="/curriculum"
            className="pressable card group flex min-h-20 items-center gap-3"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-action-tint text-action">
              <ChartPieIcon className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-neutral-900">Curriculum</span>
              <span className="mt-0.5 block text-xs text-neutral-400">View your schedule</span>
            </span>
          </Link>
        </section>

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
                        {hero.deltaPoints > 0 ? '▲' : '▼'} {Math.abs(hero.deltaPoints)} pts vs your earlier tests
                      </span>
                    )
                  }
                />
              </div>

              <StatBlock
                className="h-full"
                label="Tests completed"
                value={loaded.length.toString()}
                delta={<span className="text-text-muted">Practice sessions</span>}
              />

              <StatBlock
                className="h-full"
                label="Questions solved"
                value={totalQuestions.toLocaleString()}
                delta={<span className="text-text-muted">Total question volume</span>}
              />

              <StatBlock
                className="h-full"
                label="Curriculum blocks"
                value={
                  <>
                    {blocksCompleted}
                    {totalBlocks > 0 && (
                      <span className="ml-1 text-base font-medium text-text-subtle">/ {totalBlocks}</span>
                    )}
                  </>
                }
                delta={
                  <span className="block">
                    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
                      <span className="block h-full rounded-full bg-action" style={{ width: `${curriculumProgress}%` }} />
                    </span>
                    <span className="mt-1.5 block text-text-muted">{curriculumProgress}% complete</span>
                  </span>
                }
              />
            </div>
          )}
        </section>

        <section aria-labelledby="focus-heading">
          <div className="mb-3">
            <h2 id="focus-heading" className="text-base! font-semibold text-neutral-900">Current focus</h2>
            <p className="mt-0.5 text-xs text-neutral-400">Your weakest areas by accuracy</p>
          </div>

          {attempts === null ? (
            <RowsSkeleton rows={3} />
          ) : (
            <div className="card">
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
                  }))}
                />
              )}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
