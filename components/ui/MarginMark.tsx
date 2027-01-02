/**
 * MarginMark — Deslop Ruling 1, the product's one signature.
 *
 * The examiner's mark: a 2px accent rule + a small tick, drawn in beside a
 * verdict or the key sentence of an explanation — the gesture of a marked
 * exam page. It is a signature, not a decoration: at most twice per surface
 * (muse-taste one-signature discipline), and only where something has been
 * judged — a graded answer, Clea's key point, a landed result.
 *
 * Motion is the §5 spec: rule scaleX 0→1 in 240ms ease-out from the left,
 * tick strokes in after it; reduced motion fades instead. Purely visual —
 * the verdict it accompanies always carries its own text label, so the mark
 * is aria-hidden.
 */
export function MarginMark({ className = '' }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`margin-mark ${className}`}>
      <svg className="margin-mark-tick" width="15" height="12" viewBox="0 0 15 12" fill="none">
        <path
          d="M1.5 6.5 5.5 10.5 13.5 1.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="margin-mark-rule" />
    </span>
  );
}
