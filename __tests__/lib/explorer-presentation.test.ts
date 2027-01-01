/**
 * Strategy explorer presentation (UI revamp P3, study §19, Ruling 11).
 * Pins the two repairs: the node counter's honest framing (what the
 * subset is and how to see more), and the halo label drawer (stroke
 * before fill, at the stock placement right of the node).
 */
import {
  GRAPH_BACKGROUND,
  drawNodeLabelWithHalo,
  graphScopeText,
} from '@/lib/strategy/explorer-presentation';

describe('graphScopeText', () => {
  it('the resting view is named as the systems overview, with the way to see more', () => {
    const text = graphScopeText({
      renderedCount: 24,
      totalCount: 2071,
      systemCount: 24,
      focusedSystemLabel: null,
    });
    expect(text).toContain('Systems overview');
    expect(text).toContain('2071');
    expect(text).toContain('Open a system');
    expect(text).toContain('list view');
  });

  it('a focused view names the system and its neighborhood', () => {
    const text = graphScopeText({
      renderedCount: 312,
      totalCount: 2071,
      systemCount: 24,
      focusedSystemLabel: 'Cardiovascular',
    });
    expect(text).toBe('312 of 2071 nodes shown — Cardiovascular and its neighborhood');
  });
});

describe('drawNodeLabelWithHalo', () => {
  it('strokes the label with the canvas background before filling it', () => {
    const calls: Array<[string, ...unknown[]]> = [];
    const context = {
      font: '',
      textAlign: '',
      textBaseline: '',
      lineJoin: '',
      lineWidth: 0,
      strokeStyle: '',
      fillStyle: '',
      strokeText: (...args: unknown[]) => calls.push(['stroke', context.strokeStyle, ...args]),
      fillText: (...args: unknown[]) => calls.push(['fill', context.fillStyle, ...args]),
    } as unknown as CanvasRenderingContext2D;

    drawNodeLabelWithHalo(
      context,
      { x: 10, y: 20, size: 5, label: 'Pharmacology', color: '#333333' },
      {
        labelSize: 12,
        labelFont: 'Inter, sans-serif',
        labelWeight: '600',
        labelColor: { color: '#333333' },
      },
    );

    expect(calls.map((c) => c[0])).toEqual(['stroke', 'fill']);
    expect(calls[0][1]).toBe(GRAPH_BACKGROUND);
    // Placement mirrors Sigma's stock disc label: right of the node + 3.
    expect(calls[0].slice(2)).toEqual(['Pharmacology', 18, 24]);
    expect(calls[1].slice(2)).toEqual(['Pharmacology', 18, 24]);
  });

  it('draws nothing for an unlabeled node', () => {
    const context = {
      strokeText: () => { throw new Error('must not draw'); },
      fillText: () => { throw new Error('must not draw'); },
    } as unknown as CanvasRenderingContext2D;
    expect(() =>
      drawNodeLabelWithHalo(
        context,
        { x: 0, y: 0, size: 4, label: null, color: '#000' },
        { labelSize: 12, labelFont: 'Inter', labelWeight: '600', labelColor: {} },
      ),
    ).not.toThrow();
  });
});
