import { vi, describe, it, expect } from 'vitest';

// Fixture bank rows in lib/qbank.ts's ClassifiedQuestion shape. The canary
// row's stored key (correctAnswer) and explanation carry distinctive strings
// that must never appear in a show_image payload — the tool returns image
// references from the row's `images` column only.
const { FIXTURES } = vi.hoisted(() => {
  const FIXTURES: Record<string, any> = {
    'q-rash': {
      text: 'A child presents with a vesicular rash.',
      correctAnswer: 'ZZCANARY-KEY-STRING',
      options: [
        { text: 'Alpha choice', isCorrect: false },
        { text: 'ZZCANARY correct choice', isCorrect: true },
      ],
      explanation: 'ZZCANARY-EXPLANATION-TEXT that teaches after the grade.',
      textHash: 'q-rash',
      system: 'Integumentary',
      subject: 'Dermatology',
      difficulty: 'MEDIUM',
      source: 'medicospira',
      images: [
        { url: 'https://example.invalid/rash-photo.png', caption: 'Vesicular rash on the trunk', type: 'photograph' },
        { url: 'https://example.invalid/rash-micro.png', type: 'photomicrograph' },
      ],
    },
    'q-other': {
      text: 'A different question with its own image.',
      correctAnswer: 'A',
      options: [{ text: 'Only choice', isCorrect: true }],
      explanation: 'Other explanation.',
      textHash: 'q-other',
      system: 'Renal',
      subject: 'Nephrology',
      difficulty: 'EASY',
      source: 'medicospira',
      images: [{ url: 'https://example.invalid/other-image.png', caption: 'Other image' }],
    },
    'q-plain': {
      text: 'A question with no images at all.',
      correctAnswer: 'A',
      options: [{ text: 'Only choice', isCorrect: true }],
      explanation: 'Plain explanation.',
      textHash: 'q-plain',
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

import { showImage, buildCleaToolRegistry } from '@/lib/clea-tools';
import { buildSystemPrompt } from '@/app/api/clea-chat/route';

async function callTool<T>(t: any, args: any): Promise<T> {
  if (!t.execute) throw new Error('tool has no execute fn');
  return t.execute(args, {});
}

describe('show_image tool', () => {
  it('returns exactly the named question\'s images — no more, no less', async () => {
    const res = await callTool<any>(showImage, { questionId: 'q-rash' });
    expect(res.found).toBe(true);
    expect(res.questionId).toBe('q-rash');
    expect(res.images.map((i: any) => i.url)).toEqual([
      'https://example.invalid/rash-photo.png',
      'https://example.invalid/rash-micro.png',
    ]);
    // Never another question's image.
    expect(JSON.stringify(res)).not.toContain('other-image.png');
  });

  it('carries the bank caption, and derives alt text from the question context when there is none', async () => {
    const res = await callTool<any>(showImage, { questionId: 'q-rash' });
    expect(res.images[0]).toMatchObject({
      url: 'https://example.invalid/rash-photo.png',
      caption: 'Vesicular rash on the trunk',
      type: 'photograph',
      alt: 'Vesicular rash on the trunk',
    });
    expect(res.images[1].alt).toBe('Dermatology question photomicrograph image 2');
    expect(res.images[1].caption).toBeUndefined();
  });

  it('index selects exactly one image', async () => {
    const res = await callTool<any>(showImage, { questionId: 'q-rash', index: 1 });
    expect(res.images).toHaveLength(1);
    expect(res.images[0].url).toBe('https://example.invalid/rash-micro.png');
    expect(res.images[0].alt).toBe('Dermatology question photomicrograph image 2');
  });

  it('an out-of-range index returns no images and says why', async () => {
    const res = await callTool<any>(showImage, { questionId: 'q-rash', index: 5 });
    expect(res.found).toBe(true);
    expect(res.images).toEqual([]);
    expect(res.note).toContain('no image at index 5');
  });

  it('a question with no images returns an empty list, not an error', async () => {
    const res = await callTool<any>(showImage, { questionId: 'q-plain' });
    expect(res).toMatchObject({ found: true, questionId: 'q-plain', images: [] });
  });

  it('an unknown id returns found:false and nothing else', async () => {
    const res = await callTool<any>(showImage, { questionId: 'q-missing' });
    expect(res).toEqual({ found: false });
  });
});

describe('show_image — key material never rides along', () => {
  it('payload contains no key string, no explanation, and no key field names', async () => {
    const res = await callTool<any>(showImage, { questionId: 'q-rash' });
    const payload = JSON.stringify(res);
    expect(payload).not.toContain('ZZCANARY-KEY-STRING');
    expect(payload).not.toContain('ZZCANARY-EXPLANATION-TEXT');
    expect(payload).not.toContain('ZZCANARY correct choice');
    expect(payload).not.toContain('isCorrect');
    expect(payload).not.toContain('correctAnswer');
    expect(payload).not.toContain('explanation');
  });
});

describe('system prompt — image guidance', () => {
  it('lists show_image and states the show-vs-describe rule', () => {
    const prompt = buildSystemPrompt(null, '', [], 'grounding');
    expect(prompt).toContain('show_image');
    expect(prompt).toContain('IMAGE RULE');
    expect(prompt).toContain('Never describe an image in words as a substitute for showing it');
    expect(prompt).toContain('never show an image that adds nothing');
  });
});

describe('show_image in the consolidated registry', () => {
  it('resolves under the ruled name as a callable tool', () => {
    const registry = buildCleaToolRegistry({ attempts: [], completedBlockIds: [], predictedSystem: null });
    expect(registry.show_image).toBeDefined();
    expect(typeof (registry.show_image as any).execute).toBe('function');
  });
});
