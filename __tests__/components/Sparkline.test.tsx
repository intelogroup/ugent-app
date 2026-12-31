/**
 * Sparkline (UI revamp, study §5): fixed 0–100 domain (percents are never
 * rescaled), one polyline through every point, the last point dotted.
 */
import { render } from '@testing-library/react';
import { Sparkline } from '@/components/ui/Sparkline';

describe('Sparkline', () => {
  it('draws one polyline through all points and dots the last', () => {
    const { container } = render(<Sparkline points={[10, 50, 90]} />);
    const polyline = container.querySelector('polyline');
    expect(polyline).not.toBeNull();
    expect(polyline!.getAttribute('points')!.split(' ')).toHaveLength(3);
    expect(container.querySelectorAll('circle')).toHaveLength(1);
  });

  it('keeps the 0–100 domain: a flat 50% series sits at mid-height, not stretched', () => {
    const { container } = render(<Sparkline points={[50, 50]} width={100} height={30} />);
    const ys = container
      .querySelector('polyline')!
      .getAttribute('points')!
      .split(' ')
      .map((pair) => Number(pair.split(',')[1]));
    // height 30, pad 3 → mid-height is 15.
    expect(ys).toEqual([15, 15]);
  });

  it('a single point dots without a line; no points render nothing', () => {
    const single = render(<Sparkline points={[42]} />);
    expect(single.container.querySelector('polyline')).toBeNull();
    expect(single.container.querySelectorAll('circle')).toHaveLength(1);
    const empty = render(<Sparkline points={[]} />);
    expect(empty.container.firstChild).toBeNull();
  });
});
