/**
 * The /analytics page (UI revamp, study §6): the summary stats ride the
 * StatBlock primitive, coverage is the shared ranked-bar list, sorted
 * strongest → weakest, and the trend delta is computed in chronological
 * order — the previous builder plotted the newest-first array as-is, so
 * the line ran backwards in time and the delta's sign was inverted.
 * Multi-focus coverage rows are SHAPED by the performance builder
 * (leftover fix): the stored comma-joined string renders as the primary
 * focus + "+N more", with the full canonical set in the title — the raw
 * string itself is never the visible label.
 */
import { render, screen } from '@testing-library/react';
import AnalyticsPage from '@/app/analytics/page';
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

const LONG_LABEL = 'Cardiology,General,Endocrinology,Hematology';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('/analytics', () => {
  it('renders skeletons while the history loads', () => {
    mockGetAttempts.mockReturnValue(new Promise(() => {}));
    render(<AnalyticsPage />);
    expect(screen.getAllByLabelText('Loading statistics').length).toBeGreaterThan(0);
    expect(screen.queryByText('Coverage')).not.toBeInTheDocument();
  });

  it('summary stats come from the same history the dashboard shows', async () => {
    // 900s per test keeps the study-time value (30) distinct from the
    // question count (20) so each numeral is queryable on its own.
    mockGetAttempts.mockResolvedValue([
      attempt({ timestamp: 2 * 86_400_000, subject: LONG_LABEL, correct: 2, timeSpentSeconds: 900 }),
      attempt({ timestamp: 1 * 86_400_000, subject: 'Neurology', correct: 9, timeSpentSeconds: 900 }),
    ]);
    render(<AnalyticsPage />);
    expect(await screen.findByText('55%')).toBeInTheDocument();
    // Deslop P4 (SS6.05): the pure-inventory Questions stat is cut; the
    // accuracy delta carries its n instead.
    expect(screen.getByText(/11 correct of 20 · n=20/)).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
  });

  it('coverage shapes a stored multi-focus string: primary + N more, full set in the title', async () => {
    mockGetAttempts.mockResolvedValue([
      attempt({ timestamp: 2 * 86_400_000, subject: LONG_LABEL, correct: 2 }),
      attempt({ timestamp: 1 * 86_400_000, subject: 'Neurology', correct: 9 }),
    ]);
    const { container } = render(<AnalyticsPage />);
    // The raw stored string never renders as the visible label…
    expect(screen.queryByText(LONG_LABEL)).not.toBeInTheDocument();
    // …the shaped label does, and the full canonical set stays reachable.
    const shaped = await screen.findByText('Cardiology +3 more');
    expect(shaped).toHaveAttribute('title', 'Cardiology, Endocrinology, General, Hematology');
    expect(container.querySelectorAll('.truncate')).toHaveLength(0);
    // Strongest first: Neurology (90%) renders before the 20% group.
    const neurology = screen.getByText('Neurology');
    expect(
      neurology.compareDocumentPosition(shaped) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('trend delta reads in chronological order (the reversal fix)', async () => {
    // Newest test scored 20%, the oldest 90%: over time the student
    // DECLINED, so the chip must read -70 pts. The old newest-first
    // builder showed +70.
    mockGetAttempts.mockResolvedValue([
      attempt({ timestamp: 2 * 86_400_000, correct: 2 }),
      attempt({ timestamp: 1 * 86_400_000, correct: 9 }),
    ]);
    render(<AnalyticsPage />);
    // Deslop P4 (SS6.05): the delta pill became a caption sentence; the
    // chronological direction (the reversal fix) still reads Down.
    expect(await screen.findByText(/Down 70 pts across the period · n=20/)).toBeInTheDocument();
    expect(screen.queryByText('+70 pts')).not.toBeInTheDocument();
    expect(screen.queryByText('-70 pts')).not.toBeInTheDocument();
  });
});
