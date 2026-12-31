# DESIGN

Design system reference for `ugent-app`, extracted from `app/globals.css`. Source of truth is the CSS file — this doc explains the *why*, the CSS has the *values*.

## Origin

Navy + warm-neutral system from the 2026-03-25 UI simplification review, rebuilt as a token + primitive layer in the Dec 31, 2026 UI revamp foundations (rulings in the revamp element study): ink/action split, display/sans font roles, elevation over borders. Primitives live in `components/ui/`; later page work consumes them instead of hand-rolling.

## Color tokens

**Rule: one interactive accent.** The action blue is the only color that means "pressable" — primary buttons, links, focus rings, selected/active states. Ink (the navy) is text, never a button fill. Orange survives only as the logo's signature dot; it is not an interactive color.

| Token | Value | Use |
|---|---|---|
| `--color-action` | `#0080FB` | The interactive accent — primary buttons, links, focus, active |
| `--color-action-strong` | `#0073E6` | Action hover |
| `--color-action-deep` | `#0062C4` | Action pressed / accent text on tint |
| `--color-action-tint` | `#E7F2FF` | Selected fills, chips |
| `--color-action-soft` | `#F2F8FF` | Row/control hover wash |
| `--color-ink` | `#11224E` | Headings, primary text |
| `--color-ink-strong` | `#0A1636` | Emphasis ink |
| `--color-ink-soft` | `#3B4A75` | Secondary ink |
| `--color-accent-500` | `#F26B21` | Brand signature ONLY (the logo dot) — never interactive |
| `--color-text-muted` | `#6B6B6B` | Secondary text |
| `--color-text-subtle` | `#9A9893` | Tertiary text, inactive icons |
| `--color-text-faint` | `#B8B6B1` | Large decorative glyphs only — never text |
| `--color-danger` | `#C2321F` | Destructive actions (`--color-danger-tint` `#FDECEA` fill) |
| `--color-emerald-500` / `--color-rose-500` / `--color-amber-500` | — | Status hues, always paired with their `-50` tint |
| `--color-neutral-*` | warm-tilted | Surfaces and hairlines (200 `#E7E5E1`, 100 `#F6F5F2`) |
| `--color-background-primary` | `#FFFFFF` | Cards, surfaces |
| `--color-background-secondary` | `#F5F7FA` | App ground — soft navy-tinted neutral |

Status is never color-alone: correct/incorrect and success/failure always pair the hue with an icon or label.

## Type

Two font roles, both loaded via `next/font` in `app/layout.tsx`:

- **Display** — Fredoka (`--font-display`, `font-display` class): identity only. Page titles (h1/h2), stat numerals, plan names, the wordmark. Never body copy, never question stems.
- **Sans** — Inter (`--font-sans`): everything else — UI text, body, and all reading text including stems.

| Role token | Size / leading | Use |
|---|---|---|
| `--text-eyebrow` | 11px / 1.2, +0.08em, 700 | All-caps section eyebrows |
| `--text-caption` | 13px / 1.45 | Meta, captions, secondary lines |
| `--text-ui` | 14px / 1.45 | Compact UI and data lists |
| `--text-body` | 16px / 1.55 | UI body |
| `--text-reading` | 18px / 1.6 | Question stems, long reads |
| `--text-stat` | 36px / 1.05, display face | Dashboard numerals (tabular-nums) |

Heading defaults (global, overridable): `h1` = 24px display/600 ink, `h2` = 20px display/600 ink, `h3` = 16px sans/600. Legacy `--font-size-*` vars remain for component classes.

## Spacing / radii / elevation / motion

Spacing is Tailwind's 4pt base (`--spacing`); named steps: `--spacing-card` 24px, `--spacing-card-compact` 20px.

| Radius | Value | Use |
|---|---|---|
| `--radius-sm/md/lg` | 6 / 10 / 12px | Small controls, chips, inputs |
| `--radius-xl` | 16px | Media, figure slots |
| `--radius-2xl` | 20px | Cards |
| `--radius-pill` | 9999px | Buttons, chips, toggles |

Elevation separates surfaces — cards carry **no border**: `--shadow-card` (resting), `--shadow-raised` (sheets, raised panels), `--shadow-float` (menus, the Clea panel). All navy-tinted, large blur, low alpha.

Motion: `--ease-out` `cubic-bezier(0.23, 1, 0.32, 1)` for entrances/interactions (never ease-in on UI), `--duration-press` 140ms, `--duration-panel` 240ms, nothing over 300ms. Press feedback is `scale(0.97)` (`.pressable`, `.btn-*`). Animate transform/opacity only — no layout animation. `prefers-reduced-motion` collapses pulses and scales (see the reduced-motion block in globals.css).

## Component vocabulary

CSS classes (globals.css) and the React primitives in `components/ui/` share one spec — the classes carry the visuals, the components carry behavior:

| Primitive | Role |
|---|---|
| `.btn-primary` / `Button` | Action-blue pill, 44px min-height; hover/active/disabled/loading states |
| `.btn-secondary` / `Button variant="secondary"` | Neutral-surface pill, ink text |
| `.btn-danger` / `Button variant="danger"` | Danger-tint pill, danger text — destructive only |
| `.btn-ghost` / `Button variant="ghost"` | Action text, tint on hover |
| `.card` | White surface, radius-2xl, shadow-card, 24px padding |
| `.stat-card` / `StatBlock` | Stat surface, 20px padding; StatBlock adds value/label/delta/sparkline grammar |
| `Figure` | Image with reserved aspect slot, loading skeleton, designed "Figure unavailable" failure tile, caption line |
| `Row` | List/table row: identity left, value + chip right, hairline divider |
| `Tabs` / `Toggle` / `Chip` | Accent-underline tabs; iOS-measure switch; value/status chips |
| `*Skeleton` | Loading shapes that mirror the content they replace (stat, rows, chart, quiz) |
| `Sparkline` | Word-sized trend for the StatBlock sparkline slot; fixed 0–100 domain (percents are never rescaled), last point dotted |
| `RankedBarList` (`components/dashboard/`) | Ranked accuracy bars for Current focus + Analytics coverage; labels never truncate; bar color encodes one tone (action / warning) |

Dashboard and Analytics share their presentation math in `lib/performance.ts` (chronological trend with real dates, canonical-label grouping, the accuracy hero) so the two pages cannot present the same history two ways. The dashboard hero stat is the accuracy trend (Ruling 6): overall accuracy numeral + recent-test sparkline + delta vs earlier history.

## Clea orb

`.clea-orb-*` classes (`app/globals.css`) are a self-contained animated placeholder avatar — radial-gradient sphere with blurred "current" blobs, a spinning ribbon highlight, and a breathing/glow animation loop. All colors in the orb derive from the primary blue scale plus white/slate, no new hues introduced. Respects `prefers-reduced-motion` by collapsing all animations to a single gentle opacity pulse.

Don't add new orb variants with different color families — if a new avatar state is needed, adjust opacity/blur/scale on the existing gradient stops, not new colors.

## Taxonomy (read layer)

Subject/system/disease labels are canonicalized at the read layer (`lib/taxonomy.ts`, `normalizeDiseaseName` in `lib/curriculum/disease-reference.ts`) — the bank's stored spellings drifted (casing, separators, abbreviation vs expansion), so the UI shows one label per concept and the query path expands a chosen label back to every stored spelling. Question content and keys are never rewritten. Clinically distinct names (Bipolar I vs II) are never merged.

## Adding to this system

Before adding a new color, radius, or component class: check this table and `components/ui/` first. A new `@theme` token needs a reason beyond "this one component wants a slightly different shade" — reuse an existing token unless there's a real semantic gap.
