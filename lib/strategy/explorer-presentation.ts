/**
 * Strategy explorer presentation — UI revamp P3 (study §19, Ruling 11:
 * the graph stays; it gets repaired, not replaced).
 *
 * Label repair, three named parts:
 *
 *  1. Collision grid, pinned on. Sigma hides a label whose anchor cell
 *     is already claimed by a bigger node's label (labelDensity /
 *     labelGridCellSize). The values were previously whatever the
 *     library default happened to be; they are settings now, so the
 *     behavior is a decision, not an accident.
 *  2. A raised rendered-size threshold. A node's rendered size scales
 *     with the camera, so the threshold is a zoom tier: at the systems
 *     overview only hub-sized nodes carry labels; zooming in promotes
 *     the next tier. Labels fade by zoom instead of colliding at rest.
 *  3. A halo on every label (drawNodeLabelWithHalo). The capture showed
 *     "Pharmacology" partly hidden behind its node: the label text ran
 *     straight over marks and edges with nothing separating it. The
 *     halo strokes each glyph with the canvas background color before
 *     filling it, so a label crossing a node or an edge stays legible.
 *     The full label is always one click away regardless — the node
 *     reducer forces it for the selected node and the inspector prints
 *     it in full.
 */

export const LABEL_RENDERED_SIZE_THRESHOLD = 9;
export const LABEL_DENSITY = 1;
export const LABEL_GRID_CELL_SIZE = 100;

/** The explorer canvas background (StrategyGraphExplorer's stage). */
export const GRAPH_BACKGROUND = '#FAF9F7';

interface NodeLabelData {
  x: number;
  y: number;
  size: number;
  label: string | null;
  color: string;
}

interface NodeLabelSettings {
  labelSize: number;
  labelFont: string;
  labelWeight: string;
  labelColor: { color?: string };
}

/**
 * Sigma-compatible node label drawer (the `defaultDrawNodeLabel`
 * setting): same placement as the stock disc label — right of the
 * node, vertically centered — with a background-colored halo stroked
 * under the fill.
 */
export function drawNodeLabelWithHalo(
  context: CanvasRenderingContext2D,
  data: NodeLabelData,
  settings: NodeLabelSettings,
): void {
  if (!data.label) return;
  const size = settings.labelSize;
  context.font = `${settings.labelWeight} ${size}px ${settings.labelFont}`;
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  const x = data.x + data.size + 3;
  const y = data.y + size / 3;
  context.lineJoin = 'round';
  context.lineWidth = Math.max(2, size / 3);
  context.strokeStyle = GRAPH_BACKGROUND;
  context.strokeText(data.label, x, y);
  context.fillStyle = settings.labelColor.color ?? '#333333';
  context.fillText(data.label, x, y);
}

/**
 * The node counter, said honestly. "24 of 2071 nodes" read as if the
 * graph were broken or hiding content; in fact the resting view is the
 * systems overview and the rest of the graph lives inside the systems.
 * The caption names what the subset is and how to see more (open a
 * system, or browse the list view).
 */
export function graphScopeText(input: {
  renderedCount: number;
  totalCount: number;
  systemCount: number;
  focusedSystemLabel: string | null;
}): string {
  const { renderedCount, totalCount, systemCount, focusedSystemLabel } = input;
  if (focusedSystemLabel) {
    return `${renderedCount} of ${totalCount} nodes shown — ${focusedSystemLabel} and its neighborhood`;
  }
  return `Systems overview — ${systemCount} systems shown; the full graph holds ${totalCount} nodes. Open a system to explore its topics, or browse the list view.`;
}
