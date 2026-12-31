/**
 * The /dashboard page (UI revamp, study §5–6, Ruling 6): the accuracy
 * trend is the hero stat (numeral + sparkline + honest delta), the
 * supporting stats sit at the secondary tier, Current focus is the
 * shared ranked-bar list with canonical labels, the bare-link AI Clues
 * card is gone, and loading renders skeletons — never a flash of zeros.
 */
import { render, screen, within } from '@testing-library/react';
import DashboardPage from '@/app/dashboard/page';
import { getQuizAttempts } from '@/lib/quizAttempts';
import type { QuizAttempt } from '@/lib/quizAttempts';

vi.mock('@/lib/quizAttempts', () => ({ getQuizAttempts: vi.fn() }));
vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const mockGetAttempts = vi.mocked(getQuizAttempts);

function attempt(partial: Partial<QuizAttempt>): QuizAttempt {
  return {
    timestamp: 0,
    subject: null,
    system: null,
    total: 10,
    correct: 5,
    timeSpentSeconds: 600,
    ...partial,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  global.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('curriculum-progress')) {
      return { json: async () => ({ blockIds: [] }) } as any;
    }
    return { json: async () => ({ curriculum: { weeks: [] } }) } as any;
  }) as any;
});

describe('/dashboard', () => {
  it('renders skeletons while the history loads — no zero flash', () => {
    mockGetAttempts.mockReturnValue(new Promise(() => {}));
    render(<DashboardPage />);
    expect(screen.getAllByLabelText('Loading statistics').length).toBeGreaterThan(0);
    expect(screen.queryByText('Average accuracy')).not.toBeInTheDocument();
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
  });

  it('makes the accuracy trend the hero: numeral, sparkline, delta vs earlier tests', async () => {
    // Nine tests: the earliest two score 0%, the most recent seven 100%.
    // Recent window (7) vs earlier history (2) → delta +100; overall
    // weighted accuracy is 70/90 = 78%. Input is newest-first, as
    // getQuizAttempts returns it.
    const chronological = [
      attempt({ timestamp: 1 * 86_400_000, correct: 0 }),
      attempt({ timestamp: 2 * 86_400_000, correct: 0 }),
      ...Array.from({ length: 7 }, (_, i) =>
        attempt({ timestamp: (3 + i) * 86_400_000, correct: 10 }),
      ),
    ];
    mockGetAttempts.mockResolvedValue([...chronological].reverse());
    render(<DashboardPage />);

    const hero = await screen.findByTestId('accuracy-hero');
    expect(within(hero).getByText('78%')).toBeInTheDocument();
    expect(within(hero).getByText(/100 pts vs your earlier tests/)).toBeInTheDocument();
    expect(hero.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Tests completed')).toBeInTheDocument();
    expect(screen.getByText('Questions solved')).toBeInTheDocument();
  });

  it('shows Current focus as ranked bars under the canonical system label', async () => {
    mockGetAttempts.mockResolvedValue([
      attempt({ timestamp: 2 * 86_400_000, system: 'Respiratory System', total: 10, correct: 4 }),
      attempt({ timestamp: 1 * 86_400_000, system: 'respiratory', total: 10, correct: 6 }),
    ]);
    render(<DashboardPage />);
    expect(await screen.findByText('Respiratory')).toBeInTheDocument();
    expect(screen.getByText('20 questions · 2 tests')).toBeInTheDocument();
    expect(screen.getByText('Your weakest areas by accuracy')).toBeInTheDocument();
  });

  it('has no AI Clues card — the bare link is removed, not dressed up', async () => {
    mockGetAttempts.mockResolvedValue([]);
    render(<DashboardPage />);
    expect(await screen.findByText('Your focus areas will appear here')).toBeInTheDocument();
    expect(screen.queryByText('AI Clues')).not.toBeInTheDocument();
    expect(screen.queryByText('Discriminator drills')).not.toBeInTheDocument();
  });
});
