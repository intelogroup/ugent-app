/**
 * The /tests page (leftover fix): the stats and the empty state used to
 * render against an empty array before the history loaded, flashing
 * "0 completed / 0% / 0 questions / No completed tests yet" at students
 * with history. They are gated behind the loading state now (the
 * dashboard's PR #13 pattern) — skeletons while loading, and real zeros
 * still render as zeros once an empty history has actually loaded.
 */
import { render, screen } from '@testing-library/react';
import TestsPage from '@/app/tests/page';
import { getQuizAttempts } from '@/lib/quizAttempts';
import type { QuizAttempt } from '@/lib/quizAttempts';

vi.mock('@/lib/quizAttempts', () => ({ getQuizAttempts: vi.fn() }));
vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const mockGetAttempts = vi.mocked(getQuizAttempts);

function attempt(partial: Partial<QuizAttempt>): QuizAttempt {
  return {
    timestamp: 1_700_000_000_000,
    subject: 'Neurology',
    system: null,
    total: 10,
    correct: 5,
    timeSpentSeconds: 600,
    ...partial,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('/tests', () => {
  it('shows skeletons while loading — no zero stats, no empty state', () => {
    mockGetAttempts.mockReturnValue(new Promise(() => {}));
    const { container } = render(<TestsPage />);
    expect(screen.queryByText('No completed tests yet')).not.toBeInTheDocument();
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
    expect(container.querySelectorAll('[aria-hidden="true"]')).not.toHaveLength(0);
    // Deslop P2 (SS6.04): the three-stat card is cut — there are no stat
    // labels to keep stable; the summary line arrives with the data.
    expect(screen.queryByText('Completed')).not.toBeInTheDocument();
  });

  it('an actually-empty history renders the empty state — no zero-stat card', async () => {
    mockGetAttempts.mockResolvedValue([]);
    render(<TestsPage />);
    expect(await screen.findByText('No completed tests yet')).toBeInTheDocument();
    // Deslop P2 (SS6.04): no stats render for an empty history.
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
  });

  it('a loaded history renders its real stats and rows', async () => {
    mockGetAttempts.mockResolvedValue([
      attempt({ timestamp: 2 * 86_400_000, total: 10, correct: 8 }),
      attempt({ timestamp: 1 * 86_400_000, total: 10, correct: 4 }),
    ]);
    render(<TestsPage />);
    expect(await screen.findAllByText('Neurology test')).toHaveLength(2);
    // Deslop P2 (SS6.04): the stats live in one compact summary line.
    expect(screen.getByText('2 tests · 60% average · 20 questions')).toBeInTheDocument();
    expect(screen.queryByText('No completed tests yet')).not.toBeInTheDocument();
  });
});
