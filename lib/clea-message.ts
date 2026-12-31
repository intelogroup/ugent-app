/**
 * Pure readers over Clea chat message parts — shared by the floating
 * widget and the /clea page (both render through components/CleaChat.tsx).
 *
 * These were CleaChat-local helpers; they live here now so the page, the
 * widget, and jest (which cannot load the ai-SDK import chain) all use
 * one implementation. Structural types only — no ai imports.
 */

export type CleaMessageLike = { role: string; parts: unknown[] };

export type ShownImage = { url: string; caption?: string; alt: string };

type ShownImagePart = {
  type: string;
  state?: string;
  output?: { images?: ShownImage[] };
};

/**
 * A show_image tool part whose output the chat renders as actual images.
 * The route re-emits Clea's show_image calls as tool parts on the shipped
 * message (the generation itself is buffered server-side), and saveChat
 * persists them, so history shows the same images on reload.
 */
export function shownImagesOf(message: CleaMessageLike): ShownImage[] {
  return (message.parts as ShownImagePart[])
    .filter((part) => part.type === 'tool-show_image' && part.state === 'output-available')
    .flatMap((part) => part.output?.images ?? []);
}

// Tools whose output is real platform data — textbook pages and the question
// bank. A reply backed by any of them is grounded; anything else came out of
// the model itself, which is what the badge exists to make visible.
const GROUNDING_TOOLS = ['searchPathoma', 'searchFirstAid', 'queryQbank'];

type ToolPart = { type: string; output?: { hits?: unknown[]; matched?: number } };

// null = no grounding tool ran at all (e.g. small talk), so no badge.
// false = searches ran and every one came back empty — the model fell back
// to its own knowledge, exactly the case worth flagging.
export function groundingOf(message: CleaMessageLike): boolean | null {
  if (message.role !== 'assistant') return null;
  const calls = (message.parts as ToolPart[]).filter(
    (part) =>
      typeof part?.type === 'string' &&
      part.type.startsWith('tool-') &&
      GROUNDING_TOOLS.includes(part.type.slice('tool-'.length)),
  );
  if (calls.length === 0) return null;
  return calls.some((part) => (part.output?.hits?.length ?? part.output?.matched ?? 0) > 0);
}

export type CleaVerdict = {
  correct: boolean;
  /** The student's submitted answer, from the tool call's input, when present. */
  submitted?: string;
};

type CheckAnswerPart = {
  type: string;
  state?: string;
  input?: { answer?: string };
  output?: { found?: boolean; graded?: boolean; correct?: boolean };
};

/**
 * The deterministic grading verdicts a message carries — one per completed
 * check_answer call. Only graded results count: an ungradable question
 * (graded: false) or a missing question (found: false) produces no verdict
 * strip; Clea's text explains those cases herself. The verdict itself comes
 * from the tool output (code grading), never from the model's prose.
 */
export function verdictsOf(message: CleaMessageLike): CleaVerdict[] {
  if (message.role !== 'assistant') return [];
  return (message.parts as CheckAnswerPart[])
    .filter(
      (part) =>
        part.type === 'tool-check_answer' &&
        part.state === 'output-available' &&
        part.output?.found === true &&
        part.output?.graded === true &&
        typeof part.output?.correct === 'boolean',
    )
    .map((part) => ({
      correct: part.output!.correct as boolean,
      submitted: part.input?.answer,
    }));
}

/** Concatenated text of a message's text parts (copy / TTS source text). */
export function messageTextOf(message: CleaMessageLike): string {
  return (message.parts as { type: string; text?: string }[])
    .filter((part) => part.type === 'text')
    .map((part) => part.text ?? '')
    .join(' ');
}
