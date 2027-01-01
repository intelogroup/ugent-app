/**
 * Curriculum plan state (UI revamp P3, study §7/§19): the plan's three
 * honest states. The defect this pins: a plan whose exam date passed
 * (the production account's plan ended 2026-10-10) rendered a plain
 * "0% complete" with no indication the plan itself was over.
 */
import { curriculumPlanState, daysBetween } from '@/lib/curriculum/plan-state';

describe('curriculumPlanState', () => {
  it('a plan whose exam date has passed is past-date, whatever the progress', () => {
    expect(
      curriculumPlanState({ examDate: '2026-10-10', completedBlocks: 0, today: '2027-01-01' }),
    ).toBe('past-date');
    expect(
      curriculumPlanState({ examDate: '2026-10-10', completedBlocks: 40, today: '2027-01-01' }),
    ).toBe('past-date');
  });

  it('on the exam date itself the plan is still live', () => {
    expect(
      curriculumPlanState({ examDate: '2026-10-10', completedBlocks: 3, today: '2026-10-10' }),
    ).toBe('in-progress');
    expect(
      curriculumPlanState({ examDate: '2026-10-10', completedBlocks: 0, today: '2026-10-10' }),
    ).toBe('not-started');
  });

  it('a future plan with no blocks done is not-started; with blocks done, in-progress', () => {
    expect(
      curriculumPlanState({ examDate: '2027-05-01', completedBlocks: 0, today: '2027-01-01' }),
    ).toBe('not-started');
    expect(
      curriculumPlanState({ examDate: '2027-05-01', completedBlocks: 1, today: '2027-01-01' }),
    ).toBe('in-progress');
  });
});

describe('daysBetween', () => {
  it('counts whole days between ISO dates', () => {
    expect(daysBetween('2027-01-01', '2027-01-08')).toBe(7);
    expect(daysBetween('2026-10-10', '2027-01-01')).toBe(83);
    expect(daysBetween('2027-01-01', '2027-01-01')).toBe(0);
  });
});
