// __tests__/quiz-figure.test.tsx
// Quiz PR (study §12): a question's figures render through the Figure
// primitive, so a dead image URL degrades to the designed failure tile —
// never the browser's broken-image glyph (the plasma-curves breakage).
// Harness mirrors quiz-watch.test.tsx (mocked layout/navigation/fetch).

import { render, screen, fireEvent } from '@testing-library/react';
import { WatchProvider } from '@/lib/watch-context';
import { QuizContent } from '@/app/quiz/page';

jest.mock('@/components/DashboardLayout', () => ({
  __esModule: true,
  default: ({ children }: any) => children,
}));

const mockPush = jest.fn();
const mockSearchParams = new URLSearchParams('limit=1');

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => mockSearchParams,
}));

const figureQuestion = [
  {
    id: 'q-fig',
    text: 'A patient is given two drugs. The results are shown below.',
    options: [
      { text: 'Drug A has the higher potency', isCorrect: true },
      { text: 'Drug B has the higher potency', isCorrect: false },
    ],
    explanation: 'Potency is read off the EC50.',
    subject: 'Pharmacology',
    system: 'Pharmacology',
    difficulty: 'medium',
    images: [{ url: 'https://example.com/plasma-curves.png', caption: 'Plasma concentration curves' }],
  },
];

describe('Quiz figure rendering', () => {
  beforeEach(() => {
    mockPush.mockClear();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ questions: figureQuestion }),
    }) as jest.Mock;
  });

  it('renders the figure through the Figure primitive with label and caption', async () => {
    render(
      <WatchProvider>
        <QuizContent />
      </WatchProvider>,
    );
    await screen.findByText(/The results are shown below/);
    expect(screen.getByAltText('Plasma concentration curves')).toBeInTheDocument();
    expect(screen.getByText(/Figure 1/)).toBeInTheDocument();
  });

  it('degrades a dead figure URL to the designed failure tile', async () => {
    render(
      <WatchProvider>
        <QuizContent />
      </WatchProvider>,
    );
    await screen.findByText(/The results are shown below/);
    fireEvent.error(screen.getByAltText('Plasma concentration curves'));
    expect(screen.getByText('Figure unavailable')).toBeInTheDocument();
    // The broken <img> is gone — no browser broken-image glyph.
    expect(screen.queryByAltText('Plasma concentration curves')).not.toBeInTheDocument();
  });

  it('answer rows carry the AnswerRow state grammar inside the quiz', async () => {
    render(
      <WatchProvider>
        <QuizContent />
      </WatchProvider>,
    );
    await screen.findByText(/The results are shown below/);
    const correct = screen.getByRole('button', { name: /Drug A has the higher potency/ });
    expect(correct).toHaveAttribute('data-state', 'default');
    fireEvent.click(correct);
    expect(correct).toHaveAttribute('data-state', 'selected');
    fireEvent.click(screen.getByRole('button', { name: 'Submit Answer' }));
    expect(correct).toHaveAttribute('data-state', 'correct');
    expect(
      screen.getByRole('button', { name: /Drug B has the higher potency/ }),
    ).toHaveAttribute('data-state', 'muted');
  });
});
