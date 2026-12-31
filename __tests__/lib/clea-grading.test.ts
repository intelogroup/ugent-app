import { vi, describe, it, expect, afterEach } from 'vitest';

// Fixture bank rows in lib/qbank.ts's ClassifiedQuestion shape. The canary
// row's stored key (correctAnswer) is a distinctive string that must never
// appear in any model-visible payload — grading uses the isCorrect flags in
// code, and the tools' outputs are built field-by-field without it.
const { FIXTURES } = vi.hoisted(() => {
  const FIXTURES: Record<string, any> = {
    'q-canary': {
      text: 'A canary vignette about a failing pump.',
      correctAnswer: 'ZZCANARY-KEY-STRING',
      options: [
        { text: 'Alpha choice', isCorrect: false },
        { text: 'ZZCANARY correct choice', isCorrect: true },
        { text: 'Gamma choice', isCorrect: false },
        { text: 'Delta choice', isCorrect: false },
      ],
      explanation: 'Fixture explanation for teaching after the grade.',
      textHash: 'q-canary',
      system: 'Cardiovascular',
      subject: 'Cardiology',
      difficulty: 'MEDIUM',
      source: 'medicospira',
      images: [{ url: 'https://example.invalid/img.png', caption: 'fixture image' }],
    },
    'q-aspirin': {
      text: 'Which drug is given first?',
      correctAnswer: 'B',
      options: [
        { text: 'Metoprolol', isCorrect: false },
        { text: 'Aspirin', isCorrect: true },
        { text: 'Furosemide', isCorrect: false },
      ],
      explanation: 'Aspirin explanation.',
      textHash: 'q-aspirin',
      system: 'Cardiovascular',
      subject: 'Cardiology',
      difficulty: 'EASY',
      source: 'medicospira',
      images: [],
    },
    'q-letterkey': {
      text: 'Key stored as a letter only, no flags.',
      correctAnswer: 'C',
      options: [
        { text: 'One', isCorrect: false },
        { text: 'Two', isCorrect: false },
        { text: 'Three', isCorrect: false },
        { text: 'Four', isCorrect: false },
      ],
      explanation: 'Letter-key explanation.',
      textHash: 'q-letterkey',
      system: 'Renal',
      subject: 'Nephrology',
      difficulty: 'HARD',
      source: 'medicospira',
      images: [],
    },
    'q-nokey': {
      text: 'Row with no usable key.',
      correctAnswer: '',
      options: [
        { text: 'One', isCorrect: false },
        { text: 'Two', isCorrect: false },
      ],
      explanation: '',
      textHash: 'q-nokey',
      system: 'Renal',
      subject: 'Nephrology',
      difficulty: 'EASY',
      source: 'medicospira',
      images: [],
    },
  };
  return { FIXTURES };
});

vi.mock('@/lib/qbank', () => ({
  queryQuestions: vi.fn(async () => ({ questions: [], matched: 0 })),
  getQuestionById: vi.fn(async (id: string) => FIXTURES[id] ?? null),
}));

// Tiny book corpus so search_book can execute without the (gitignored,
// Blob-hosted) data/*.jsonl files.
vi.mock('@/lib/data-source', () => ({
  readDataFile: vi.fn(async () =>
    JSON.stringify({ page: 7, text: 'Hyperplasia is an increase in the number of cells in an organ or tissue, causing enlargement of the organ.' })
  ),
}));

import {
  gradeAnswer,
  getQuestion,
  checkAnswer,
  buildCleaToolRegistry,
} from '@/lib/clea-tools';
import { buildSystemPrompt } from '@/app/api/clea-chat/route';
import type { ActivitySnapshot } from '@/lib/watch-context';

async function callTool<T>(t: any, args: any): Promise<T> {
  if (!t.execute) throw new Error('tool has no execute fn');
  return t.execute(args, {});
}

describe('gradeAnswer — verdict equals the bank key comparison', () => {
  const canary = FIXTURES['q-canary'];

  it('right answer by letter', () => {
    expect(gradeAnswer(canary, 'B')).toBe(true);
  });

  it('wrong answer by letter', () => {
    expect(gradeAnswer(canary, 'A')).toBe(false);
    expect(gradeAnswer(canary, 'D')).toBe(false);
  });

  it('right answer by full option text', () => {
    expect(gradeAnswer(canary, 'ZZCANARY correct choice')).toBe(true);
  });

  it('wrong answer by full option text', () => {
    expect(gradeAnswer(canary, 'Alpha choice')).toBe(false);
  });

  it('tricky: letter contradicts the text — the text the student said wins', () => {
    // "A." prefix with the correct option's text: a confident but garbled
    // letter must not override the words actually given.
    expect(gradeAnswer(canary, 'A. ZZCANARY correct choice')).toBe(true);
    expect(gradeAnswer(canary, 'B. Alpha choice')).toBe(false);
  });

  it('tricky: an option text starting with "A" is not misread as letter A', () => {
    const aspirin = FIXTURES['q-aspirin']; // correct = B "Aspirin"
    expect(gradeAnswer(aspirin, 'Aspirin')).toBe(true);
    expect(gradeAnswer(aspirin, 'A')).toBe(false);
    expect(gradeAnswer(aspirin, 'Metoprolol')).toBe(false);
  });

  it('falls back to a letter-only key when no option is flagged', () => {
    const letterKey = FIXTURES['q-letterkey'];
    expect(gradeAnswer(letterKey, 'C')).toBe(true);
    expect(gradeAnswer(letterKey, 'A')).toBe(false);
    expect(gradeAnswer(letterKey, 'Three')).toBe(true);
  });

  it('returns null (ungradable) when the row has no usable key', () => {
    expect(gradeAnswer(FIXTURES['q-nokey'], 'A')).toBeNull();
  });
});

describe('check_answer tool', () => {
  it('grades right and wrong against the key', async () => {
    const right = await callTool<any>(checkAnswer, { questionId: 'q-canary', answer: 'B' });
    expect(right).toMatchObject({ found: true, graded: true, correct: true });
    const wrong = await callTool<any>(checkAnswer, { questionId: 'q-canary', answer: 'D' });
    expect(wrong).toMatchObject({ found: true, graded: true, correct: false });
  });

  it('reports an unknown question instead of inventing a verdict', async () => {
    const res = await callTool<any>(checkAnswer, { questionId: 'q-missing', answer: 'A' });
    expect(res).toEqual({ found: false });
  });

  it('reports ungradable instead of guessing when the row has no key', async () => {
    const res = await callTool<any>(checkAnswer, { questionId: 'q-nokey', answer: 'A' });
    expect(res).toMatchObject({ found: true, graded: false });
  });
});

describe('key never enters a model-visible payload', () => {
  it('get_question returns stem/options/images with no key material', async () => {
    const res = await callTool<any>(getQuestion, { id: 'q-canary' });
    expect(res.found).toBe(true);
    expect(res.text).toContain('canary vignette');
    expect(res.images).toHaveLength(1);
    expect(res.options).toEqual([
      { letter: 'A', text: 'Alpha choice' },
      { letter: 'B', text: 'ZZCANARY correct choice' },
      { letter: 'C', text: 'Gamma choice' },
      { letter: 'D', text: 'Delta choice' },
    ]);
    const payload = JSON.stringify(res);
    expect(payload).not.toContain('ZZCANARY-KEY-STRING');
    expect(payload).not.toContain('isCorrect');
    expect(payload).not.toContain('correctAnswer');
  });

  it('check_answer returns only verdict + explanation — no key, no correct-option text', async () => {
    const res = await callTool<any>(checkAnswer, { questionId: 'q-canary', answer: 'A' });
    expect(res.correct).toBe(false);
    expect(res.explanation).toBe('Fixture explanation for teaching after the grade.');
    const payload = JSON.stringify(res);
    expect(payload).not.toContain('ZZCANARY-KEY-STRING');
    expect(payload).not.toContain('ZZCANARY correct choice');
    expect(payload).not.toContain('isCorrect');
    expect(payload).not.toContain('correctAnswer');
  });

  it('get_question reports an unknown id without leaking anything', async () => {
    const res = await callTool<any>(getQuestion, { id: 'q-missing' });
    expect(res).toEqual({ found: false });
  });
});

describe('consolidated registry — ruled names resolve', () => {
  const registry = buildCleaToolRegistry({
    attempts: [
      { timestamp: 1700000000000, subject: 'Cardiology', system: 'Cardiovascular', total: 10, correct: 7, timeSpentSeconds: 600 },
    ],
    completedBlockIds: [],
    predictedSystem: null,
  });

  it('exposes search_book, get_question, check_answer, get_progress as callable tools', () => {
    for (const name of ['search_book', 'get_question', 'check_answer', 'get_progress'] as const) {
      expect(registry[name], name).toBeDefined();
      expect(typeof (registry[name] as any).execute, name).toBe('function');
    }
  });

  it('keeps the legacy names functional as aliases', () => {
    for (const name of ['searchPathoma', 'searchFirstAid', 'queryMyAttempts', 'queryCurriculumProgress'] as const) {
      expect(registry[name], name).toBeDefined();
      expect(typeof (registry[name] as any).execute, name).toBe('function');
    }
  });

  it('get_progress serves the attempts section from the same runner as queryMyAttempts', async () => {
    const viaRuled = await callTool<any>(registry.get_progress, { section: 'attempts' });
    expect(viaRuled.attempts.sessions).toBe(1);
    expect(viaRuled.attempts.overallAccuracy).toBe(70);
    const viaLegacy = await callTool<any>(registry.queryMyAttempts, {});
    expect(viaRuled.attempts).toEqual(viaLegacy);
  });

  it('search_book executes against the book corpus', async () => {
    const savedKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY; // force the word-overlap leg (no embedding call)
    try {
      const res = await callTool<any>(registry.search_book, { book: 'pathoma', query: 'hyperplasia', limit: 3 });
      expect(res.hits.length).toBeGreaterThan(0);
      expect(res.hits[0]).toMatchObject({ book: 'pathoma', page: 7 });
    } finally {
      if (savedKey !== undefined) process.env.OPENAI_API_KEY = savedKey;
    }
  });
});

describe('system prompt — grading trust + machinery narration', () => {
  const activity: ActivitySnapshot = {
    page: 'quiz',
    questionId: 'q-canary',
    questionNumber: 3,
    totalQuestions: 20,
    subject: 'Cardiology',
    system: 'Cardiovascular',
    difficulty: 'MEDIUM',
    isAnswered: true,
    hasSelectedAnswer: true,
    currentQuestionCorrect: false, // client-computed — must NOT be stated as fact
    correctSoFar: 1,
    totalAnsweredSoFar: 2,
    questionText: 'A canary vignette about a failing pump.',
    optionTexts: ['Alpha choice', 'ZZCANARY correct choice', 'Gamma choice', 'Delta choice'],
    selectedOptionText: 'Alpha choice',
  };

  it('does not state the client-computed correctness boolean as fact', () => {
    const prompt = buildSystemPrompt(activity, '', [], 'grounding');
    expect(prompt).not.toContain('They got this question wrong');
    expect(prompt).not.toContain('They got this question correct');
    expect(prompt).toContain('NOT graded here');
    expect(prompt).toContain('Question id: q-canary');
  });

  it('routes grading through check_answer and bans machinery narration', () => {
    const prompt = buildSystemPrompt(null, '', [], 'grounding');
    expect(prompt).toContain('check_answer');
    expect(prompt).toContain('Never narrate the tools or the machinery');
    expect(prompt).toContain("never say 'the tool marks'");
    expect(prompt).toContain('search_book');
    expect(prompt).toContain('get_progress');
    expect(prompt).not.toContain('queryMyAttempts');
  });
});
