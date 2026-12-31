/**
 * splitStemAsk (UI revamp, Quiz PR — study §10): the stem's final
 * sentence is its ask and gets the weight; anything ambiguous renders
 * whole rather than bolding a fragment.
 */
import { splitStemAsk } from '@/lib/quiz-presentation';

describe('splitStemAsk', () => {
  it('splits a multi-sentence stem at its final sentence', () => {
    const { body, ask } = splitStemAsk(
      'A 48-year-old man presents with crushing chest pain. The pain radiates to his left arm. Which of the following is the most likely diagnosis?',
    );
    expect(body).toBe(
      'A 48-year-old man presents with crushing chest pain. The pain radiates to his left arm.',
    );
    expect(ask).toBe('Which of the following is the most likely diagnosis?');
  });

  it('returns no ask for a single-sentence stem', () => {
    const { body, ask } = splitStemAsk('Which of the following is correct?');
    expect(ask).toBeNull();
    expect(body).toBe('Which of the following is correct?');
  });

  it('does not split on an abbreviation boundary', () => {
    const { body, ask } = splitStemAsk(
      'The patient saw Dr. Lee yesterday for a routine visit. Which of the following is the next step?',
    );
    expect(body).toBe('The patient saw Dr. Lee yesterday for a routine visit.');
    expect(ask).toBe('Which of the following is the next step?');
  });

  it('refuses a tail that dominates the stem', () => {
    const { ask } = splitStemAsk(
      'Short stem. This final sentence is deliberately much longer than everything before it, so it cannot plausibly be the ask.',
    );
    expect(ask).toBeNull();
  });
});
