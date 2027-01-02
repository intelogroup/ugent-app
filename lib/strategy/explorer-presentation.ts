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
 *  4. A placement pass (planLabelPlacements, added by the leftover
 *     fix). The Jan 1 re-verification measured what the halo alone
 *     could not fix: labels whose stock right-of-node box ran into a
 *     neighboring disc or off the canvas edge. Each label now takes
 *     the first side — right, left, below, above — whose box is clear
 *     of every disc, every placed label, and the canvas bounds.
 */

export const LABEL_RENDERED_SIZE_THRESHOLD = 9;
export const LABEL_DENSITY = 1;
export const LABEL_GRID_CELL_SIZE = 100;

/** The explorer canvas background (StrategyGraphExplorer's stage). */
export const GRAPH_BACKGROUND = '#F7F3EC';

interface NodeLabelData {
  x: number;
  y: number;
  size: number;
  label: string | null;
  color: string;
  /** Chosen by planLabelPlacements in the explorer; absent = stock right. */
  labelPlacement?: LabelPlacement;
}

interface NodeLabelSettings {
  labelSize: number;
  labelFont: string;
  labelWeight: string;
  labelColor: { color?: string };
}

/** Gap between a node's disc edge and its label, in px (Sigma's stock 3). */
export const LABEL_GAP = 3;

/**
 * Sigma-compatible node label drawer (the `defaultDrawNodeLabel`
 * setting): the label sits at the node's planned placement (stock
 * right of the node unless planLabelPlacements moved it), with a
 * background-colored halo stroked under the fill. The halo keeps a
 * label legible where it crosses edges; the placement pass is what
 * keeps it from crossing discs and other labels in the first place.
 */
/**
 * Hover-canvas drawer for the SELECTED node (Sigma setting
 * `defaultDrawNodeHover`). Sigma re-draws a highlighted node's label on
 * the hover canvas; with the stock drawer that produced a second,
 * offset copy of the label under the caption — the faint "ghost label"
 * flagged in the deslop audit (SS6.06). This drawer paints ONLY the
 * caption background (surface fill, hairline edge) behind the label the
 * label canvas already drew with drawNodeLabelWithHalo — one label,
 * one caption box.
 */
export function drawNodeHoverBackground(
  context: CanvasRenderingContext2D,
  data: NodeLabelData,
  settings: NodeLabelSettings,
): void {
  if (!data.label) return;
  const size = settings.labelSize;
  context.font = `${settings.labelWeight} ${size}px ${settings.labelFont}`;
  const width = context.measureText(data.label).width;
  const placement = data.labelPlacement ?? 'right';
  let x: number;
  let y: number;
  switch (placement) {
    case 'left':
      x = data.x - data.size - LABEL_GAP - width;
      y = data.y + size / 3;
      break;
    case 'below':
      x = data.x - width / 2;
      y = data.y + data.size + LABEL_GAP + size / 2;
      break;
    case 'above':
      x = data.x - width / 2;
      y = data.y - data.size - LABEL_GAP - size / 2;
      break;
    default:
      x = data.x + data.size + LABEL_GAP;
      y = data.y + size / 3;
  }
  const padX = 6;
  const padY = 4;
  context.beginPath();
  context.roundRect(x - padX, y - size / 2 - padY, width + padX * 2, size + padY * 2, 6);
  context.fillStyle = '#FFFEFA';
  context.fill();
  context.strokeStyle = 'rgba(16, 31, 60, 0.10)';
  context.lineWidth = 1;
  context.stroke();
}

export function drawNodeLabelWithHalo(
  context: CanvasRenderingContext2D,
  data: NodeLabelData,
  settings: NodeLabelSettings,
): void {
  if (!data.label) return;
  const size = settings.labelSize;
  context.font = `${settings.labelWeight} ${size}px ${settings.labelFont}`;
  context.textBaseline = 'middle';
  const placement = data.labelPlacement ?? 'right';
  let x: number;
  let y: number;
  switch (placement) {
    case 'left':
      context.textAlign = 'right';
      x = data.x - data.size - LABEL_GAP;
      y = data.y + size / 3;
      break;
    case 'below':
      context.textAlign = 'center';
      x = data.x;
      y = data.y + data.size + LABEL_GAP + size / 2;
      break;
    case 'above':
      context.textAlign = 'center';
      x = data.x;
      y = data.y - data.size - LABEL_GAP - size / 2;
      break;
    default:
      context.textAlign = 'left';
      x = data.x + data.size + LABEL_GAP;
      y = data.y + size / 3;
  }
  context.lineJoin = 'round';
  context.lineWidth = Math.max(2, size / 3);
  context.strokeStyle = GRAPH_BACKGROUND;
  context.strokeText(data.label, x, y);
  context.fillStyle = settings.labelColor.color ?? '#333333';
  context.fillText(data.label, x, y);
}

/**
 * Label placement planning — the declutter pass the P3 repair lacked.
 *
 * Why P3's settings were not enough (measured on the real graph, Jan 1
 * re-verification + a pixel-level local render): Sigma draws every
 * label to the RIGHT of its node. A label is painted on the top
 * canvas, so a disc never covers it — but the label's own box can run
 * INTO a neighboring disc, where the halo notches the disc and the
 * glyphs straddle two backgrounds ("Male Reproductive" lost its final
 * "e" into the Musculoskeletal disc; "Pharmacology" crossed 17.8px
 * into Neurology's disc; "Gastrointestinal" crossed Psychiatry's).
 * Long right-edge labels also ran off the canvas entirely ("Female
 * Reproductive" clipped by 24px). No grid setting fixes geometry:
 * the label has to go somewhere else.
 *
 * The planner runs in screen space at the framing Sigma settles into,
 * biggest nodes first (Sigma's own label priority). Each label takes
 * the first placement — right, left, below, above — whose box:
 *   - stays inside the canvas,
 *   - does not intersect any node's disc (its own excluded),
 *   - does not intersect any already-placed label box (halo-padded).
 * A label with no clean placement keeps the stock right placement,
 * where the halo carries it — the pre-existing behavior, never worse.
 * Zooming in only separates nodes further (positions scale with the
 * camera ratio, sizes with its square root), so a plan made at the
 * fitted framing stays valid as the user zooms.
 */
export type LabelPlacement = 'right' | 'left' | 'below' | 'above';

export interface LabelPlacementNode {
  id: string;
  /** Screen-space disc center and radius (Sigma's scaled size). */
  cx: number;
  cy: number;
  r: number;
  labelWidth: number;
  labelHeight: number;
}

export interface LabelBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** The box a placement would occupy — the exact mirror of the drawer. */
export function labelBoxFor(
  placement: LabelPlacement,
  node: LabelPlacementNode,
): LabelBox {
  const { cx, cy, r, labelWidth: w, labelHeight: h } = node;
  switch (placement) {
    case 'left': {
      const x1 = cx - r - LABEL_GAP;
      const y = cy + h / 3;
      return { x0: x1 - w, x1, y0: y - h / 2, y1: y + h / 2 };
    }
    case 'below': {
      const y0 = cy + r + LABEL_GAP;
      return { x0: cx - w / 2, x1: cx + w / 2, y0, y1: y0 + h };
    }
    case 'above': {
      const y1 = cy - r - LABEL_GAP;
      return { x0: cx - w / 2, x1: cx + w / 2, y0: y1 - h, y1 };
    }
    default: {
      const x0 = cx + r + LABEL_GAP;
      const y = cy + h / 3;
      return { x0, x1: x0 + w, y0: y - h / 2, y1: y + h / 2 };
    }
  }
}

function boxHitsDisc(box: LabelBox, cx: number, cy: number, r: number): boolean {
  const nx = Math.max(box.x0, Math.min(cx, box.x1));
  const ny = Math.max(box.y0, Math.min(cy, box.y1));
  const dist = Math.hypot(cx - nx, cy - ny);
  return dist < r - 1; // 1px tolerance, matching the verification harness
}

function boxesOverlap(a: LabelBox, b: LabelBox, pad: number): boolean {
  return a.x0 - pad < b.x1 && b.x0 - pad < a.x1 && a.y0 - pad < b.y1 && b.y0 - pad < a.y1;
}

const PLACEMENT_PREFERENCE: LabelPlacement[] = ['right', 'left', 'below', 'above'];
/** Halo half-width: two placed boxes closer than this can erase glyphs. */
const HALO_PAD = 2;

export function planLabelPlacements(
  nodes: LabelPlacementNode[],
  bounds: { width: number; height: number },
): Map<string, LabelPlacement> {
  const placements = new Map<string, LabelPlacement>();
  const placedBoxes: LabelBox[] = [];
  const ordered = [...nodes].sort((a, b) => b.r - a.r);
  for (const node of ordered) {
    let chosen: LabelPlacement = 'right';
    let chosenBox = labelBoxFor('right', node);
    for (const candidate of PLACEMENT_PREFERENCE) {
      const box = labelBoxFor(candidate, node);
      if (box.x0 < 0 || box.y0 < 0 || box.x1 > bounds.width || box.y1 > bounds.height) continue;
      if (nodes.some((other) => other.id !== node.id && boxHitsDisc(box, other.cx, other.cy, other.r))) continue;
      if (placedBoxes.some((placed) => boxesOverlap(box, placed, HALO_PAD))) continue;
      chosen = candidate;
      chosenBox = box;
      break;
    }
    placements.set(node.id, chosen);
    placedBoxes.push(chosenBox);
  }
  return placements;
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
