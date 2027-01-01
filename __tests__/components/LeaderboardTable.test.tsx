/**
 * LeaderboardTable (UI revamp P3, study §19): the "You You" defect.
 * The current-user row showed the fallback name "You" AND the "You"
 * badge — the name twice. Pins: with the fallback name there is
 * exactly one "You" on the row; with a real name, name + badge.
 */
import { render, screen } from '@testing-library/react';
import LeaderboardTable from '@/components/leaderboard/LeaderboardTable';
import type { LeaderboardRow } from '@/lib/leaderboard/types';

function row(overrides: Partial<LeaderboardRow>): LeaderboardRow {
  return {
    id: 'local-current',
    rank: 1,
    name: 'You',
    avatarSrc: '',
    avatarAlt: 'You',
    averageScore: 80,
    testsCompleted: 3,
    totalCorrect: 48,
    isCurrentUser: true,
    ...overrides,
  };
}

describe('LeaderboardTable', () => {
  it('the fallback-named current user reads "You" exactly once — no badge doubling it', () => {
    const { container } = render(<LeaderboardTable rows={[row({})]} onChanged={() => {}} />);
    const matches = screen.getAllByText('You');
    expect(matches).toHaveLength(1);
    expect(container.textContent).not.toContain('You You');
  });

  it('a named current user shows the name with the badge beside it', () => {
    render(
      <LeaderboardTable
        rows={[row({ name: 'Jim Dameus', avatarAlt: 'Jim Dameus' })]}
        onChanged={() => {}}
      />,
    );
    expect(screen.getByText('Jim Dameus')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
  });

  it('other rows never get the badge', () => {
    render(
      <LeaderboardTable
        rows={[row({ id: 'local-other', name: 'Ana Ray', avatarAlt: 'Ana Ray', isCurrentUser: false })]}
        onChanged={() => {}}
      />,
    );
    expect(screen.queryByText('You')).not.toBeInTheDocument();
  });
});
