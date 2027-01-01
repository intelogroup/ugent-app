/**
 * The /leaderboard page (UI revamp P3, study §19): one student is not
 * a ranking. The solo state gets its own designed treatment ("Only you
 * so far" + the student's own stats) instead of a one-row table under
 * a "#1" rank card; with company present, the rank card returns.
 */
import { render, screen } from '@testing-library/react';
import LeaderboardPage from '@/app/leaderboard/page';
import { useLocalLeaderboard } from '@/lib/leaderboard';
import type { LeaderboardRow, LocalLeaderboard } from '@/lib/leaderboard/types';

vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/lib/leaderboard', () => ({
  useLocalLeaderboard: vi.fn(),
  addStudyBuddy: vi.fn(),
}));

const mockLocal = vi.mocked(useLocalLeaderboard);

function row(overrides: Partial<LeaderboardRow>): LeaderboardRow {
  return {
    id: 'local-current',
    rank: 1,
    name: 'Jim Dameus',
    avatarSrc: '',
    avatarAlt: 'Jim Dameus',
    averageScore: 80,
    testsCompleted: 3,
    totalCorrect: 48,
    isCurrentUser: true,
    ...overrides,
  };
}

function mockBoard(board: LocalLeaderboard) {
  mockLocal.mockReturnValue({ leaderboard: board, refresh: vi.fn(), user: null } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('/leaderboard', () => {
  it('a lone student gets the solo state, not a fake #1 ranking', async () => {
    mockBoard({ rows: [row({})], currentUserRank: 1, totalMembers: 1, updatedAt: 0 });
    render(<LeaderboardPage />);
    expect(await screen.findByText('Only you so far')).toBeInTheDocument();
    expect(screen.queryByText('Your rank')).not.toBeInTheDocument();
    // The student's own numbers are still shown, as stats.
    expect(screen.getByText('Average score')).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText('Tests completed')).toBeInTheDocument();
  });

  it('with other students present, the rank card and table return', async () => {
    mockBoard({
      rows: [
        row({ id: 'local-other', rank: 1, name: 'Ana Ray', avatarAlt: 'Ana Ray', isCurrentUser: false, averageScore: 92 }),
        row({ rank: 2 }),
      ],
      currentUserRank: 2,
      totalMembers: 2,
      updatedAt: 0,
    });
    render(<LeaderboardPage />);
    expect(await screen.findByText('Your rank')).toBeInTheDocument();
    expect(screen.queryByText('Only you so far')).not.toBeInTheDocument();
    expect(screen.getByText('Ana Ray')).toBeInTheDocument();
    expect(screen.getByText('Jim Dameus')).toBeInTheDocument();
  });
});
