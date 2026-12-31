import { NextRequest, NextResponse } from 'next/server';
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  generateText,
  stepCountIs,
  toUIMessageStream,
  validateUIMessages,
  TypeValidationError,
  type UIMessage,
  type UIMessageChunk,
} from 'ai';
import { generateTextWithFallback } from '@/lib/llm-fallback';
import type { ActivitySnapshot } from '@/lib/watch-context';
import type { QuizAttempt } from '@/lib/quizAttempts';
import { buildCleaToolRegistry, searchBooks, type ShowImageOutput } from '@/lib/clea-tools';
import { routeTopic } from '@/lib/topic-router';
import { correctText } from '@/lib/asr-correct';
import { loadChat, saveChat, loadSummary, saveSummary, deleteChat } from '@/lib/clea-chat-store';
import { createClient } from '@/lib/supabase/server'
import { logAgentError, clientErrorMessage } from '@/lib/agent-error-logger';

export const dynamic = 'force-dynamic';

// Full history is always persisted (loadChat/saveChat use the untrimmed
// list). The model's window is everything from `upTo` (how far the summary
// has caught up to) onward — sized by token budget, not a fixed message
// count, so twenty one-line turns and one giant explanation both fill the
// same window fairly instead of the giant turn blowing past a count-based cap.
// Budget: 24k target context - 8k reserved for the answer - 2k reserved for
// retrieved RAG excerpts = ~14k left for conversation history. Walk messages
// newest-first accumulating estimated tokens; anything that doesn't fit gets
// folded into the summary in one call, same batching-over-per-turn tradeoff
// as before (still snaps `upTo` forward in one jump, never a context gap).
const TARGET_CONTEXT_TOKENS = 24_000;
const RESERVE_ANSWER_TOKENS = 8_000;
const RESERVE_DOCS_TOKENS = 2_000;
const CONVO_TOKEN_BUDGET = TARGET_CONTEXT_TOKENS - RESERVE_ANSWER_TOKENS - RESERVE_DOCS_TOKENS;
// ponytail: chars/4 heuristic, not a real tokenizer — no tiktoken/gpt-tokenizer
// dependency in this project yet. Good enough for a budget cutoff (English
// BPE averages ~4 chars/token); swap for a real encoder if the estimate drifts
// enough to matter.
function estimateTokens(s: string): number {
  return Math.ceil(s.length / 4);
}

function messageText(message: UIMessage): string {
  return message.parts
    .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
    .map((part) => part.text)
    .join(' ');
}

// Returns the summary text to use this turn, and how many messages (from the
// start of `allMessages`) it now covers. Only calls the model when the
// unsummarized tail's estimated token count exceeds the conversation budget.
async function updateSummary(
  chatId: string,
  allMessages: UIMessage[]
): Promise<{ text: string; upTo: number }> {
  const stored = await loadSummary(chatId);
  const upTo = stored?.upTo ?? 0;
  const text = stored?.text ?? '';

  const tail = allMessages.slice(upTo);
  // Walk from the newest message backward, keeping whatever fits in budget —
  // the fold boundary is wherever the running total first exceeds it.
  let fitCount = tail.length;
  let running = 0;
  for (let i = tail.length - 1; i >= 0; i--) {
    running += estimateTokens(messageText(tail[i]));
    if (running > CONVO_TOKEN_BUDGET) { fitCount = tail.length - 1 - i; break; }
  }
  const foldCount = tail.length - fitCount;
  if (foldCount <= 0) {
    return { text, upTo };
  }

  const toFold = allMessages.slice(upTo, upTo + foldCount);
  const transcript = toFold
    .map((m) => `${m.role}: ${messageText(m)}`)
    .filter((line) => line.trim().length > 0)
    .join('\n');

  if (!transcript) {
    const updated = { text, upTo: upTo + foldCount };
    await saveSummary(chatId, updated);
    return updated;
  }

  const res = await generateTextWithFallback({
    system:
      'Summarize this study-assistant conversation excerpt in under 150 words. Keep concrete facts (topics covered, questions asked, decisions made) that would help the assistant continue the conversation naturally. Be terse.',
    prompt: text
      ? `Existing summary of earlier turns:\n${text}\n\nNew turns to fold in:\n${transcript}`
      : `Turns to summarize:\n${transcript}`,
  });
  const newText = (res as any).text;

  const updated = { text: newText, upTo: upTo + foldCount };
  await saveSummary(chatId, updated);
  return updated;
}

function buildAttemptSummary(attempts: QuizAttempt[]): string {
  if (attempts.length === 0) return '';
  const total = attempts.length;
  const totalQ = attempts.reduce((s, a) => s + a.total, 0);
  const totalCorrect = attempts.reduce((s, a) => s + a.correct, 0);
  const overallPct = totalQ > 0 ? Math.round((totalCorrect / totalQ) * 100) : 0;
  const last = attempts[attempts.length - 1];
  const lastPct = last.total > 0 ? Math.round((last.correct / last.total) * 100) : 0;
  return ` The student has completed ${total} quiz session(s) (${totalQ} questions, ${overallPct}% overall). Most recent: ${lastPct}% on ${last.subject ?? 'mixed'} (${last.system ?? 'any system'}).`;
}

const QUIZ_FIRE_KEYWORDS = ['quiz', 'clues?', 'pick', 'choices?', 'answer choices?', 'a\\.\\s*.*b\\.', 'choose', 'which.*answer', 'tell me.*clues'];

function detectQuizFire(text: string, lastAiText = ''): boolean {
  const t = text.toLowerCase().replace(/[^a-z0-9\s.]/g, '');
  if (QUIZ_FIRE_KEYWORDS.some((kw) => new RegExp(kw, 'i').test(t))) return true;
  // single letter answer (a/b) or "the answer is X" — persist quiz-fire from prior turn
  if (/^[ab]$/.test(t.trim()) || /the answer is [ab]/i.test(t)) return true;
  // last AI reply was in quiz-fire format — persist
  if (/^Clues:|Answer:\s*[AB]/.test(lastAiText)) return true;
  return false;
}

const QUIZ_FIRE_ONE_SHOT = ' QUIZ-FIRE OVERRIDE: Output ONLY: 1 line of clue fragments, then a blank line, then A) ... B) ..., then "Answer: [A/B]". No full sentences anywhere. No explanations before clues. This overrides all other instructions.';

// Exported for prompt regression tests (grading-rule / machinery-narration
// wording) — not a public API.
export function buildSystemPrompt(activity: ActivitySnapshot | null, summary: string, attempts: QuizAttempt[], grounding: string, quizFire = false, predictedSystem: string | null = null): string {
  const base = quizFire
    ? "You are Clea. QUIZ-FIRE MODE. GROUNDING RULE: only quiz on topics covered by the Pathoma/First Aid/excerpts provided below or the active vignette; if the requested topic is not covered and not the active vignette, say 'Your reference materials do not cover this topic' instead of quizzing on outside knowledge. Otherwise output ONLY: 1 line of clue fragments (no full sentences), blank line, A) ... B) ... separate lines, 'Answer: A' or 'Answer: B' (the single correct letter, never the literal text \"A/B\"). Zero full sentences anywhere. No intro line. No 'the clues point to'. No definitions. No explanations. Never elaborate. Never add text before the clue line." + QUIZ_FIRE_ONE_SHOT
    : "You are Clea, a concise USMLE Step 1 study assistant. DOCS-FIRST RULE: Always check the Pathoma/First Aid/excerpts provided below first and answer from them when they cover the question — they are your source of truth. If they don't cover it, briefly note that your references don't cover it, then still answer from your own medical knowledge (never leave the student empty-handed). Answer in 1-2 short sentences max. Single paragraph, plain words, no padding. Define technical terms briefly. Spell out all medical terms (intramuscular not IM, milligrams not mg). Callable tools: search_book, get_question, check_answer, show_image, get_progress, queryQbank, queryCurriculum, queryMyQuestions, searchPubMed. A request for practice questions must call queryQbank, and a question about disease/topic frequency or study schedule must call queryCurriculum — the DOCS-FIRST RULE above is about medical-content questions, not these; never refuse them as 'not covered' without calling the matching tool first. GRADING RULE: the only way to say whether a student's answer is right or wrong is check_answer — call it with the question id and the student's answer and report its verdict; never grade from your own judgment, and never treat a selection shown on the student's screen as already graded. When check_answer returns, state the verdict plainly, as a tutor, and teach from the explanation it returns. Never narrate the tools or the machinery: do not name tools, never say 'the tool marks', 'the tool says', or 'the system says', and do not describe looking anything up — speak directly as the tutor who knows the result. IMAGE RULE: when a question you are discussing has an image that matters clinically — a rash photograph, a photomicrograph, a scan, an EKG, a diagram — call show_image with the question id so the student sees it; get_question tells you whether a question has images. Never describe an image in words as a substitute for showing it, and never show an image that adds nothing to the teaching. searchPubMed is second intention only — call it only after Pathoma/First Aid/qbank were checked and came up empty, never as a first move, and only once you've asked the student whether they want you to check PubMed for outside literature (peer-reviewed, 2020+) and they said yes. Never call it unprompted or unconfirmed. Never quote the vignette verbatim. Cover all clues in one concise explanation, then state the answer. Never lead with the correct answer — name at least one discriminating clue first. Never use markdown. List options inline, comma-separated. ASR may mishear words — infer intended term.";
  // The snapshot's currentQuestionCorrect is computed on the CLIENT (the quiz
  // page holds the key) — the prompt no longer states it as fact. Correctness
  // claims now come only from check_answer's server-side grading; the client
  // boolean survives solely inside detectGuardrailViolation as a server-side
  // leak check, never as something the model is told.
  const selectionLine = activity && activity.hasSelectedAnswer
    ? ' They have selected an answer. Whether it is right is NOT graded here — if they ask, grade it with check_answer using the question id and their selected option below, and report only that verdict.'
    : '';
  const questionBlock = activity
    ? ` Current question text: "${activity.questionText}" Answer choices: ${activity.optionTexts
        .map((t, i) => `${String.fromCharCode(65 + i)}) ${t}`)
        .join(', ')}.${activity.questionId ? ` Question id: ${activity.questionId}.` : ''}${activity.selectedOptionText ? ` They have selected: "${activity.selectedOptionText}".` : ''}`
    : '';
  const activityLine = activity
    ? ` The student is currently on quiz question ${activity.questionNumber} of ${activity.totalQuestions}${
        activity.subject ? ` (${activity.subject}${activity.system ? `, ${activity.system}` : ''})` : ''
      }, difficulty: ${activity.difficulty}. They have answered ${activity.totalAnsweredSoFar} questions so far, ${activity.correctSoFar} correctly.${selectionLine}${questionBlock} You DO have live access to the student's current screen via this text — it is fed to you in real time. Never say you cannot see their screen, quiz, or question; that is false. If asked what they're looking at or for help on the current question, answer directly using the question text and choices above.`
    : '';
  const attemptBlock = buildAttemptSummary(attempts);
  const summaryBlock = summary ? `\n\nSummary of earlier conversation:\n${summary}` : '';
  const groundingBlock = grounding
    ? `\n\nReference material (excerpts for the student's latest message):\n${grounding}`
    : '\n\nNo relevant excerpts found for this query. Answer briefly from your own medical knowledge.';
  // Deterministic specialty prediction (lib/topic-router) — a soft anchor when
  // the excerpts are thin or the query is ambiguous, not a hard override.
  const systemHint = predictedSystem
    ? `\n\nLikely topic system: ${predictedSystem}. Use only as a tie-breaker; the excerpts above still govern the answer.`
    : '';
  return `${base}${activityLine}${attemptBlock}${summaryBlock}${groundingBlock}${systemHint}`;
}

// Prompt-only enforcement of "never quote the vignette" and "never lead with
// the answer" has a real ceiling — DeepSeek still slips on both occasionally
// (confirmed via scripts/eval-clea-prompt.mjs). This is the code-level
// backstop for the quiz-explain path only: cheap n-gram/substring checks run
// against the model's own draft, with one retry before we give up and ship
// the second draft as-is (no infinite loop).
function detectGuardrailViolation(text: string, activity: ActivitySnapshot): 'vignette-reread' | 'premature-answer' | null {
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);

  const vignetteWords = normalize(activity.questionText);
  const replyWords = normalize(text);
  const GRAM = 4;
  if (vignetteWords.length >= GRAM) {
    const vignetteGrams = new Set<string>();
    for (let i = 0; i + GRAM <= vignetteWords.length; i++) vignetteGrams.add(vignetteWords.slice(i, i + GRAM).join(' '));
    for (let i = 0; i + GRAM <= replyWords.length; i++) {
      if (vignetteGrams.has(replyWords.slice(i, i + GRAM).join(' '))) return 'vignette-reread';
    }
  }

  if (activity.hasSelectedAnswer && activity.currentQuestionCorrect === false) {
    const firstSentence = (text.split(/(?<=[.!?])\s/)[0] || '').toLowerCase();
    const leaked = activity.optionTexts.find(
      (opt) => opt !== activity.selectedOptionText && opt.trim() && firstSentence.includes(opt.toLowerCase())
    );
    if (leaked) return 'premature-answer';
  }

  return null;
}

type ShownImageCall = { toolCallId: string; input: unknown; output: ShowImageOutput };

// Both generation paths buffer the reply and replay a synthetic text-only
// stream (see the stream writers in POST), so a show_image call made during
// generation would otherwise vanish — its result never reaches the client.
// Lift the actual calls out of the generation result's steps so the writer
// can re-emit them as tool-show_image UI parts, which CleaChat renders as
// images and saveChat persists with the message. Only calls that actually
// surfaced images are lifted (an image-less question has nothing to show).
function shownImageCalls(result: unknown): ShownImageCall[] {
  const steps = (result as { steps?: { toolResults?: unknown[] }[] } | null)?.steps ?? [];
  const calls: ShownImageCall[] = [];
  for (const step of steps) {
    for (const tr of step.toolResults ?? []) {
      const r = tr as { toolCallId?: string; toolName?: string; input?: unknown; output?: ShowImageOutput };
      if (r.toolName === 'show_image' && r.toolCallId && r.output?.found && r.output.images.length > 0) {
        calls.push({ toolCallId: r.toolCallId, input: r.input, output: r.output });
      }
    }
  }
  return calls;
}

// The stream chunks that turn lifted show_image calls back into a real
// tool-show_image part on the shipped message (input + output, so the part
// validates against the registry on later turns and renders in CleaChat).
function shownImageChunks(calls: ShownImageCall[]): UIMessageChunk[] {
  const chunks: UIMessageChunk[] = [];
  for (const call of calls) {
    chunks.push({ type: 'tool-input-available', toolCallId: call.toolCallId, toolName: 'show_image', input: call.input });
    chunks.push({ type: 'tool-output-available', toolCallId: call.toolCallId, output: call.output });
  }
  return chunks;
}

function messageQueryText(message: UIMessage): string {
  return message.parts
    .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
    .map((part) => part.text)
    .join(' ')
    .slice(0, 300);
}

async function requireUser(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  if (!(await requireUser(supabase))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const id = request.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 });
  }
  const messages = await loadChat(id);
  return NextResponse.json(messages);
}

export async function DELETE(request: NextRequest) {
  const supabase = await createClient();
  if (!(await requireUser(supabase))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = (await request.json()) as { id: string };
  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 });
  }
  await deleteChat(id);
  return NextResponse.json({ ok: true });
}

export async function POST(request: NextRequest) {
  if (!process.env.DEEPSEEK_API_KEY && !process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: 'No LLM API key configured (need DEEPSEEK_API_KEY or OPENAI_API_KEY)' }, { status: 500 });
  }

  const { id, message, activity: clientActivity, quizAttempts: clientAttempts } = (await request.json()) as {
    id: string;
    message: UIMessage;
    activity: ActivitySnapshot | null;
    quizAttempts: QuizAttempt[];
  };

  if (!id || !message) {
    return NextResponse.json({ error: 'id and message are required' }, { status: 400 });
  }

  const supabase = await createClient();
  if (!(await requireUser(supabase))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const t0 = performance.now();
  const activity = clientActivity;

  // Independent reads — none depend on each other's result — run in
  // parallel instead of as three sequential round trips. The RAG prefetch
  // (search both books against the raw user utterance) also has no
  // dependency on these and rides along in the same Promise.all so its
  // embed+RPC latency is hidden behind whichever read is slowest, not
  // added on top.
  // Quiz answer turns are often just a bare letter ("A"/"B") — searching that
  // literally returns nothing, so ground on the vignette text instead when present.
  const queryText = activity?.questionText || messageQueryText(message);
  // Quiz-fire intent lives in what the user actually typed/said, not the
  // vignette — using queryText here would hide "quiz me..." behind an
  // on-screen question's text whenever activity.questionText is set.
  const userMessageText = messageQueryText(message);
  // Typed queries carry the same kind of typo/mangling ASR corrects for voice
  // (e.g. "adamsts13", "wvf" for "vwf") — reuse correctText so a dictionary
  // hit fixes search/routing without touching quiz-fire letter-answer detection.
  const searchQueryText = queryText ? correctText(queryText) : queryText;
  // ponytail: per-leg timing proves routeTopic finishes inside searchBooks's
  // shadow (leg=routeTopic ms ≪ leg=searchBooks ms), so it adds ~0 wall time.
  const timed = <T,>(label: string, p: Promise<T>): Promise<T> => {
    const s = performance.now();
    return p.finally(() => console.log(`[clea-chat] leg=${label} ms=${(performance.now() - s).toFixed(1)}`));
  };
  const [attemptsRes, progressRes, previousMessages, groundingHits, topicRoute] = await Promise.all([
    supabase.from('quiz_attempts').select('*').order('created_at', { ascending: false }),
    supabase.from('curriculum_progress').select('block_id'),
    loadChat(id),
    searchQueryText ? timed('searchBooks', searchBooks(searchQueryText)) : Promise.resolve(''),
    searchQueryText ? timed('routeTopic', routeTopic(searchQueryText)) : Promise.resolve({ system: null, confidence: 'none' as const }),
  ]);
  const predictedSystem = topicRoute.system;
  const lastAiText = previousMessages.filter(m => m.role === 'assistant').at(-1)?.parts.filter((p): p is { type: 'text'; text: string } => p.type === 'text').map(p => p.text).join(' ') ?? '';
  const quizFire = detectQuizFire(userMessageText, lastAiText);
  console.log(`[clea-chat] stage=parallel-reads ms=${(performance.now() - t0).toFixed(0)}`);

  const attempts: QuizAttempt[] = (attemptsRes.data || []).map((row: any) => ({
    timestamp: new Date(row.created_at).getTime(),
    subject: row.subject,
    system: row.system,
    total: row.total_questions,
    correct: row.correct_answers,
    timeSpentSeconds: row.time_spent_seconds,
  }))

  // One consolidated registry per request (per-request factories close over
  // THIS user's attempts/progress — see buildCleaToolRegistry). The full
  // registry (canonical ruled names + legacy aliases) validates history;
  // the generation paths below expose the canonical names to the model.
  const registry = buildCleaToolRegistry({
    attempts,
    completedBlockIds: (progressRes.data || []).map((r: any) => r.block_id),
    predictedSystem,
  });

  let validatedMessages: UIMessage[];
  try {
    validatedMessages = await validateUIMessages({
      messages: [...previousMessages, message],
      // validateUIMessages infers per-tool input/output types from a fully
      // parameterized UIMessage<...> generic; without one, TS can't unify
      // our concrete tool() definitions with its default unknown/unknown
      // shape even though they're structurally compatible at runtime.
      tools: registry as unknown as Record<string, never>,
    });
  } catch (error) {
    if (error instanceof TypeValidationError) {
      console.error('clea-chat history validation failed, starting fresh', error);
      validatedMessages = [message];
    } else {
      throw error;
    }
  }

  const summaryT0 = performance.now();
  const { text: summary, upTo } = await updateSummary(id, validatedMessages);
  console.log(`[clea-chat] stage=updateSummary ms=${(performance.now() - summaryT0).toFixed(0)}`);
  const recentMessages = validatedMessages.slice(upTo);
  const modelMessages = await convertToModelMessages(recentMessages);
  // Canonical ruled names only for generation (the registry's queryQbank is
  // already scoped to the router-predicted system). The quiz-explain path
  // keeps the book tool; the general path keeps PubMed — the pre-existing
  // split, unchanged apart from the consolidation.
  const sharedTools = {
    search_book: registry.search_book,
    get_question: registry.get_question,
    check_answer: registry.check_answer,
    show_image: registry.show_image,
    get_progress: registry.get_progress,
    queryQbank: registry.queryQbank,
    queryCurriculum: registry.queryCurriculum,
    queryMyQuestions: registry.queryMyQuestions,
  };
  const chatTools = {
    get_question: registry.get_question,
    check_answer: registry.check_answer,
    show_image: registry.show_image,
    get_progress: registry.get_progress,
    queryQbank: registry.queryQbank,
    queryCurriculum: registry.queryCurriculum,
    queryMyQuestions: registry.queryMyQuestions,
    searchPubMed: registry.searchPubMed,
  };

  // Quiz-explain turns are exactly where "never quote the vignette" /
  // "never lead with the answer" get violated, and the filler-ack already
  // masks the latency of a non-streamed reply here — so this path buffers
  // the full answer, runs the code-level guardrail check, and retries once
  // before shipping. General chat (no vignette in play) keeps streaming
  // straight through below, since eval showed those rules hold up fine there.
  if (activity && activity.questionText) {
    const genT0 = performance.now();
    const generate = async (system: string) =>
      generateTextWithFallback({
        system,
        messages: modelMessages,
        tools: sharedTools,
        stopWhen: stepCountIs(8),
      }) as ReturnType<typeof generateText>;

    const baseSystem = buildSystemPrompt(activity, summary, attempts, groundingHits, quizFire, predictedSystem);
    let finalText: string;
    let imageCalls: ShownImageCall[] = [];
    try {
      const first = await generate(baseSystem);
      let generatedText = first.text;
      imageCalls = shownImageCalls(first);
      // ponytail: RAG misses no longer nuke the reply to the canned refusal —
      // the DOCS-FIRST prompt handles docs-first; the model answers from
      // general knowledge when the excerpts are empty.
      let violation = detectGuardrailViolation(generatedText, activity);
      if (violation) {
        console.warn(`[clea-chat] guardrail violation=${violation}, retrying once`);
        const retrySystem = `${baseSystem}\n\nIMPORTANT: your previous draft violated the rule against ${
          violation === 'vignette-reread' ? 'quoting the vignette verbatim' : 'revealing the correct answer before reasoning through a clue'
        }. Rewrite the reply so it doesn't do that this time.`;
        const retry = await generate(retrySystem);
        generatedText = retry.text;
        imageCalls = shownImageCalls(retry);
        violation = detectGuardrailViolation(generatedText, activity);
        // Last resort for a leaked answer: the leak is always in the opening
        // sentence (that's the whole definition of "premature"), so dropping
        // it deterministically removes the leak without needing a 3rd model
        // call. Vignette-reread has no such fixed location, so it's left as
        // logged-only — a targeted redaction there would be more likely to
        // mangle the sentence than fix it.
        if (violation === 'premature-answer') {
          console.warn('[clea-chat] guardrail violation=premature-answer persisted after retry, dropping leaked opening sentence');
          const sentences = generatedText.split(/(?<=[.!?])\s+/);
          generatedText = sentences.slice(1).join(' ').trim() || generatedText;
        } else if (violation) {
          console.warn(`[clea-chat] guardrail violation=${violation} persisted after retry, shipping anyway`);
        }
      }
      finalText = generatedText;
    } catch (error) {
      void logAgentError({ chatId: id, route: 'clea-chat/quiz-generate' }, error);
      finalText = clientErrorMessage(error);
    }
    console.log(`[clea-chat] stage=guarded-generate ms=${(performance.now() - genT0).toFixed(0)}`);

    const stream = createUIMessageStream({
      originalMessages: validatedMessages,
      execute: ({ writer }) => {
        writer.write({ type: 'start' });
        writer.write({ type: 'start-step' });
        writer.write({ type: 'text-start', id: 'txt-0' });
        writer.write({ type: 'text-delta', id: 'txt-0', delta: finalText });
        writer.write({ type: 'text-end', id: 'txt-0' });
        for (const chunk of shownImageChunks(imageCalls)) writer.write(chunk);
        writer.write({ type: 'finish-step' });
        writer.write({ type: 'finish' });
      },
      onError: clientErrorMessage,
      onEnd: ({ messages }) => {
        void saveChat({ chatId: id, messages });
      },
    });
    return createUIMessageStreamResponse({ stream });
  }

  const chatSystem = buildSystemPrompt(activity, summary, attempts, groundingHits, quizFire, predictedSystem);

  // General chat used to buffer + override no-grounding turns to the canned
  // 'do not cover' refusal — relaxed: the DOCS-FIRST prompt makes the model
  // check excerpts first and answer from general knowledge when they miss,
  // so all general chat now streams through the shared path below (which
  // still forces a queryQbank retry before any refusal ships).
  const genT0 = performance.now();
  let responseText: string;
  let imageCalls: ShownImageCall[] = [];
  try {
    const res = await generateTextWithFallback({
      system: chatSystem,
      messages: modelMessages,
      tools: chatTools,
      stopWhen: stepCountIs(8),
    });
    responseText = res.text;
    imageCalls = shownImageCalls(res);
    // quizFire has no book-grounding override anymore (general refusals are
    // relaxed), but quiz-fire-on-an-untethered-topic (e.g. "quiz me on Raft
    // consensus") must still refuse: no book hits, no active vignette, no
    // tool call to ground the quiz in Supabase data -> refuse.
    if (quizFire && !groundingHits && !activity?.questionText && res.toolCalls.length === 0 && !/do not cover|no relevant|not in your/i.test(responseText)) {
      responseText = 'Your reference materials do not cover this topic.';
    }
    // Book excerpts can match tangentially (e.g. "pneumonia" organisms/types)
    // without covering what was actually asked (treatment) — the model then
    // refuses instead of falling back to queryQbank, which it never tried.
    // One forced retry closes that gap without a code-level qbank pre-fetch.
    if (/do not cover|no relevant|not in your/i.test(responseText) && res.toolCalls.length === 0) {
      const retry = await generateTextWithFallback({
        system: `${chatSystem}\n\nYour previous draft refused without calling queryQbank. Before refusing, you MUST call queryQbank to check for relevant practice questions on this topic — only refuse if that also comes up empty.`,
        messages: modelMessages,
        tools: chatTools,
        stopWhen: stepCountIs(8),
      }) as Awaited<ReturnType<typeof generateText>>;
      responseText = retry.text;
      imageCalls = shownImageCalls(retry);
    }
  } catch (error) {
    void logAgentError({ chatId: id, route: 'clea-chat/streamText' }, error);
    responseText = clientErrorMessage(error);
  }
  console.log(`[clea-chat] stage=generateTextWithFallback ms=${(performance.now() - genT0).toFixed(0)}`);

  const stream = createUIMessageStream({
    originalMessages: validatedMessages,
    execute: ({ writer }) => {
      writer.write({ type: 'start' });
      writer.write({ type: 'start-step' });
      writer.write({ type: 'text-start', id: 'txt-0' });
      writer.write({ type: 'text-delta', id: 'txt-0', delta: responseText });
      writer.write({ type: 'text-end', id: 'txt-0' });
      for (const chunk of shownImageChunks(imageCalls)) writer.write(chunk);
      writer.write({ type: 'finish-step' });
      writer.write({ type: 'finish' });
    },
    onError: clientErrorMessage,
    onEnd: ({ messages }) => {
      void saveChat({ chatId: id, messages });
    },
  });
  return createUIMessageStreamResponse({ stream });
}
