'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import DashboardLayout from '@/components/DashboardLayout';
import { CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartSkeleton, RowsSkeleton, StatBlock, StatSkeleton } from '@/components/ui';
import { RankedBarList } from '@/components/dashboard/RankedBarList';
import { getQuizAttempts, QuizAttempt } from '@/lib/quizAttempts';
import { buildCoverageRows, buildTrendPoints } from '@/lib/performance';

export default function Analytics() {
  // null = still loading; skeletons render until the history lands.
  const [attempts, setAttempts] = useState<QuizAttempt[] | null>(null);

  useEffect(() => {
    getQuizAttempts().then(setAttempts);
  }, []);

  const loaded = attempts ?? [];
  const totalQuestions = loaded.reduce((sum, attempt) => sum + attempt.total, 0);
  const totalCorrect = loaded.reduce((sum, attempt) => sum + attempt.correct, 0);
  const averageScore = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
  const totalTimeMinutes = Math.round(loaded.reduce((sum, attempt) => sum + attempt.timeSpentSeconds, 0) / 60);
  // Chronological (oldest → newest) with real dates — lib/performance.
  // The previous builder plotted the newest-first array as-is, so the
  // line ran backwards in time and this delta's sign was inverted.
  const trend = buildTrendPoints(loaded);
  const coverage = buildCoverageRows(loaded);
  const trendDelta = trend.length > 1 ? trend[trend.length - 1].score - trend[0].score : null;

  return (
    <DashboardLayout>
      <div className="workspace-page">
        <header className="workspace-header">
          <div>
            <p className="workspace-eyebrow">Performance</p>
            <h1 className="workspace-title">Analytics</h1>
            <p className="workspace-subtitle">Only the signals that help you choose what to study next.</p>
          </div>
          <Link href="/create-test" className="btn-primary whitespace-nowrap">New test</Link>
        </header>

        {attempts === null ? (
          <>
            <section aria-label="Loading summary" className="mb-5 grid gap-4 sm:grid-cols-3">
              <StatSkeleton />
              <StatSkeleton />
              <StatSkeleton />
            </section>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]">
              <ChartSkeleton />
              <RowsSkeleton rows={5} />
            </div>
          </>
        ) : (
          <>
            <section aria-label="Summary" className="mb-5 grid gap-4 sm:grid-cols-3">
              <StatBlock
                label="Questions"
                value={totalQuestions.toLocaleString()}
                delta={<span className="text-text-muted">across {loaded.length} {loaded.length === 1 ? 'test' : 'tests'}</span>}
              />
              <StatBlock
                label="Accuracy"
                value={`${averageScore}%`}
                delta={<span className="text-text-muted">{totalCorrect.toLocaleString()} correct</span>}
              />
              <StatBlock
                label="Study time"
                value={
                  <>
                    {totalTimeMinutes}
                    <span className="ml-1 text-base font-medium text-text-subtle">min</span>
                  </>
                }
                delta={<span className="text-text-muted">Recorded in tests</span>}
              />
            </section>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]">
              <section className="card">
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold tracking-tight text-neutral-900">Score trend</h2>
                    <p className="mt-0.5 text-xs text-neutral-500">Accuracy across completed tests</p>
                  </div>
                  {trendDelta !== null && (
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${trendDelta >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                      {trendDelta >= 0 ? '+' : ''}{trendDelta} pts
                    </span>
                  )}
                </div>

                {trend.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-neutral-100 px-5 text-center">
                    <p className="text-sm font-semibold text-neutral-800">Your trend starts with one test</p>
                    <p className="mb-5 mt-1 max-w-sm text-xs leading-5 text-neutral-500">Complete a question set to create your baseline.</p>
                    <Link href="/create-test" className="btn-secondary">Build a test</Link>
                  </div>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={trend} margin={{ top: 16, right: 16, bottom: 0, left: -24 }}>
                        <CartesianGrid stroke="#E7E5E1" vertical={false} />
                        <XAxis dataKey="dateLabel" axisLine={false} tickLine={false} tick={{ fill: '#9A9893', fontSize: 11 }} interval="preserveStartEnd" />
                        <YAxis domain={[0, 100]} ticks={[0, 50, 100]} axisLine={false} tickLine={false} tick={{ fill: '#9A9893', fontSize: 11 }} />
                        <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E7E5E1', background: '#FFFFFF', boxShadow: '0 12px 30px rgba(28,28,28,.10)', fontSize: 12 }} formatter={(value) => [`${value}%`, 'Accuracy']} />
                        <Line type="monotone" dataKey="score" stroke="#0080FB" strokeWidth={2.5} dot={{ r: 3, fill: '#0080FB', strokeWidth: 0 }} activeDot={{ r: 5, fill: '#0080FB', stroke: '#fff', strokeWidth: 2 }}>
                          {/* Direct label: the last value sits on the line
                              itself (study §6) — no legend to look up. */}
                          <LabelList
                            dataKey="score"
                            content={(props: any) => {
                              if (props.index !== trend.length - 1) return null;
                              return (
                                <text x={props.x} y={props.y - 10} textAnchor="middle" fontSize={12} fontWeight={600} fill="#11224E">
                                  {`${props.value}%`}
                                </text>
                              );
                            }}
                          />
                        </Line>
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              <section className="card">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-neutral-900">Coverage</h2>
                  <p className="mt-0.5 text-xs text-neutral-500">Accuracy by focus, strongest to weakest</p>
                </div>
                {coverage.length === 0 ? (
                  <div className="py-16 text-center text-xs leading-5 text-neutral-500">Subject-level results will appear after your first test.</div>
                ) : (
                  <div className="mt-2">
                    <RankedBarList
                      rows={coverage.map((item) => ({
                        name: item.label,
                        title: item.fullLabel ?? undefined,
                        detail: `${item.total} questions · ${item.tests} ${item.tests === 1 ? 'test' : 'tests'}`,
                        accuracy: item.accuracy,
                        tone: item.weakest ? ('warning' as const) : ('action' as const),
                      }))}
                    />
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
