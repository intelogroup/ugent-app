'use client';

import { CheckCircleIcon, XCircleIcon } from '@heroicons/react/24/outline';
import type { CleaVerdict as CleaVerdictData } from '@/lib/clea-message';

/**
 * A deterministic grading verdict in Clea's conversation, wearing the
 * same visual grammar as the quiz verdict panel (UI-QUIZ §verdict):
 * outcome-tinted surface, outcome icon, verdict heading. The verdict
 * comes from the check_answer tool output (code grading) — this strip
 * only presents it. The explanation is Clea's own text below; it is not
 * duplicated here.
 */
export function CleaVerdict({ correct, submitted }: CleaVerdictData) {
  return (
    <div
      data-testid="clea-verdict"
      className={`mt-2 flex items-center gap-2 rounded-xl px-3 py-2 ${
        correct ? 'bg-emerald-50' : 'bg-danger-tint'
      }`}
    >
      {correct ? (
        <CheckCircleIcon className="h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" />
      ) : (
        <XCircleIcon className="h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
      )}
      <p className={`text-ui font-semibold ${correct ? 'text-emerald-700' : 'text-danger'}`}>
        {correct ? 'Correct' : 'Incorrect'}
        {submitted && (
          <span className="font-normal text-text-muted"> · your answer: {submitted}</span>
        )}
      </p>
    </div>
  );
}
