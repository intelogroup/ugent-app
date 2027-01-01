'use client';

import { useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import LeaderboardTable from '@/components/leaderboard/LeaderboardTable';
import AddStudyBuddyForm from '@/components/leaderboard/AddStudyBuddyForm';
import Avatar from '@/components/Avatar';
import { StatBlock, Tabs } from '@/components/ui';
import { useLocalLeaderboard } from '@/lib/leaderboard';
import { TrophyIcon } from '@heroicons/react/24/outline';

type LeaderboardTab = 'all' | 'weekly';

export default function LeaderboardPage() {
  const { leaderboard, refresh, user } = useLocalLeaderboard();
  const [activeTab, setActiveTab] = useState<LeaderboardTab>('all');

  const tabs: { id: LeaderboardTab; label: string }[] = [
    { id: 'all', label: 'All Time' },
    { id: 'weekly', label: 'Weekly' },
  ];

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
          <div>
            <div className="flex items-center gap-3 mb-2">
              <TrophyIcon className="w-8 h-8 text-neutral-400" />
              <h1 className="font-display text-3xl font-semibold text-ink">Leaderboard</h1>
            </div>
            <p className="text-body text-text-muted">
              Local study group rankings — avatars and scores stay on this device.
            </p>
          </div>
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

        <Tabs
          tabs={tabs}
          value={activeTab}
          onChange={(id) => setActiveTab(id as LeaderboardTab)}
          ariaLabel="Leaderboard period"
        />

        {activeTab === 'weekly' ? (
          <div className="card text-center py-10">
            <p className="text-neutral-600">Weekly rankings coming soon.</p>
            <p className="text-sm text-neutral-500 mt-1">
              For now, use All Time — powered by your local quiz attempts.
            </p>
          </div>
        ) : soloRow ? (
          <section aria-label="Your record so far" className="card space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-ink">Only you so far</h2>
              <p className="mt-1 max-w-lg text-body text-text-muted">
                Rankings start with your study group. Add a study buddy below and your
                scores line up side by side — until then, this board is your own record.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <StatBlock label="Average score" value={`${soloRow.averageScore}%`} />
              <StatBlock label="Tests completed" value={soloRow.testsCompleted} />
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
