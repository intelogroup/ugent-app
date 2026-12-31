'use client';

import { CheckIcon, XMarkIcon } from '@heroicons/react/24/solid';

/**
 * AnswerRow — UI revamp, Quiz PR (study §11).
 *
 * One answer option as a full-row selectable card. The state grammar is
 * the whole design (this is the surface a student touches 40×/block, so
 * feedback is color-only at 100ms — no entrance motion, per the Emil
 * frequency gate):
 *
 *  - default   neutral surface; hover shifts the background, nothing else
 *  - selected  action ring + action tint; the letter chip fills action —
 *              the chosen option is THE accent moment on the screen
 *  - correct   (submitted, this option is the key) success tint + check
 *              chip — shown whether or not it was the student's pick, so
 *              a wrong pick reveals the right answer in the same glance
 *  - incorrect (submitted, the student's pick, not the key) danger tint
 *              + ✕ chip
 *  - muted     (submitted, neither pick nor key) faint tier
 *
 * Rows separate by gap, never borders (Ruling 3). Grading is the caller's
 * job — this component only renders the verdict it is handed.
 */

export type AnswerRowState = 'default' | 'selected' | 'correct' | 'incorrect' | 'muted';

export function answerRowState(opts: {
  selected: boolean;
  submitted: boolean;
  isCorrect: boolean;
}): AnswerRowState {
  if (!opts.submitted) return opts.selected ? 'selected' : 'default';
  if (opts.isCorrect) return 'correct';
  if (opts.selected) return 'incorrect';
  return 'muted';
}

const ROW_CLASS: Record<AnswerRowState, string> = {
  default: 'bg-neutral-100 hover:bg-neutral-200',
  selected: 'bg-action-tint ring-2 ring-action',
  correct: 'bg-emerald-50 ring-1 ring-emerald-500',
  incorrect: 'bg-danger-tint ring-1 ring-danger',
  muted: 'bg-neutral-100 opacity-60',
};

const CHIP_CLASS: Record<AnswerRowState, string> = {
  default: 'bg-white text-ink',
  selected: 'bg-action text-white',
  correct: 'bg-emerald-500 text-white',
  incorrect: 'bg-danger text-white',
  muted: 'bg-neutral-200 text-text-muted',
};

export interface AnswerRowProps {
  /** Display letter, e.g. "A". */
  letter: string;
  text: string;
  selected: boolean;
  submitted: boolean;
  /** This option is the bank's key (only meaningful once submitted). */
  isCorrect: boolean;
  onSelect: () => void;
}

export function AnswerRow({ letter, text, selected, submitted, isCorrect, onSelect }: AnswerRowProps) {
  const state = answerRowState({ selected, submitted, isCorrect });
  return (
    <button
      type="button"
      data-state={state}
      aria-pressed={!submitted ? selected : undefined}
      disabled={submitted}
      onClick={() => {
        if (!submitted) onSelect();
      }}
      className={`pressable flex min-h-14 w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition-colors duration-100 ${ROW_CLASS[state]}`}
    >
      <span
        aria-hidden="true"
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-ui font-semibold ${CHIP_CLASS[state]}`}
      >
        {state === 'correct' ? (
          <CheckIcon className="h-4 w-4" />
        ) : state === 'incorrect' ? (
          <XMarkIcon className="h-4 w-4" />
        ) : (
          letter
        )}
      </span>
      <span className={`flex-1 text-body ${state === 'muted' ? 'text-text-muted' : 'text-ink'}`}>
        {text}
      </span>
    </button>
  );
}
