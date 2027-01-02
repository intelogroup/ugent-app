'use client';

import { useEffect, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import Link from 'next/link';
import { SkeletonBlock } from '@/components/ui';
import { getQuizAttempts, QuizAttempt } from '@/lib/quizAttempts';

function formatDuration(seconds: number) {
  const mins = Math.round(seconds / 60);
  return mins < 1 ? '<1 min' : `${mins} min`;
}

export default function Tests() {
  // null until the first load lands: the rows and the empty state are
  // gated behind it, so a returning student never sees a flash of
  // "No completed tests yet" for history that is still loading
  // (leftover fix — the dashboard's loading gate, PR #13).
  // Real zeros after load still render as zeros.
  const [attempts, setAttempts] = useState<QuizAttempt[] | null>(null);

  useEffect(() => {
    getQuizAttempts().then((a) => setAttempts([...a].reverse()));
  }, []);

  const list = attempts ?? [];
  const totalQuestions = list.reduce((sum, attempt) => sum + attempt.total, 0);
  const totalIncorrect = list.reduce((sum, attempt) => sum + (attempt.total - attempt.correct), 0);
  const avgScore =
    list.length > 0
      ? Math.round((list.reduce((s, a) => s + a.correct / a.total, 0) / list.length) * 100)
      : 0;

  return (
    <DashboardLayout>
      <div className="workspace-page">
        <header className="workspace-header">
          <div>
            <p className="workspace-eyebrow">Performance</p>
            <h1 className="workspace-title">My tests</h1>
            {/* Deslop P2 (SS6.04): the three-stat card duplicated Dashboard
                and Analytics and is cut. Orientation survives as one
                compact summary line; the numbers with a next action —
                incorrect counts — live on the rows and the rail. */}
            {attempts !== null && list.length > 0 && (
              <p className="workspace-subtitle tabular-nums">
                {list.length} tests · {avgScore}% average · {totalQuestions.toLocaleString()} questions
              </p>
            )}
          </div>
          <Link href="/create-test" className="btn-primary whitespace-nowrap">
            New test
          </Link>
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section>
            {attempts === null ? (
              <div className="divide-y divide-hairline border-y border-hairline" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-4 py-4">
                    <SkeletonBlock className="h-9 w-10" />
                    <div>
                      <SkeletonBlock className="h-4 w-44" />
                      <SkeletonBlock className="mt-2 h-3 w-60" />
                    </div>
                    <SkeletonBlock className="h-6 w-28" />
                  </div>
                ))}
              </div>
            ) : list.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-sm font-semibold text-ink">No completed tests yet</p>
                <p className="mx-auto mb-5 mt-1 max-w-sm text-xs leading-5 text-text-muted">Your score history will appear here after your first question set.</p>
                <Link href="/create-test" className="btn-primary inline-flex">Build your first test</Link>
              </div>
            ) : (
              <div className="divide-y divide-hairline border-y border-hairline">
                {list.map((test) => {
                  const score = test.total > 0 ? Math.round((test.correct / test.total) * 100) : 0;
                  const incorrect = test.total - test.correct;
                  const date = new Date(test.timestamp);
                  return (
                    <div
                      key={test.timestamp}
                      className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-4 py-4"
                    >
                      <div className="text-center">
                        <p className="text-xl font-semibold leading-none tabular-nums text-ink">
                          {date.toLocaleDateString(undefined, { day: 'numeric' })}
                        </p>
                        <p className="mt-1 text-micro font-semibold uppercase text-text-muted">
                          {date.toLocaleDateString(undefined, { month: 'short' })}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-ink">{test.subject || test.system || 'Mixed'} test</h3>
                        <p className="mt-1 text-xs tabular-nums text-text-muted">
                          {test.total} questions
                          <span className="mx-2 text-text-faint">·</span>{formatDuration(test.timeSpentSeconds)}
                          <span className="mx-2 text-text-faint">·</span>{date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <p className="hidden text-right text-xs tabular-nums text-text-muted sm:block">
                          <span className="font-semibold text-ink">{incorrect}</span> incorrect
                        </p>
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-neutral-200">
                          <div className="h-full rounded-full bg-ink" style={{ width: `${score}%` }} />
                        </div>
                        <p className="w-12 text-right text-xl font-semibold tabular-nums text-ink">{score}%</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* The aggregate the rows add up to. The plan's "Review all
              incorrect" action has no review flow to point at yet — the
              rail carries the count honestly rather than a dead button;
              wiring the action is a follow-up (DESLOP-P2.md). */}
          {attempts !== null && list.length > 0 && (
            <aside className="hidden lg:block">
              <div className="sticky top-0 rounded-2xl bg-background-primary p-5 shadow-card">
                <p className="text-micro font-semibold uppercase text-text-muted">Incorrect answers</p>
                <p className="mt-2 text-stat leading-none tabular-nums text-ink">{totalIncorrect.toLocaleString()}</p>
                <p className="mt-3 text-sm leading-6 text-text-muted">
                  Across {list.length} completed tests. Each row shows its own
                  incorrect count — that is the review queue, test by test.
                </p>
              </div>
            </aside>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
