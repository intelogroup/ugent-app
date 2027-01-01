/**
 * Curriculum plan state — UI revamp P3 (study §18).
 *
 * The curriculum page used to render one shape for every plan: a plan
 * whose exam date had already passed rendered as a plain "0%" next to a
 * live plan's dates — the product contradicting itself in the student's
 * face (the account's plan ended 2026-10-10 while the dashboard showed
 * 32 completed tests). Three honest states instead:
 *
 *  - 'past-date'   today is after the plan's exam date. The plan is a
 *                  record, not a schedule; completed work still counts.
 *  - 'not-started' the plan is current but no block is checked off yet.
 *                  The state spotlights the first action (goal-gradient:
 *                  never open on a bare zero).
 *  - 'in-progress' the plan is current and work has begun.
 *
 * Dates are the generator's date-only strings (YYYY-MM-DD); comparison
 * is lexicographic on that format, which is chronological for ISO
 * dates, so no Date parsing or timezone drift enters the state call.
 */

export type CurriculumPlanState = 'not-started' | 'in-progress' | 'past-date';

export interface CurriculumPlanStateInput {
  examDate: string;
  completedBlocks: number;
  /** Date-only YYYY-MM-DD; defaults to the local today. */
  today?: string;
}

export function localToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function curriculumPlanState(input: CurriculumPlanStateInput): CurriculumPlanState {
  const today = input.today ?? localToday();
  if (today > input.examDate) return 'past-date';
  return input.completedBlocks > 0 ? 'in-progress' : 'not-started';
}

/** Whole days from `from` to `to` (to − from), on date-only strings. */
export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}
