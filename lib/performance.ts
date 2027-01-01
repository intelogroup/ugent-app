import type { QuizAttempt } from './quizAttempts';
import { canonicalLabelList } from './taxonomy';

/**
 * Performance presentation builders — UI revamp Dashboard/Analytics PR
 * (study §5–6, Ruling 6). Pure functions over the attempt history, shared
 * by /dashboard and /analytics so the two pages can never present the same
 * history two different ways.
 *
 * Semantics are the pages' existing ones, unchanged: accuracy is always
 * question-weighted (total correct / total questions), a focus bucket is
 * the attempt's system when it carries one, else its subject, else
 * "Mixed" (the quiz posts whichever filter built the test, so an attempt
 * carries at most one of the two). What changes is presentation only:
 * chronological reading order, real dates instead of T-numbers, and
 * canonical taxonomy labels (lib/taxonomy.ts) instead of raw stored
 * spellings.
 */

export interface TrendPoint {
  timestamp: number;
  /** Real calendar date, e.g. "Dec 3" — never a T-number. */
  dateLabel: string;
  score: number;
}

export interface FocusRow {
  /** The group's full canonical focus list, ", "-joined. */
  name: string;
  /**
   * The row's display label. A single-focus group shows its one label;
   * a multi-focus group shows the primary label + "+N more" — the raw
   * comma-joined stored string is never rendered as-is.
   */
  label: string;
  /** The full focus list for a multi-focus group (title/expansion); null for single-focus. */
  fullLabel: string | null;
  total: number;
  tests: number;
  accuracy: number;
}

export interface CoverageRow extends FocusRow {
  /** One of the three weakest groups — rendered in the warning tint. */
  weakest: boolean;
}

export interface AccuracyHero {
  /** Overall question-weighted accuracy across all attempts, 0–100. */
  value: number;
  /** Per-test scores of the most recent tests, oldest → newest. */
  sparkline: number[];
  /**
   * Recent-window accuracy minus earlier-history accuracy, in points.
   * Null when there is no earlier history to compare against — the hero
   * never invents a delta.
   */
  deltaPoints: number | null;
}

const RECENT_WINDOW = 7;

export function attemptScore(attempt: QuizAttempt): number {
  return attempt.total > 0 ? Math.round((attempt.correct / attempt.total) * 100) : 0;
}

export function weightedAccuracy(attempts: QuizAttempt[]): number {
  const total = attempts.reduce((sum, a) => sum + a.total, 0);
  const correct = attempts.reduce((sum, a) => sum + a.correct, 0);
  return total > 0 ? Math.round((correct / total) * 100) : 0;
}

/** Oldest → newest. getQuizAttempts returns newest-first; charts read forward in time. */
export function chronologicalAttempts(attempts: QuizAttempt[]): QuizAttempt[] {
  return [...attempts].sort((a, b) => a.timestamp - b.timestamp);
}

function formatDateLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** The full attempt history as a trend series, in the order time happened. */
export function buildTrendPoints(attempts: QuizAttempt[]): TrendPoint[] {
  // Deslop P4 (SS6.05): aggregate repeated same-day tests before
  // plotting — per-test points on one date flattened the line into a
  // synthetic dotted run and duplicated the x labels. A day's point is
  // its question-weighted accuracy; its timestamp is the day's last test.
  const byDay = new Map<string, { timestamp: number; correct: number; total: number }>();
  for (const attempt of chronologicalAttempts(attempts)) {
    const label = formatDateLabel(attempt.timestamp);
    const day = byDay.get(label) ?? { timestamp: attempt.timestamp, correct: 0, total: 0 };
    day.timestamp = attempt.timestamp;
    day.correct += attempt.correct;
    day.total += attempt.total;
    byDay.set(label, day);
  }
  return [...byDay.entries()].map(([dateLabel, day]) => ({
    timestamp: day.timestamp,
    dateLabel,
    score: day.total > 0 ? Math.round((day.correct / day.total) * 100) : 0,
  }));
}

interface Group {
  correct: number;
  total: number;
  tests: number;
}

/**
 * The attempt's focus as a canonical label list. A test built from
 * several filters stores them comma-joined in one field ("Hematology &
 * Oncology,Hematology/Oncology,Renal,…") — that string is a LIST, not a
 * label. Split it, canonicalize each part through the taxonomy
 * vocabulary (variants the vocabulary maps dedupe to one entry), and
 * group by the whole set: two attempts belong to the same group only
 * when their focus sets are the same set. (A stored string whose parts
 * all canonicalize to a single value therefore joins that value's
 * group — the same focus, one bucket, instead of a second row with
 * identical stats.)
 */
function focusParts(attempt: QuizAttempt): string[] {
  if (attempt.system && attempt.system.trim()) {
    return canonicalLabelList(attempt.system.split(','), 'system');
  }
  if (attempt.subject && attempt.subject.trim()) {
    return canonicalLabelList(attempt.subject.split(','), 'subject');
  }
  return ['Mixed'];
}

interface GroupedFocus extends Group {
  parts: string[];
}

function groupAttempts(attempts: QuizAttempt[]): Map<string, GroupedFocus> {
  const byGroup = new Map<string, GroupedFocus>();
  for (const attempt of attempts) {
    const parts = focusParts(attempt);
    const key = parts.join('\u0001');
    const entry = byGroup.get(key) ?? { correct: 0, total: 0, tests: 0, parts };
    entry.correct += attempt.correct;
    entry.total += attempt.total;
    entry.tests += 1;
    byGroup.set(key, entry);
  }
  return byGroup;
}

function toRows(byGroup: Map<string, GroupedFocus>): FocusRow[] {
  return [...byGroup.values()].map(({ parts, correct, total, tests }) => ({
    name: parts.join(', '),
    label: parts.length > 1 ? `${parts[0]} +${parts.length - 1} more` : parts[0],
    fullLabel: parts.length > 1 ? parts.join(', ') : null,
    total,
    tests,
    accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
  }));
}

/**
 * The dashboard's Current focus: the weakest groups with enough evidence
 * to act on (≥ minTotal questions), weakest first.
 */
export function buildFocusRows(
  attempts: QuizAttempt[],
  { minTotal = 3, limit = 3 }: { minTotal?: number; limit?: number } = {},
): FocusRow[] {
  return toRows(groupAttempts(attempts))
    .filter((row) => row.total >= minTotal)
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/**
 * Analytics coverage: every group, strongest → weakest (study §6). The
 * three weakest are flagged for the warning tint — but only when there
 * are more than three groups; with three or fewer, flagging all of them
 * would read as "everything is a warning," which encodes nothing.
 */
export function buildCoverageRows(attempts: QuizAttempt[]): CoverageRow[] {
  const rows = toRows(groupAttempts(attempts)).sort(
    (a, b) => b.accuracy - a.accuracy || b.total - a.total || a.name.localeCompare(b.name),
  );
  const weakestNames = new Set(
    rows.length > 3 ? rows.slice(-3).map((row) => row.name) : [],
  );
  return rows.map((row) => ({ ...row, weakest: weakestNames.has(row.name) }));
}

/** Ruling 6: the dashboard hero is the accuracy trend. */
export function buildAccuracyHero(attempts: QuizAttempt[]): AccuracyHero {
  const chronological = chronologicalAttempts(attempts);
  const recent = chronological.slice(-RECENT_WINDOW);
  const prior = chronological.slice(0, chronological.length - recent.length);
  return {
    value: weightedAccuracy(attempts),
    sparkline: recent.map(attemptScore),
    deltaPoints: prior.length > 0 ? weightedAccuracy(recent) - weightedAccuracy(prior) : null,
  };
}
