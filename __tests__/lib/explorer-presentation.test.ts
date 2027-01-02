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
  labelBoxFor,
  planLabelPlacements,
  type LabelPlacementNode,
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
    // Colon separator per the video-rules fix (audit V2, Rule 31: no em
    // dashes in product copy).
    expect(text).toBe('312 of 2071 nodes shown: Cardiovascular and its neighborhood');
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

  it('honors the planned placement: left mirrors the anchor, below/above center on the node', () => {
    const draws: Array<{ align: string; args: unknown[] }> = [];
    const makeContext = () => {
      const context = {
        font: '',
        textAlign: '',
        textBaseline: '',
        lineJoin: '',
        lineWidth: 0,
        strokeStyle: '',
        fillStyle: '',
        strokeText: (...args: unknown[]) => draws.push({ align: context.textAlign, args }),
        fillText: () => {},
      };
      return context as unknown as CanvasRenderingContext2D;
    };
    const settings = {
      labelSize: 12,
      labelFont: 'Inter, sans-serif',
      labelWeight: '600',
      labelColor: { color: '#333333' },
    };
    const node = { x: 100, y: 50, size: 10, label: 'Renal', color: '#333333' };

    drawNodeLabelWithHalo(makeContext(), { ...node, labelPlacement: 'left' }, settings);
    drawNodeLabelWithHalo(makeContext(), { ...node, labelPlacement: 'below' }, settings);
    drawNodeLabelWithHalo(makeContext(), { ...node, labelPlacement: 'above' }, settings);

    expect(draws[0]).toEqual({ align: 'right', args: ['Renal', 87, 54] });
    expect(draws[1]).toEqual({ align: 'center', args: ['Renal', 100, 69] });
    expect(draws[2]).toEqual({ align: 'center', args: ['Renal', 100, 31] });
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

describe('planLabelPlacements', () => {
  const bounds = { width: 958, height: 789 };
  const node = (partial: Partial<LabelPlacementNode> & { id: string }): LabelPlacementNode => ({
    cx: 100,
    cy: 100,
    r: 10,
    labelWidth: 60,
    labelHeight: 12,
    ...partial,
  });

  it('keeps the stock right placement when it is clear', () => {
    const placements = planLabelPlacements([node({ id: 'a' })], bounds);
    expect(placements.get('a')).toBe('right');
  });

  it('moves a label left when a neighboring disc blocks the right', () => {
    const placements = planLabelPlacements(
      [node({ id: 'a', labelWidth: 80 }), node({ id: 'blocker', cx: 150, cy: 100, r: 15 })],
      bounds,
    );
    expect(placements.get('a')).toBe('left');
  });

  it('moves a label off the canvas edge', () => {
    const placements = planLabelPlacements(
      [node({ id: 'edge', cx: 930, cy: 100, r: 10, labelWidth: 80 })],
      bounds,
    );
    expect(placements.get('edge')).toBe('left');
    const box = labelBoxFor('left', node({ id: 'edge', cx: 930, cy: 100, r: 10, labelWidth: 80 }));
    expect(box.x1).toBeLessThanOrEqual(bounds.width);
    expect(box.x0).toBeGreaterThanOrEqual(0);
  });

  it('falls back to the stock right placement when every side is blocked', () => {
    const placements = planLabelPlacements(
      [
        node({ id: 'a', labelWidth: 40 }),
        node({ id: 'r', cx: 145, cy: 100, r: 12 }),
        node({ id: 'l', cx: 55, cy: 100, r: 12 }),
        node({ id: 'b', cx: 100, cy: 132, r: 12 }),
        node({ id: 't', cx: 100, cy: 68, r: 12 }),
      ],
      bounds,
    );
    expect(placements.get('a')).toBe('right');
  });

  /**
   * The real systems-overview geometry, measured from a local render
   * of the production payload (canvas 958×789, label height 12): disc
   * centers/radii recovered from the rendered pixels, label widths
   * from the drawn label boxes. This is the framing in which the
   * Jan 1 re-verification found "Male Reproductive" crossing the
   * Musculoskeletal disc, "Pharmacology" crossing Neurology's,
   * "Gastrointestinal" crossing Psychiatry's, and "Female
   * Reproductive" running off the right edge. (ENT's radius is
   * restored from its scaled node size — in the pre-fix render its
   * disc was partly covered by the scope caption, which the same PR
   * moves off the canvas.)
   */
  const OVERVIEW: LabelPlacementNode[] = [
    ['Neurology', 496, 373, 31.5, 63],
    ['Cardiovascular', 564, 299, 28.3, 90],
    ['Pharmacology', 370, 386, 26.6, 86],
    ['Gastrointestinal', 607, 462, 25.1, 93],
    ['Hematology & Oncology', 466, 218, 24.7, 146],
    ['Respiratory', 400, 522, 24.3, 70],
    ['Immunology', 677, 327, 22.3, 73],
    ['Endocrine', 314, 281, 22.1, 60],
    ['Renal', 568, 578, 21.6, 33],
    ['Pediatrics', 582, 163, 21.4, 60],
    ['Infectious Disease', 275, 477, 21.3, 110],
    ['Psychiatry', 737, 450, 20.0, 62],
    ['Musculoskeletal', 362, 144, 18.9, 97],
    ['Dermatology', 434, 646, 18.3, 78],
    ['Genetics', 730, 209, 18.2, 53],
    ['Reproductive', 197, 336, 17.5, 81],
    ['Biostatistics & Epidemiology', 694, 613, 17.1, 169],
    ['Biochemistry', 507, 54, 15.9, 78],
    ['Social Sciences', 260, 610, 13.7, 94],
    ['Female Reproductive', 836, 359, 13.6, 128],
    ['Male Reproductive', 223, 149, 13.2, 113],
    ['Ophthalmology', 542, 734, 12.6, 91],
    ['ENT', 707, 77, 12.4, 25],
    ['Other', 121, 459, 9.0, 34],
  ].map(([id, cx, cy, r, labelWidth]) => ({
    id: id as string,
    cx: cx as number,
    cy: cy as number,
    r: r as number,
    labelWidth: labelWidth as number,
    labelHeight: 12,
  }));

  function boxHitsDisc(
    box: { x0: number; x1: number; y0: number; y1: number },
    n: LabelPlacementNode,
  ): boolean {
    const nx = Math.max(box.x0, Math.min(n.cx, box.x1));
    const ny = Math.max(box.y0, Math.min(n.cy, box.y1));
    return Math.hypot(n.cx - nx, n.cy - ny) < n.r - 1;
  }

  it('places every real overview label clear of every disc, label, and edge', () => {
    const placements = planLabelPlacements(OVERVIEW, bounds);
    const boxes = new Map(
      OVERVIEW.map((n) => [n.id, labelBoxFor(placements.get(n.id)!, n)]),
    );
    for (const n of OVERVIEW) {
      const box = boxes.get(n.id)!;
      expect({ id: n.id, inBounds: box.x0 >= 0 && box.y0 >= 0 && box.x1 <= bounds.width && box.y1 <= bounds.height }).toEqual({ id: n.id, inBounds: true });
      for (const other of OVERVIEW) {
        if (other.id === n.id) continue;
        expect({ pair: `${n.id}×${other.id}`, hit: boxHitsDisc(box, other) }).toEqual({ pair: `${n.id}×${other.id}`, hit: false });
        const otherBox = boxes.get(other.id)!;
        const overlap =
          box.x0 - 2 < otherBox.x1 && otherBox.x0 - 2 < box.x1 && box.y0 - 2 < otherBox.y1 && otherBox.y0 - 2 < box.y1;
        expect({ pair: `${n.id}~${other.id}`, overlap }).toEqual({ pair: `${n.id}~${other.id}`, overlap: false });
      }
    }
    // The four labels the re-verification named are placed, not clipped:
    // their stock-right boxes all conflicted in the measured geometry.
    for (const id of ['Male Reproductive', 'Pharmacology', 'Gastrointestinal', 'Female Reproductive']) {
      expect(placements.get(id)).not.toBe('right');
    }
  });
});
