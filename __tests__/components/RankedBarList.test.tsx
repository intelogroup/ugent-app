/**
 * RankedBarList (UI revamp, study §6): labels are never truncated — the
 * old Analytics coverage rows clipped multi-focus labels mid-string with
 * "…" via the truncate class. This pins the full label, the absence of
 * any truncation utility, and the one-property color grammar (ink vs
 * warning tone).
 */
import { render, screen } from '@testing-library/react';
import { RankedBarList } from '@/components/dashboard/RankedBarList';

const LONG_LABEL = 'Cardiology,General,Endocrinology,Hematology and Oncology';

describe('RankedBarList', () => {
  it('renders the full label with no truncation utility anywhere', () => {
    const { container } = render(
      <RankedBarList
        rows={[
          { name: LONG_LABEL, detail: '340 questions · 32 tests', accuracy: 36, tone: 'action' },
          { name: 'Neurology', detail: '120 questions · 9 tests', accuracy: 82, tone: 'warning' },
        ]}
      />,
    );
    expect(screen.getByText(LONG_LABEL)).toBeInTheDocument();
    expect(container.querySelectorAll('.truncate')).toHaveLength(0);
    expect(screen.getByText('36%')).toBeInTheDocument();
    expect(screen.getByText('340 questions · 32 tests')).toBeInTheDocument();
  });

  it('a shaped row name carries its full label set in the title attribute', () => {
    render(
      <RankedBarList
        rows={[
          {
            name: 'Hematology & Oncology +3 more',
            title: 'Hematology & Oncology, Neurology, Renal, Respiratory',
            detail: '10 questions · 1 test',
            accuracy: 50,
            tone: 'action',
          },
        ]}
      />,
    );
    const name = screen.getByText('Hematology & Oncology +3 more');
    expect(name).toHaveAttribute('title', 'Hematology & Oncology, Neurology, Renal, Respiratory');
  });

  // Deslop Tell 3 + §6.05 (residuals pass): bars are data, not actions —
  // the 'action' tone renders ink, never the filled accent.
  it('bar color encodes only the tone: ink vs warning amber', () => {
    const { container } = render(
      <RankedBarList
        rows={[
          { name: 'Neurology', detail: '10 questions · 1 test', accuracy: 82, tone: 'action' },
          { name: 'Renal', detail: '10 questions · 1 test', accuracy: 30, tone: 'warning' },
        ]}
      />,
    );
    const bars = container.querySelectorAll('.rounded-full.h-full');
    expect(bars[0].className).toContain('bg-ink');
    expect(bars[0].className).not.toContain('bg-action');
    expect(bars[1].className).toContain('bg-amber-500');
    expect((bars[1] as HTMLElement).style.width).toBe('30%');
  });
});
