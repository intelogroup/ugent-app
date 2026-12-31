/**
 * SentenceStreamer — cuts a streaming LLM reply into complete sentences
 * as tokens arrive, so TTS + FlashHead can start on sentence 1 while the
 * brain is still writing sentence 3.
 *
 * The streamed-transport fix for the Phase 1 finding: in utterance-clip
 * mode every stage individually beat real-time, but serializing a whole
 * reply (brain → TTS → face) cost ~35.5 s mean per turn. Cutting at
 * sentence boundaries overlaps the stages.
 *
 * Deliberately conservative: a boundary fires only on [.!?] followed by
 * whitespace/end AND a minimum length, with guards for the abbreviations
 * and decimals that dominate medical text ("Dr.", "e.g.", "0.5 mg",
 * "U.S."). A false early cut only costs an extra TTS call; a missed cut
 * costs latency, so the bias is toward not cutting mid-thought.
 */

const ABBREVIATIONS = new Set([
  'dr', 'mr', 'mrs', 'ms', 'st', 'vs', 'e.g', 'i.e', 'etc', 'fig', 'no',
  'u.s', 'u.k', 'approx', 'dept', 'est', 'inc', 'jr', 'sr', 'ph.d', 'm.d',
]);

const MIN_SENTENCE_CHARS = 12;

export class SentenceStreamer {
  private buffer = '';

  /** Feed a streamed text delta; returns any sentences completed by it. */
  push(delta: string): string[] {
    this.buffer += delta;
    return this.drain(false);
  }

  /** End of stream: returns whatever remains as a final sentence. */
  flush(): string[] {
    return this.drain(true);
  }

  private drain(final: boolean): string[] {
    const out: string[] = [];
    for (;;) {
      const idx = this.findBoundary(this.buffer);
      if (idx === -1) break;
      const sentence = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx);
      if (sentence) out.push(sentence);
    }
    if (final) {
      const rest = this.buffer.trim();
      this.buffer = '';
      if (rest) out.push(rest);
    }
    return out;
  }

  /** Index just past a sentence-ending punctuation run, or -1. */
  private findBoundary(text: string): number {
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch !== '.' && ch !== '!' && ch !== '?') continue;
      // Decimals: digit '.' digit is not a boundary ("0.5").
      if (ch === '.' && i > 0 && i + 1 < text.length &&
          /\d/.test(text[i - 1]) && /\d/.test(text[i + 1])) continue;
      // Ellipsis / punctuation runs: only the last mark can end it.
      let end = i + 1;
      while (end < text.length && '.!?'.includes(text[end])) end++;
      // Trailing closers belong to the sentence: "…end.)" / '…"'
      while (end < text.length && `)"'”’]`.includes(text[end])) end++;
      const after = text[end];
      // A boundary at the very end of the buffer is unconfirmed — the
      // next delta could continue the token ("0." + "5 mg"). Wait for a
      // real following whitespace; flush() emits the tail at stream end.
      if (after === undefined || !/\s/.test(after)) continue;
      const before = text.slice(0, i + 1);
      if (before.trim().length < MIN_SENTENCE_CHARS) continue;
      if (ch === '.') {
        // Abbreviation guard: the token ending at this period.
        const m = before.match(/([A-Za-z][A-Za-z.]*)\.$/);
        if (m && ABBREVIATIONS.has(m[1].toLowerCase())) continue;
      }
      return end;
    }
    return -1;
  }
}

/**
 * One-shot split of a complete reply (non-streaming callers, tests).
 * Identical segmentation to feeding the whole string then flushing.
 */
export function splitSentences(text: string): string[] {
  const s = new SentenceStreamer();
  return [...s.push(text), ...s.flush()];
}
