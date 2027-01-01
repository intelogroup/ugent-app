'use client';

import Image from 'next/image';
import { AnswerRow } from '@/components/quiz/AnswerRow';
import { Chip } from '@/components/ui';

/**
 * HeroProduct — UI revamp P3 (study §16, Ruling 10: product-first).
 *
 * The hero shows the product, not cards about the product: a real
 * question from the live bank, graded in the quiz's own answer-row
 * grammar, with Clea's tutoring beside it — the split screen that is
 * the product. The question is verbatim bank content (questions table,
 * id 0095b37b; the scrape's "AI-Generation" prefix and non-breaking
 * spaces are normalized exactly as the serving pipeline presents it).
 * The student's pick (A) and the key (E) are the bank's own data; no
 * stats are shown because none are needed — the work is the proof.
 */

const QUESTION = {
  subject: 'Physiology',
  system: 'Endocrine',
  difficulty: 'MEDIUM',
  stem: "A 45-year-old man with a history of chronic alcohol use disorder is brought to the emergency room due to altered mental status. The patient appears malnourished. He is given thiamine, folic acid, a multivitamin, and dextrose-containing intravenous fluids. However, the patient develops marked muscle weakness a few hours later. Laboratory studies reveal a serum phosphate concentration of 0.5 mg/dL (normal: 2.5-4.5). Which of the following is the most likely cause of this patient's low serum phosphate level?",
  options: [
    'Decreased renal proximal tubular reabsorption',
    'Increased colonic excretion of phosphate',
    'Increased extracellular binding with calcium',
    'Increased uptake by bone cells',
    'Redistribution of phosphate into hepatic and muscle cells',
  ],
  correctIndex: 4,
  pickedIndex: 0,
};

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

export default function HeroProduct() {
  return (
    <div className="flex w-full flex-col gap-4">
      <article
        aria-label="A real question from the Ugent bank, graded"
        className="rounded-[20px] bg-white p-5 shadow-[0_24px_60px_rgba(60,60,60,0.14),0_8px_22px_rgba(60,60,60,0.07)] sm:p-6"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-eyebrow uppercase text-text-subtle">
            {QUESTION.subject} · {QUESTION.system}
          </p>
          <Chip>{QUESTION.difficulty}</Chip>
        </div>
        <p className="text-reading text-ink">{QUESTION.stem}</p>
        <div className="mt-4 flex flex-col gap-2">
          {QUESTION.options.map((text, index) => (
            <AnswerRow
              key={LETTERS[index]}
              letter={LETTERS[index]}
              text={text}
              selected={index === QUESTION.pickedIndex}
              submitted
              isCorrect={index === QUESTION.correctIndex}
              onSelect={() => {}}
            />
          ))}
        </div>
        <p className="mt-4 border-t border-neutral-100 pt-3 text-ui text-text-muted">
          <span className="font-semibold text-emerald-700">E is correct.</span> Refeeding:
          the dextrose load spikes insulin, and insulin drives phosphate into cells —
          serum phosphate crashes.
        </p>
      </article>

      <article
        aria-label="Clea explaining the answer"
        className="w-full max-w-[430px] self-end rounded-[20px] bg-white p-5 shadow-[0_24px_60px_rgba(60,60,60,0.13),0_8px_22px_rgba(60,60,60,0.06)]"
      >
        <div className="mb-3 flex items-center gap-2.5">
          <Image
            src="/clea2-avatar-photo.png"
            alt=""
            width={32}
            height={32}
            className="h-8 w-8 rounded-full object-cover"
          />
          <p className="font-display text-body font-semibold text-ink">Clea</p>
          <span className="text-caption text-text-subtle">AI tutor</span>
        </div>
        <p className="mb-3 ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-neutral-100 px-3.5 py-2.5 text-ui text-ink">
          Why not renal wasting?
        </p>
        <p className="text-ui leading-relaxed text-ink">
          Nothing here injures his tubules. The dextrose spikes insulin, and insulin
          drives phosphate — with potassium and magnesium — into hepatic and muscle
          cells. Serum phosphate crashes: classic refeeding syndrome. The new muscle
          weakness is the tell.
        </p>
      </article>
    </div>
  );
}
