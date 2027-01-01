/**
 * The /curriculum page (UI revamp P3, study §7/§19): the plan's three
 * honest states. The production account's plan ended 2026-10-10 and
 * rendered a plain "0% complete" — these pins require the ended state
 * to say so, and a live plan to say what it is instead.
 */
import { render, screen } from '@testing-library/react';
import CurriculumPage from '@/app/curriculum/page';
import type { Curriculum } from '@/lib/curriculum/types';

vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

function planFixture(examDate: string, startDate: string): Curriculum {
  return {
    examDate,
    startDate,
    totalDays: 133,
    totalHours: 399,
    hoursPerDay: 3,
    overview: {
      topDiseases: [{ name: 'Heart Failure', count: 55 }],
      topSystems: [{ name: 'Cardiovascular', count: 420 }],
      topSubjects: [{ name: 'Physiology', count: 900 }],
      dependencyDepth: 4,
      totalTopics: 320,
      totalQuestions: 4051,
    },
    weeks: [
      {
        weekNumber: 1,
        startDate,
        endDate: startDate,
        phase: 'FOUNDATIONS',
        phaseLabel: 'Phase 1: Foundations',
        totalMinutes: 50,
        completedDays: 0,
        totalDays: 1,
        days: [
          {
            date: startDate,
            dayOfWeek: 'Monday',
            totalMinutes: 50,
            completed: false,
            system: 'Cardiovascular',
            subject: 'Physiology',
            blocks: [
              {
                id: 'w1d1b1',
                type: 'READING',
                title: 'Cardiac output',
                description: 'Physiology · Cardiovascular',
                durationMinutes: 50,
                resources: {},
                completed: false,
              },
            ],
          },
        ],
      },
    ],
  };
}

function mockFetches(plan: Curriculum) {
  global.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('curriculum-progress')) {
      return { ok: true, json: async () => ({ blockIds: [] }) } as never;
    }
    return { ok: true, json: async () => ({ curriculum: plan }) } as never;
  }) as never;
}

describe('/curriculum plan states', () => {
  it('a plan whose exam date passed says so, with final progress and a way forward', async () => {
    mockFetches(planFixture('2026-10-10', '2026-06-22'));
    render(<CurriculumPage />);
    expect(await screen.findByText("This plan's exam date has passed")).toBeInTheDocument();
    expect(screen.getByText('Plan ended')).toBeInTheDocument();
    expect(screen.getByText('Final progress')).toBeInTheDocument();
    expect(screen.getByText(/0 of 1 blocks completed/)).toBeInTheDocument();
    const cta = screen.getByRole('link', { name: 'Keep practicing' });
    expect(cta.getAttribute('href')).toBe('/create-test');
  });

  it('a live plan with nothing done yet is "ready", never "ended"', async () => {
    mockFetches(planFixture('2027-05-01', '2027-01-04'));
    render(<CurriculumPage />);
    expect(await screen.findByText('Your plan is ready')).toBeInTheDocument();
    expect(screen.queryByText("This plan's exam date has passed")).not.toBeInTheDocument();
    expect(screen.getByText('Overall progress')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Begin week 1' })).toBeInTheDocument();
  });
});
