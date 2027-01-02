'use client';

import DashboardLayout from '@/components/DashboardLayout';
import LeaderboardTable from '@/components/leaderboard/LeaderboardTable';
import AddStudyBuddyForm from '@/components/leaderboard/AddStudyBuddyForm';
import Avatar from '@/components/Avatar';
import { StatBlock } from '@/components/ui';
import { useLocalLeaderboard } from '@/lib/leaderboard';

export default function LeaderboardPage() {
  const { leaderboard, refresh, user } = useLocalLeaderboard();

  // A board with one member is not a ranking (study §18): "#1 of 1"
  // against nobody is a fake result wearing rank chrome. The solo
  // state says so plainly and shows the student's own record instead.
  const soloRow =
    leaderboard.rows.length === 1 && leaderboard.rows[0]?.isCurrentUser
      ? leaderboard.rows[0]
      : null;

  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-start justify-between gap-4">
          <h1 className="font-display text-3xl font-semibold text-ink">Leaderboard</h1>
          {user && <Avatar size="lg" />}
        </div>

        {!soloRow && leaderboard.currentUserRank && (
          <StatBlock
            label="Your rank"
            value={
              <>
                #{leaderboard.currentUserRank}
                <span className="ml-2 font-sans text-body font-normal text-text-muted">
                  of {leaderboard.totalMembers}
                </span>
              </>
            }
            delta="Scores from your quiz history"
          />
        )}

        {soloRow ? (
          <section aria-label="Your record so far" className="grid gap-8 md:grid-cols-2">
            <div>
              <h2 className="font-display text-xl font-semibold text-ink">Only you so far</h2>
              <p className="mt-1 max-w-lg text-body text-text-muted">
                Rankings start with your study group. Add a study buddy below and your
                scores line up side by side — until then, this board is your own record.
              </p>
              <dl className="mt-5">
                <div className="flex items-baseline justify-between border-b border-hairline py-3">
                  <dt className="text-sm text-text-muted">Average score</dt>
                  <dd className="text-body font-semibold tabular-nums text-ink">{soloRow.averageScore}%</dd>
                </div>
                <div className="flex items-baseline justify-between border-b border-hairline py-3">
                  <dt className="text-sm text-text-muted">Tests completed</dt>
                  <dd className="text-body font-semibold tabular-nums text-ink">{soloRow.testsCompleted}</dd>
                </div>
              </dl>
            </div>
            <div
              aria-hidden="true"
              className="flex min-h-40 flex-col items-start justify-center rounded-panel border border-dashed border-hairline-strong p-5"
            >
              <p className="text-micro font-semibold uppercase text-text-muted">Study buddy</p>
              <p className="mt-2 text-body text-text-muted">
                No buddy yet. When you add one, their average and test count
                line up beside yours here.
              </p>
            </div>
          </section>
        ) : (
          <LeaderboardTable rows={leaderboard.rows} onChanged={refresh} />
        )}

        <AddStudyBuddyForm onAdded={refresh} />
      </div>
    </DashboardLayout>
  );
}
