# DESIGN — the Ugent art-direction contract

This document is the contract every surface is built and reviewed against.
Tokens live in `app/globals.css`; this doc carries the rules the tokens
encode. If a design choice could serve any SaaS product unchanged, it needs
a domain reason or it goes.

**Identity: Clinical · Annotated · Calm.** A clinical study instrument
crossed with an annotated textbook — precise, warm, evidence-led,
unmistakably medical. Not a blue SaaS dashboard, not a cream lifestyle app,
not a cartoon tutor. Anchors (trace palette/type from these, never from a
trend board): a marked exam page · a First Aid spread · an anatomy plate ·
Clea's live tile · the Ugent U mark.

Ruled Jan 1, 2027 (Jim): margin-mark signature · Clinical Editorial type
voice · state-led Clea · docked Live · warm clinical paper · Clea's face
kept (treatment only) · rail-presence launcher.

## The three evidence classes (imagery)

Visual meaning comes from the product's own material, in this order:

1. **Evidence** — real bank figures, lab images, anatomy plates, Humana
   views. Never AI-generated, never color-shifted, captions state figure
   number + source.
2. **Clea presence** — one person, one crop logic, one color grade:
   4:5 live tile, 1:1 rail avatar, 16:10 landing proof frame. No arch mask
   as a default device. Waveforms only when driven by her real audio,
   otherwise a plain "Voice mode" label.
3. **Annotation** — examiner ticks, margin lines, highlighted phrases,
   figure callouts drawn from the question itself.

No generic scrubs stock, no decorative imagery that implies a capability
not being shown.

## Material — three levels, never a universal card (RC2)

| Level | Treatment | Reserved for |
|---|---|---|
| **L0 Canvas** | Warm paper `#F7F3EC`, no container, no shadow | Headings, ruled rows, stat bands, reading columns |
| **L1 Work surface** | `#FFFEFA`, radius 16px, ONE of: hairline `rgba(16,31,60,.10)` or the L1 soft shadow — never both | The active task: quiz answers, Clea, graph, flashcard |
| **L2 Floating** | Radius 20px, layered shadow `0 1px 2px rgba(31,36,55,.06), 0 16px 40px rgba(31,36,55,.14)` | Menus, dialogs, the Clea launcher, the live tile — things that truly float |

Concentric radius rule: inner radius = outer radius − padding, capped at
12px. Lists are rows, settings are ruled groups, stats are data bands —
a group earns a panel only when it is a task or it floats. No
card-inside-card. No decorative card whose removal changes no grouping
or action.

## Type — tension by planned contrast (RC3)

Two families + one numeric treatment. Nothing else ships.

- **Display — Newsreader** (serif, `--font-display`): identity, headlines,
  the wordmark. Landing 64/56 (−0.03em, 1.02–1.08); app 32/28
  (`--text-display` / `--text-display-sm`, −0.025em, 1.1). Italic is the
  annotation voice.
- **Work/reading — Inter** (`--font-sans`): section heads 20/600 −0.01em;
  UI body 15–16/1.5; reading 17–18/1.62 at 68–72ch (`--text-reading`).
- **Data — Inter tabular**: numerals 28–36 at 650 (`--text-stat`), always
  `tabular-nums`; microdata (IDs, dates, counts) 11–12px at +0.02em, muted
  (`--text-micro`). **No display face ever sets a number.** Fredoka is
  retired everywhere, wordmark included.
- Eyebrows: at most one per screen, 11px +0.08em muted — and deleted
  wherever the heading already says it. No screen carries more than four
  type sizes in its first viewport (landing hero: five).

## Color — one temperature, one rationed accent

Warm clinical paper ramp (Ruling 5): canvas `#F7F3EC` · surface `#FFFEFA`
· sunken `#F1EAE0` · ink `#101F3C` · body `#2B3442` · muted `#68707D`
(warmed toward ink) · hairline `rgba(16,31,60,.10)`. Every neutral belongs
to this one family; shadows are warm-tinted, never generic gray.

**Blue discipline (the accent budget).** `#0080FB` is the only interactive
accent, and full saturation is rationed: **one filled primary per viewport
region; ≤ ~5% of any viewport in full-saturation accent fill** outside
verdict states and Clea Live state. Everything else that used to spend
blue now uses the grammar:

- Selection = ink text + 2px accent underline (tabs) or a 6–8% accent tint
  (answer rows, chips).
- Persistent state (toggle on) = desaturated action `--color-action-desat`.
- Progress = ink fill; the accent appears only at the current point.
- Trend lines = ink; the accent dots the latest value.

Green/red/amber are verdict and risk only — never identity, never
decoration. Avatar initials use ink or accent tints only. The orange
`#F26B21` survives inside the U mark only; it is never interactive.

Status is never color-alone: every verdict pairs hue with a glyph and a
word, readable in grayscale.

## Spacing — rhythm by mode (RC4)

4pt base, three named rhythms:

- **Operate** — 12/16px inside groups, 24px between groups
  (`--spacing-op-group`), 32px between sections (`--spacing-op-section`).
- **Read** — 24px around the column (`--spacing-read-around`), 16px
  between stem elements, 8px between answer rows.
- **Persuade** — 64–96px between sections (`--spacing-persuade-section`),
  24–32px inside a proof object.

Grid: 24px desktop page margin, 16px phone; content max 1200px; reading
max 720px; right rail 320px where it earns its place. Every element
edge-locks to a column, panel edge, baseline, or manufactured sub-edge —
a floating pill that belongs to no edge is a defect. Dead-zone rule: no
>96px vertical run with no content, state, or action, unless it is a
deliberate hero pause with a named focal object.

## Icons — one governed set (§4.1)

One family: Heroicons outline, finished as the governed Ugent subset.

- 24×24 grid, **1.75px stroke** (optically 1.5px at 16px), round caps/joins.
- Sizes only: **16** inline metadata · **20** controls/tabs · **24**
  primary navigation / empty states. Never 18/22/28 ad hoc.
- `currentColor` only: ink default, muted secondary, accent only for
  active/primary, semantic only for status. No multicolor, no pastel
  tiles, no boxed icon badges.
- An icon ships only with a purpose sentence: it identifies a stable
  destination/object faster than text, or it encodes state beside the
  value it qualifies. Ambiguous or new actions stay text. Settings tabs
  carry no icons. Dashboard shortcut tiles carry no glyphs.
- Custom domain glyphs (same grid/stroke): margin note, figure/callout,
  body plate, flashcard edge, verdict check/cross. Each needs a tooltip /
  accessible name.
- The generic chat-bubble FAB is retired (Ruling 7): Clea access is her
  portrait/state tile in the rail with a name label; on phone a floating
  portrait may remain only if it docks and clears content safe areas.

## The signature — the examiner's margin mark (Ruling 1)

`MarginMark` (`components/ui/`): a 2px accent rule + tick that draws in
beside a verdict or a key sentence. **At most twice per surface.** It
appears only where something has been judged — a graded answer, Clea's
key point, a landed result. It is never a logo substitute, a divider, or
a loading device.

## Motion — a careful examiner (RC6, Emil-gated)

Fast, quiet, exact. Tokens: `--ease-out cubic-bezier(0.23,1,0.32,1)` ·
`--ease-in-out cubic-bezier(0.77,0,0.175,1)` · durations 100/120/140/240ms.
Transform and opacity only; nothing exceeds 300ms; no ease-in UI; press =
`scale(0.97)`; entrances from `scale(0.95–0.97)` + opacity, never
`scale(0)`; high-frequency actions (answer taps) get ≤100ms color/state
feedback and no travel. Reduced motion removes travel/scale and keeps
opacity/color.

| Moment | Spec |
|---|---|
| Button / row press | scale(.97), 120–140ms ease-out |
| Answer selection | ≤100ms background/ring change, no travel |
| Tab / segmented indicator | slide 200ms ease-in-out; content cross-fade 120ms |
| Clea panel / sheet open | from trigger, scale(.97)+opacity, 240ms ease-out; exit 180ms |
| Margin mark | rule scaleX 0→1 240ms ease-out origin-left; tick draws after; reduced = fade |
| Flashcard flip | 260ms rotateY + perspective, interruptible, no bounce |
| Skeleton → content | 160ms cross-fade; skeleton static under reduced motion |
| Graph node selection | 160ms ease-out ring/label; no layout animation |

## Will NOT do — enforceable refusals

- No stock gradients (purple→blue, gradient text/buttons/fills). The only
  permitted gradient is a readability scrim over real imagery.
- No glassmorphism — no frosted cards, no blur-as-decoration.
- No hero blobs, glow orbs, dot grids, blueprint backgrounds.
- No arch-masked stock portraits; no AI-generated people as evidence; no
  decorative waveform that is not the real audio signal.
- No icon-tile feature grids (pastel square → glyph → heading → sentence).
- No three-equal-cards as a default for features, stats, plans, or
  settings groups — equality must be earned by peer content.
- No eyebrow-above-every-heading; no centered-everything composition; no
  "hero → logos → features → testimonials → CTA" template order; no
  invented testimonials, counts, pass rates, or "trusted by" strips —
  every number is the product's real, checkable data or it is cut.
- No dark theme as a reskin (dark exists only inside immersive Live, if
  ever ruled). No second accent. No semantic-color decoration.
- No motion theater: no scroll-jacking, parallax, staggered card rain,
  hover levitation, pulsing dots, or count-up numbers on routine loads.
- No redesign-by-reskin: changing tokens on the same card stacks is the
  failure this contract exists to prevent. Composition and material
  change, or the work is not done.

## The gate — the masked-logo swap test

Every redesigned surface must pass: with the logo and wordmark covered, a
reviewer identifies "medical exam study" from evidence, annotation, or
anatomy — not from copy. If a screen could belong to a finance or language
app unchanged, it fails, whatever its test suite says. Packages verify
with fresh captures at 1440×900 and 390×844 plus a defect ledger; a build
or a test run is never visual verification.
