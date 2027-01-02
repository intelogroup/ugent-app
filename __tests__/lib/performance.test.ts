/**
 * lib/performance — the shared Dashboard/Analytics presentation builders
 * (UI revamp, study §5–6, Ruling 6). Pins: chronological reading order
 * with real dates (never T-numbers), the accuracy-trend hero with an
 * honest delta, canonical taxonomy labels in focus/coverage grouping,
 * weakest-first focus, strongest-first coverage with the weakest-three
 * warning flag.
 */
import {
  buildAccuracyHero,
  buildCoverageRows,
  buildFocusRows,
  buildTrendPoints,
} from '@/lib/performance';
import type { QuizAttempt } from '@/lib/quizAttempts';

let seq = 0;
function mk(partial: Partial<QuizAttempt>): QuizAttempt {
  seq += 1;
  return {
    timestamp: seq * 86_400_000,
    subject: null,
    system: null,
    total: 10,
    correct: 5,
    timeSpentSeconds: 600,
    ...partial,
  };
}

// 2026-12-03T12:00:00Z — a Thursday; labels are local-date formatted.
const DEC3 = Date.UTC(2026, 11, 3, 12);
const DEC10 = Date.UTC(2026, 11, 10, 12);
const DEC17 = Date.UTC(2026, 11, 17, 12);

describe('buildTrendPoints', () => {
  it('reads oldest → newest even though attempts arrive newest-first, with real dates', () => {
    const attempts = [
      mk({ timestamp: DEC17, correct: 5 }),
      mk({ timestamp: DEC10, correct: 7 }),
      mk({ timestamp: DEC3, correct: 9 }),
    ];
    const trend = buildTrendPoints(attempts);
    expect(trend.map((p) => p.score)).toEqual([90, 70, 50]);
    expect(trend.map((p) => p.dateLabel)).toEqual(['Dec 3', 'Dec 10', 'Dec 17']);
  });

  it('never falls back to T-numbers', () => {
    const trend = buildTrendPoints([mk({ timestamp: DEC3 })]);
    expect(trend[0].dateLabel).not.toMatch(/^T\d+$/);
  });
});

describe('buildAccuracyHero (Ruling 6)', () => {
  it('value is the overall question-weighted accuracy', () => {
    const hero = buildAccuracyHero([
      mk({ total: 10, correct: 10 }),
      mk({ total: 30, correct: 15 }),
    ]);
    expect(hero.value).toBe(63); // 25/40, not the 75% mean of per-test scores
  });

  it('sparkline carries the most recent tests, oldest → newest', () => {
    const attempts = Array.from({ length: 9 }, (_, i) =>
      mk({ timestamp: (i + 1) * 86_400_000, correct: i }),
    );
    const hero = buildAccuracyHero(attempts);
    expect(hero.sparkline).toEqual([20, 30, 40, 50, 60, 70, 80]);
  });

  it('delta compares the recent window against all earlier history', () => {
    const attempts = [
      mk({ timestamp: 1 * 86_400_000, total: 10, correct: 0 }),
      mk({ timestamp: 2 * 86_400_000, total: 10, correct: 0 }),
      ...Array.from({ length: 7 }, (_, i) =>
        mk({ timestamp: (3 + i) * 86_400_000, total: 10, correct: 10 }),
      ),
    ];
    expect(buildAccuracyHero(attempts).deltaPoints).toBe(100);
  });

  it('delta is null when there is no earlier history to compare against', () => {
    const hero = buildAccuracyHero([mk({ correct: 8 }), mk({ correct: 6 })]);
    expect(hero.deltaPoints).toBeNull();
    expect(hero.value).toBe(70);
  });

  it('empty history is a zero hero, not a crash', () => {
    expect(buildAccuracyHero([])).toEqual({ value: 0, sparkline: [], deltaPoints: null });
  });
});

describe('focus + coverage grouping', () => {
  it('merges stored system variants under the canonical label', () => {
    const rows = buildFocusRows([
      mk({ system: 'Respiratory System', total: 10, correct: 4 }),
      mk({ system: 'respiratory', total: 10, correct: 6 }),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('Respiratory');
    expect(rows[0].total).toBe(20);
    expect(rows[0].accuracy).toBe(50);
    expect(rows[0].tests).toBe(2);
  });

  it('merges subject aliases under the canonical subject', () => {
    const rows = buildCoverageRows([
      mk({ subject: 'Biostatistics', total: 10, correct: 5 }),
      mk({ subject: 'Epidemiology', total: 10, correct: 5 }),
    ]);
    expect(rows.map((r) => r.name)).toEqual(['Biostatistics & Epidemiology']);
  });

  it('groups attempts with neither subject nor system as Mixed', () => {
    const rows = buildCoverageRows([mk({ total: 4, correct: 1 })]);
    expect(rows[0].name).toBe('Mixed');
  });

  it('focus is weakest-first and drops groups under the evidence floor', () => {
    const rows = buildFocusRows([
      mk({ system: 'Cardiovascular', total: 10, correct: 9 }),
      mk({ system: 'Renal', total: 10, correct: 3 }),
      mk({ system: 'Endocrine', total: 2, correct: 0 }), // below the ≥3 floor
      mk({ system: 'Neurology', total: 10, correct: 5 }),
    ]);
    expect(rows.map((r) => r.name)).toEqual(['Renal', 'Neurology', 'Cardiovascular']);
  });

  it('a stored multi-focus string becomes a shaped label, never the raw comma string', () => {
    // The exact offender from the Jan 1 re-verification: one stored
    // system field carrying five comma-joined values.
    const rows = buildCoverageRows([
      mk({
        system: 'Hematology & Oncology,Hematology/Oncology,Renal,Respiratory,Nervous System',
        total: 10,
        correct: 5,
      }),
    ]);
    expect(rows).toHaveLength(1);
    // Parts canonicalize through the taxonomy ("Nervous System" →
    // "Neurology"). The "Hematology & Oncology" / "Hematology/Oncology"
    // pair survives as two entries: the SUBJECT aliases map that pair,
    // the pinned SYSTEM vocabulary does not (flagged in the PR report;
    // adding the entry is a vocabulary change, out of this PR's scope).
    expect(rows[0].name).toBe('Hematology & Oncology, Hematology/Oncology, Neurology, Renal, Respiratory');
    expect(rows[0].label).toBe('Hematology & Oncology +4 more');
    // Nothing is silently dropped: the full set stays reachable.
    expect(rows[0].fullLabel).toBe('Hematology & Oncology, Hematology/Oncology, Neurology, Renal, Respiratory');
  });

  it('the same focus set groups together regardless of stored order or spelling', () => {
    const rows = buildCoverageRows([
      mk({ system: 'Renal,Respiratory', total: 10, correct: 5 }),
      mk({ system: 'Respiratory,Renal', total: 10, correct: 5 }),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].tests).toBe(2);
    expect(rows[0].label).toBe('Renal +1 more');
  });

  it('a multi-part string that canonicalizes to one value joins that value\u2019s group', () => {
    const rows = buildCoverageRows([
      mk({ system: 'Nervous System,Neurology', total: 10, correct: 5 }),
      mk({ system: 'Neurology', total: 10, correct: 5 }),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].tests).toBe(2);
    expect(rows[0].label).toBe('Neurology');
    expect(rows[0].fullLabel).toBeNull();
  });

  it('single-focus rows carry label === name and no full label', () => {
    const rows = buildFocusRows([mk({ system: 'Renal', total: 10, correct: 3 })]);
    expect(rows[0].label).toBe('Renal');
    expect(rows[0].fullLabel).toBeNull();
  });

  it('coverage is strongest-first; the three weakest are flagged only when there are more than three groups', () => {
    const five = buildCoverageRows([
      mk({ system: 'Cardiovascular', total: 10, correct: 9 }),
      mk({ system: 'Neurology', total: 10, correct: 8 }),
      mk({ system: 'Respiratory', total: 10, correct: 7 }),
      mk({ system: 'Renal', total: 10, correct: 6 }),
      mk({ system: 'Endocrine', total: 10, correct: 5 }),
    ]);
    expect(five.map((r) => r.accuracy)).toEqual([90, 80, 70, 60, 50]);
    expect(five.filter((r) => r.weakest).map((r) => r.accuracy)).toEqual([70, 60, 50]);

    const three = buildCoverageRows([
      mk({ system: 'Cardiovascular', total: 10, correct: 9 }),
      mk({ system: 'Renal', total: 10, correct: 6 }),
      mk({ system: 'Endocrine', total: 10, correct: 5 }),
    ]);
    expect(three.every((r) => !r.weakest)).toBe(true);
  });
});

describe('buildTrendPoints same-day aggregation (Deslop P4)', () => {
  it('collapses two tests on one day into a single weighted point', () => {
    const morning = Date.UTC(2026, 11, 3, 9);
    const evening = Date.UTC(2026, 11, 3, 18);
    const trend = buildTrendPoints([
      mk({ timestamp: evening, total: 10, correct: 10 }),
      mk({ timestamp: morning, total: 30, correct: 15 }),
    ]);
    expect(trend).toHaveLength(1);
    expect(trend[0].score).toBe(63); // (15 + 10) / 40 weighted, not the 75 mean
    expect(trend[0].timestamp).toBe(evening);
  });
});
