import { SYSTEM_NORMALIZE } from './curriculum/disease-reference';

/**
 * Read-layer taxonomy canonicalization for the question bank's subject and
 * system labels (UI revamp foundations, Dec 31 2026).
 *
 * The bank's stored labels drifted across scrape/classify passes: the same
 * subject appears under different casing ("Healthcare Delivery and Medical
 * Errors" twice in Create Test), different separators ("Hematology/Oncology"
 * vs "Hematology & Oncology"), and near-duplicate names ("Biostatistics" vs
 * "Biostatistics & Epidemiology"). The questions themselves are never touched
 * — this module only decides which LABEL the UI shows and, on the query path,
 * which stored spellings a chosen label must match.
 *
 * Two mechanisms, deliberately conservative:
 *  1. Mechanical keying — labels that differ only in case, whitespace, or
 *     separator dress ("/", "-", "&" vs "and") are the same label.
 *  2. Explicit alias maps — semantic merges attested in the repo (the
 *     classify pipeline's own maps and SYSTEM_NORMALIZE, the canonical system
 *     vocabulary already used by the disease reference). Nothing merges on a
 *     guess: an unmapped label keeps its stored spelling.
 *
 * Every expansion includes the input itself, so canonicalization can only
 * widen a query to same-bucket variants — it can never hide a question that
 * the raw label would have matched.
 */

export type TaxonomyKind = 'subject' | 'system';

/** Mechanical identity of a label: insensitive to case, spacing, separators. */
export function labelKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[/_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\.$/, '')
    .trim();
}

/**
 * Subject aliases, keyed by RAW stored spelling (attested in
 * scripts/classify-export.py's SUBJECT_NAME_MAP and the strategy route's
 * canonical targets). The canonical is the full discipline name the rest of
 * the app already uses (curriculum types, generator, analyzer maps).
 */
const SUBJECT_ALIASES: Record<string, string> = {
  'Biostatistics': 'Biostatistics & Epidemiology',
  'Epidemiology': 'Biostatistics & Epidemiology',
  'Epidemiology & Biostatistics': 'Biostatistics & Epidemiology',
  'Clinical Research': 'Biostatistics & Epidemiology',
  'Genetics/Epidemiology': 'Biostatistics & Epidemiology',
  'Hematology/Oncology': 'Hematology & Oncology',
  'Hematology-Oncology': 'Hematology & Oncology',
  'Hemato-Oncology': 'Hematology & Oncology',
};

const SUBJECT_KEY_TO_CANONICAL = new Map<string, string>();
const SUBJECT_CANONICAL_TO_RAW = new Map<string, string[]>();
for (const [raw, canonical] of Object.entries(SUBJECT_ALIASES)) {
  SUBJECT_KEY_TO_CANONICAL.set(labelKey(raw), canonical);
  const list = SUBJECT_CANONICAL_TO_RAW.get(canonical) ?? [];
  list.push(raw.trim());
  SUBJECT_CANONICAL_TO_RAW.set(canonical, list);
}
// A canonical maps to itself (so the canonical spelling groups with its
// variants) and always expands to itself as a stored spelling too.
for (const canonical of new Set(Object.values(SUBJECT_ALIASES))) {
  SUBJECT_KEY_TO_CANONICAL.set(labelKey(canonical), canonical);
  const list = SUBJECT_CANONICAL_TO_RAW.get(canonical) ?? [];
  if (!list.includes(canonical)) list.unshift(canonical);
  SUBJECT_CANONICAL_TO_RAW.set(canonical, list);
}

/**
 * System canonicalization reuses SYSTEM_NORMALIZE — the repo's pinned
 * canonical system vocabulary (lib/curriculum/disease-reference.ts, guarded
 * by __tests__/lib/assumptions-system-vocab.test.ts). Indexed by mechanical
 * key so stored casing/separator variants hit the same entries.
 */
const SYSTEM_KEY_TO_CANONICAL = new Map<string, string>();
const SYSTEM_CANONICAL_TO_RAW = new Map<string, string[]>();
for (const [raw, canonical] of Object.entries(SYSTEM_NORMALIZE)) {
  SYSTEM_KEY_TO_CANONICAL.set(labelKey(raw), canonical);
  const list = SYSTEM_CANONICAL_TO_RAW.get(canonical) ?? [];
  list.push(raw);
  SYSTEM_CANONICAL_TO_RAW.set(canonical, list);
}
for (const canonical of new Set(Object.values(SYSTEM_NORMALIZE))) {
  SYSTEM_KEY_TO_CANONICAL.set(labelKey(canonical), canonical);
  const list = SYSTEM_CANONICAL_TO_RAW.get(canonical) ?? [];
  if (!list.includes(canonical)) list.unshift(canonical);
  SYSTEM_CANONICAL_TO_RAW.set(canonical, list);
}

function canonicalFor(raw: string, kind: TaxonomyKind): string | null {
  const key = labelKey(raw);
  if (!key) return null;
  return kind === 'subject'
    ? SUBJECT_KEY_TO_CANONICAL.get(key) ?? null
    : SYSTEM_KEY_TO_CANONICAL.get(key) ?? null;
}

function tidy(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/** The canonical display label for a stored subject value. */
export function canonicalSubject(raw: string): string {
  return canonicalFor(raw, 'subject') ?? tidy(raw);
}

/** The canonical display label for a stored system value. */
export function canonicalSystemLabel(raw: string): string {
  return canonicalFor(raw, 'system') ?? tidy(raw);
}

export function canonicalLabel(raw: string, kind: TaxonomyKind): string {
  return kind === 'subject' ? canonicalSubject(raw) : canonicalSystemLabel(raw);
}

/**
 * Pick the display spelling among mechanical variants of one unmapped label:
 * prefer a mixed-case spelling (not ALL-CAPS, not all-lowercase), then the
 * longest, then lexicographic — deterministic for a given input set.
 */
function pickDisplay(variants: string[]): string {
  const scored = variants.map((v) => {
    const mixed = v !== v.toLowerCase() && v !== v.toUpperCase() ? 1 : 0;
    return { v, mixed };
  });
  scored.sort((a, b) =>
    b.mixed - a.mixed || b.v.length - a.v.length || a.v.localeCompare(b.v));
  return scored[0].v;
}

/**
 * Dedupe a raw label list into the canonical display list the UI renders:
 * mapped labels collapse to their canonical; unmapped labels collapse across
 * case/whitespace/separator variants. Sorted alphabetically.
 */
export function canonicalLabelList(values: Iterable<string>, kind: TaxonomyKind): string[] {
  const groups = new Map<string, { display: string | null; variants: string[] }>();
  for (const raw of values) {
    if (!raw || !raw.trim()) continue;
    const mapped = canonicalFor(raw, kind);
    const groupKey = mapped ? `mapped:${mapped}` : `key:${labelKey(raw)}`;
    const group = groups.get(groupKey) ?? { display: mapped, variants: [] };
    group.variants.push(tidy(raw));
    groups.set(groupKey, group);
  }
  const labels = [...groups.values()].map((g) => g.display ?? pickDisplay(g.variants));
  return labels.sort((a, b) => a.localeCompare(b));
}

/**
 * All stored spellings a (possibly canonical) label must match in a query:
 * the label itself, its canonical, and every attested raw variant of that
 * canonical. Always includes the input — expansion is a superset.
 */
export function expandLabel(label: string, kind: TaxonomyKind): string[] {
  const canonical = canonicalLabel(label, kind);
  const rawMap = kind === 'subject' ? SUBJECT_CANONICAL_TO_RAW : SYSTEM_CANONICAL_TO_RAW;
  const variants = rawMap.get(canonical) ?? [];
  return [...new Set([label, canonical, ...variants])];
}

export function expandSubject(label: string): string[] {
  return expandLabel(label, 'subject');
}

export function expandSystem(label: string): string[] {
  return expandLabel(label, 'system');
}

/** Expand a comma-joined multi-select param into the flat stored-spelling list. */
export function expandLabelParam(param: string, kind: TaxonomyKind): string[] {
  const out = new Set<string>();
  for (const token of param.split(',')) {
    const t = token.trim();
    if (!t) continue;
    for (const v of expandLabel(t, kind)) out.add(v);
  }
  return [...out];
}
