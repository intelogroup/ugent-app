import DashboardLayout from '@/components/DashboardLayout';
import CleaChat from '@/components/CleaChat';

/**
 * Clea's home (UI revamp, Ruling 4): a top-level page, not only the
 * floating widget. Split view — the conversation in the reading column,
 * the figure column beside it — the shape the Humana split-screen will
 * reuse. The conversation itself is the same CleaChat implementation the
 * widget hosts (variant="page"); DashboardLayout's floating instance
 * stands down on this route (see DashboardLayout) so the surface exists
 * exactly once here.
 */
export default function CleaPage() {
  return (
    <DashboardLayout>
      <div className="mx-auto w-full max-w-[1200px]">
        <h1 className="font-display text-[24px] font-semibold text-ink">Clea</h1>
        <p className="mt-1 max-w-[62ch] text-body text-text-muted">
          Your tutor for this bank. She explains from First Aid and Pathoma, quizzes you from the
          question bank, and grades only against the bank&apos;s key.
        </p>
        <div className="mt-6">
          <CleaChat variant="page" />
        </div>
      </div>
    </DashboardLayout>
  );
}
