/**
 * Clea message-part extraction (UI revamp Clea PR). The contract under
 * test: the conversation renders what the harness actually produced —
 * show_image figures only from completed tool parts, verdicts only from
 * graded check_answer parts (with the student's own submitted letter,
 * which lives on the tool INPUT), and the grounding flag derived from
 * whether a book/bank search actually returned hits. Pure functions
 * over shipped parts.
 */
import { groundingOf, shownImagesOf, verdictsOf } from '@/lib/clea-message';

const msg = (parts: unknown[], role = 'assistant') => ({ role, parts }) as never;

describe('shownImagesOf', () => {
  it('returns the bank images from a completed show_image part', () => {
    const images = shownImagesOf(
      msg([
        { type: 'text', text: 'Here is the tracing.' },
        {
          type: 'tool-show_image',
          state: 'output-available',
          output: {
            found: true,
            images: [
              { url: '/ecg.png', caption: 'Lead II', alt: 'ECG tracing' },
              { url: '/cxr.png', alt: 'Chest film' },
            ],
          },
        },
      ]),
    );
    expect(images).toEqual([
      { url: '/ecg.png', caption: 'Lead II', alt: 'ECG tracing' },
      { url: '/cxr.png', alt: 'Chest film' },
    ]);
  });

  it('ignores a show_image part that has not completed', () => {
    expect(
      shownImagesOf(msg([{ type: 'tool-show_image', state: 'input-available', input: {} }])),
    ).toEqual([]);
  });

  it('returns nothing when the completed part carries no images', () => {
    expect(
      shownImagesOf(
        msg([{ type: 'tool-show_image', state: 'output-available', output: { found: false } }]),
      ),
    ).toEqual([]);
  });

  it('flattens images across multiple show_image parts in order', () => {
    const images = shownImagesOf(
      msg([
        { type: 'tool-show_image', state: 'output-available', output: { images: [{ url: '/1.png', alt: 'a' }] } },
        { type: 'tool-show_image', state: 'output-available', output: { images: [{ url: '/2.png', alt: 'b' }] } },
      ]),
    );
    expect(images.map((i) => i.url)).toEqual(['/1.png', '/2.png']);
  });
});

describe('verdictsOf', () => {
  it('surfaces a graded verdict with the submitted answer from the tool input', () => {
    const verdicts = verdictsOf(
      msg([
        {
          type: 'tool-check_answer',
          state: 'output-available',
          input: { questionId: 107186, answer: 'B' },
          output: { found: true, graded: true, correct: true, explanation: '…' },
        },
      ]),
    );
    expect(verdicts).toEqual([{ correct: true, submitted: 'B' }]);
  });

  it('skips ungraded or not-found parts and unfinished parts', () => {
    expect(
      verdictsOf(
        msg([
          {
            type: 'tool-check_answer',
            state: 'output-available',
            input: { questionId: 1, answer: 'A' },
            output: { found: false, graded: false },
          },
          {
            type: 'tool-check_answer',
            state: 'output-available',
            input: { questionId: 2, answer: 'C' },
            output: { found: true, graded: false },
          },
          { type: 'tool-check_answer', state: 'input-available', input: { questionId: 3, answer: 'D' } },
        ]),
      ),
    ).toEqual([]);
  });

  it('tolerates a missing input (submitted undefined) and ignores user messages', () => {
    const parts = [
      {
        type: 'tool-check_answer',
        state: 'output-available',
        output: { found: true, graded: true, correct: false, explanation: '…' },
      },
    ];
    expect(verdictsOf(msg(parts))).toEqual([{ correct: false, submitted: undefined }]);
    expect(verdictsOf(msg(parts, 'user'))).toEqual([]);
  });
});

describe('groundingOf', () => {
  it('is true when a book/bank search returned hits', () => {
    expect(
      groundingOf(msg([{ type: 'tool-queryQbank', state: 'output-available', output: { hits: [{ id: 1 }] } }])),
    ).toBe(true);
    expect(
      groundingOf(msg([{ type: 'tool-searchPathoma', state: 'output-available', output: { matched: 3 } }])),
    ).toBe(true);
  });

  it('is false when searches ran and every one came back empty', () => {
    expect(
      groundingOf(msg([{ type: 'tool-searchFirstAid', state: 'output-available', output: { hits: [] } }])),
    ).toBe(false);
  });

  it('is null when no grounding tool ran, and for user messages', () => {
    expect(groundingOf(msg([{ type: 'text', text: 'hello' }]))).toBeNull();
    expect(
      groundingOf(msg([{ type: 'tool-queryQbank', output: { hits: [{}] } }], 'user')),
    ).toBeNull();
  });
});
