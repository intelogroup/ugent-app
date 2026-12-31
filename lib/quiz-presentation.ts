/**
 * Quiz presentation helpers (UI revamp, Quiz PR — study §10).
 *
 * Pure functions for how a question *renders*; nothing here grades, times,
 * or persists. Kept apart from lib/quiz-lifecycle.ts (scoring) on purpose.
 */

/**
 * Split a stem into its body and its final-sentence ask, so the ask can
 * carry weight 600 inside the reading type (study §10: hierarchy inside
 * the stem — the actual question is what the student must not miss).
 *
 * Conservative by design: returns `ask: null` unless a clean sentence
 * boundary exists and the tail is a plausible ask (short relative to the
 * stem, at least a few characters). Abbreviation-heavy stems ("Dr. Lee…")
 * fail the length guard and render whole rather than bolding a fragment.
 */
export function splitStemAsk(text: string): { body: string; ask: string | null } {
  const trimmed = text.trim();
  // Sentence boundary: terminal punctuation, optional closing quote/bracket,
  // then whitespace. We need the LAST boundary that leaves a non-empty body.
  const boundary = /[.!?]+["')\]]*\s+/g;
  let lastEnd = -1;
  let match: RegExpExecArray | null;
  while ((match = boundary.exec(trimmed)) !== null) {
    lastEnd = match.index + match[0].length;
  }
  if (lastEnd <= 0 || lastEnd >= trimmed.length) return { body: trimmed, ask: null };
  const body = trimmed.slice(0, lastEnd).trimEnd();
  const ask = trimmed.slice(lastEnd).trim();
  if (!body || ask.length < 3 || ask.length > trimmed.length * 0.5) {
    return { body: trimmed, ask: null };
  }
  return { body, ask };
}
