import { render } from '@testing-library/react';
import { MarginMark } from '@/components/ui/MarginMark';

describe('MarginMark (Deslop Ruling 1 — the examiner\'s mark)', () => {
  it('renders the tick + rule signature, hidden from assistive tech', () => {
    const { container } = render(<MarginMark />);
    const mark = container.querySelector('.margin-mark');
    expect(mark).not.toBeNull();
    expect(mark?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('.margin-mark-rule')).not.toBeNull();
    expect(container.querySelector('.margin-mark-tick path')).not.toBeNull();
  });
});
