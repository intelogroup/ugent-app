# Ugent — Production Readiness Spec (Dec 30, 2026)

**Purpose.** Everything that must change in `intelogroup/ugent-app` to go from
"working study app" to "sellable product": a restored backend, the FlashHead
avatar integrated, a decided conversation stack, a payment lifecycle built from
scratch, and usage metering. Items are in **dependency order** — each item
assumes the ones above it are done.

**Sources.** Code audit of `main` @ `a1ed6e82` (Dec 30, 2026,
`~/workspace/ugent-readiness/READINESS.md` locally; findings summarised inline)
and the measured avatar-stack record (`SCORECARD.md`, Dec 29–30, 2026 —
all GPU/TTS numbers below were measured on rented pods, not vendor claims).

**Legend — read this before treating anything here as decided:**

- **RULING** — Jim decided this on Dec 30, 2026.
- **MEASURED** — verified by the code audit or by a timed test run.
- **PROPOSED** — a working proposal awaiting Jim's word. **Not decided.**
  Nothing marked PROPOSED may be built as if it were a ruling.

---

## Item 1 — Restore the Supabase project (step zero)

- **Status today (MEASURED):** the Supabase project was paused Dec 18, 2026
  for inactivity. Auth, the `questions` bank, `quiz_attempts`,
  `quiz_live_activity`, `clea_chats`, and `curriculum_progress` all read from
  it. Deployed as-is, sign-in and every study feature fail; only static pages
  and the external AI/TTS API paths would work.
- **Change:** restore the project from the Supabase dashboard; run the
  existing migrations state as-is (no schema change in this item); add
  `SUPABASE_SERVICE_ROLE_KEY` to `.env.example` (code already uses it in the
  quiz-data and user-count routes; it is undocumented today).
- **Acceptance criteria:**
  - A new user can sign up, verify email, log in, and complete a quiz whose
    attempt lands in `quiz_attempts` — end to end, in production config.
  - CI e2e (`.github/workflows/ci.yml`, which runs against the real project)
    passes with secrets set.
  - `.env.example` lists every env var the code reads, including
    `SUPABASE_SERVICE_ROLE_KEY`.

## Item 2 — Retire Wav2Lip; integrate FlashHead Lite as the live face

- **Status today (MEASURED):** the app's lip-sync is an external Wav2Lip
  server (`components/FloatingAvatar.tsx`, `NEXT_PUBLIC_WAV2LIP_WS_URL`,
  dev default `ws://localhost:8765`). The server is not in this repo and has
  no production hosting; in prod the face falls back to voice-only.
  `flashhead` has **0 hits** in the repo — FlashHead exists only in the test
  rig and in PR #4's decision doc.
- **Decision (RULING, Jim, Dec 30):** FlashHead is the face. The 5090 is the
  production card. Wav2Lip is retired, not kept as a fallback.
- **Measured production facts (MEASURED, Dec 30, Secure Cloud pods):**
  - RTX 5090 ($1.39/hr Secure): **verified ceiling 4 concurrent live
    streams/card**; aggregate ~123 fps; steady chunk ≤0.860 s p95 at N=4
    (budget 0.96 s); ~6.2 GB VRAM per stream. Face cost at ceiling:
    **~$0.35/student-hour**.
  - RTX 4090 ($0.89/hr Secure): verified ceiling 3 streams, ~106 fps,
    **~$0.30/student-hour** — the cheapest seat measured. A mixed fleet is
    the profit-max variant; the 5090 plan stands per the ruling above
    (fewer pods to run; only card where FlashHead Pro runs real-time).
  - Cold start is the shape constraint: process start → first frame
    **≈176 s cold / ≈45 s warm-cache** (torch.compile dominates). Therefore:
    **persistent warm server processes, scheduled for peak windows** —
    never per-request cold starts, never always-on at launch scale.
  - Lip-sync: a constant +2-frame (+80 ms) mouth lag was measured and a
    conditioning-advance patch (`LIPSYNC_AUDIO_ADVANCE_FRAMES`) verified in
    the test rig; final perceptual review traced the large perceived offset
    to the playback chain (Bluetooth + embedded player), so **no corrective
    constant ships by default**; the sync harness stays as a regression
    check.
  - License flag: FlashHead Lite's DiT weights are Apache-2.0, but the LTX
    VAE it uses is **Open-RAIL-M** (use-restricted). The Pro chain is fully
    Apache-2.0. Counsel review of the Lite VAE terms is an acceptance item
    below, not a footnote.
- **Change:**
  - Build a FlashHead serving service (outside this repo or in a `services/`
    dir — implementer's choice, one owner): persistent warm FlashHead Lite
    processes on RunPod Secure RTX 5090 pods, 4 streams per pod, session
    pinning, pod spin-up/teardown around peak windows, health checks.
  - Replace the Wav2Lip WebSocket contract in `FloatingAvatar.tsx` with the
    FlashHead stream contract; remove `NEXT_PUBLIC_WAV2LIP_WS_URL`,
    `WAV2LIP_HTTP_URL`, `app/api/lipsync-tts/route.ts`, and the Wav2Lip
    fallback paths once the new path is live.
  - Audio-in contract stays as today (TTS audio drives the face); the face
    service consumes the same audio the student hears.
- **Acceptance criteria:**
  - 4 simultaneous live avatar sessions on one 5090 pod each sustain chunk
    p95 ≤ 0.96 s for ≥10 minutes (the measured ceiling, reproduced in the
    production service).
  - Session start against an already-warm pod: first frame ≤ 1 s after
    first audio (pipelined text→first-frame measured ≈0.85 s in the rig).
  - No code path in the app references Wav2Lip after cutover.
  - License posture for the LTX VAE (Open-RAIL-M) reviewed and recorded in
    the PR that ships this item; if it fails review, the fallback is the
    FlashHead Pro chain (fully Apache-2.0, real-time on 5090 only).

## Item 3 — Conversation stack: ASR, autocorrection, TTS

- **Tutor character (RULING, Jim, Dec 30):** Clea is a **concise, precise,
  fact-giving tutor — not a babysitter, not a companion.** Voice quality
  target is "good enough," explicitly **not** the full expressive tier.
- **ASR (RULING):** self-hosted **Cohere Transcribe 2** (2B, Apache 2.0 —
  the best open-weight ASR on the public leaderboard as of Dec 2026,
  ~4.39% English WER; Nano 450M variant available for cheaper serving).
  Self-hosting is chosen because its marginal cost per student-hour is
  ~zero and flat with scale, unlike a per-hour API toll.
  - The app already contains an ASR-correction layer
    (`lib/asr-correct.ts` + `lib/asr-dictionary.json`, built for the
    Whisper path) — this item keeps and extends that pattern; it does not
    start from zero.
  - **Autocorrection is mandatory (RULING):** raw ASR output never goes
    straight through. A domain correction layer (medical vocabulary,
    drug names, anatomy terms) plus the reasoning model's conversational
    context must be able to recover garbled terms before anything is
    graded or logged. (This mirrors how the current Whisper route is
    already treated.)
  - Replace `app/api/whisper-transcribe/route.ts` (OpenAI Whisper API)
    with the self-hosted Cohere service behind the same route contract.
- **TTS (RULING):** **ElevenLabs, fast tier** (Flash/Turbo class,
  **$0.04 per 1k characters**, ~75–100 ms first byte). At ~27k tutor
  characters per student-hour that is **~$1.08/student-hour** — the voice
  is the largest single conversation cost and the reason the fast tier,
  not the expressive tier, is the default.
  - **Out of scope (RULING):** ElevenLabs full expressive tier (v4 class,
    $0.08/1k chars, ~$2.16/student-hour). Do not build Clea on it.
  - The app already calls ElevenLabs in prod (`app/api/elevenlabs-tts`,
    `app/api/tts-audio` fallback) — this item pins the model tier and
    removes the dev-only Kokoro/Piper paths from the production route.
- **Expression on the face: PARKED (RULING, Jim, Dec 30).** FlashHead has
  no emotion/expression input — expression follows audio prosody only.
  Measured Dec 30 (`expression/RESULTS.md`): a smiling reference photo
  leaks a **mouth-only** smile (+33% mean corner-raise, eyes unchanged —
  no Duchenne component); real laughter audio produces smile **pulses**
  inside bursts, falling back to neutral between them. **Jim's verdict
  after watching the renders: "it doesn't work."** Do not fine-tune
  FlashHead for expression and do not build an emotion layer; revisit
  only on Jim's word. The warm/serious/encouraging reference-photo set
  may be used as a static per-session choice, nothing more.
- **Acceptance criteria:**
  - Spoken-answer test set (Step 2-style answers dense in drug/anatomy
    terms) transcribed by the self-hosted ASR + correction layer scores
    at or better than the current Whisper route on meaning-changing
    words; raw-vs-corrected transcripts are both logged for audit.
  - TTS route in production config resolves to the ElevenLabs fast tier
    only; a config read of the deployed env shows no expressive-tier
    model id.
  - Per-student-hour voice cost, measured from ElevenLabs usage over a
    live tutored block, is within 20% of the ~$1.08 fast-tier estimate.

## Item 4 — Harness: OpenAI-format tools, deterministic grading

- **Ruling (Jim, Dec 30):** the harness is built on the **OpenAI SDK /
  OpenAI-compatible tool format**. DeepSeek and OpenAI are interchangeable
  by config (base URL + key). **Explicitly not** Gemini or Claude SDK
  shapes in the core.
- **Change:**
  - Define the tutor tools **once**, in OpenAI tool format:
    `get_question`, `check_answer`, `log_result` (extensible, but these
    three are the v1 contract).
  - **Grading is deterministic code (RULING):** `check_answer` compares
    the student's answer to the bank's stored key in code. No model —
    whichever is configured — ever grades, and no model output may
    override the key.
  - Background reasoning model: **DeepSeek by default** (already the
    app's primary in `app/api/clea-chat`, with OpenAI fallback in
    `lib/llm-fallback.ts`); **OpenAI mini-class is the drop-in upgrade**
    — switching must be config-only.
  - The live speech-to-speech engine (e.g. Gemini Live as front-end with
    the harness behind it, vs the full DIY pipeline of Item 3) is
    **UNDECIDED (PROPOSED, decision deferred by Jim)**. Spec the live
    engine as a **swappable adapter** behind the harness: the harness
    owns tools, context, and grading; the live engine only talks.
    Economics on record for the eventual decision (MEASURED/modelled
    Dec 30): a bundled live engine adds a per-minute toll that grows
    linearly with users, while the self-hosted pipeline's marginal cost
    is dominated by the GPU seat (~$0.30–0.35/student-hour) plus ~$1.08
    TTS; at small scale the toll buys simplicity, at large scale
    self-hosting wins. Do not hard-wire either engine into the harness.
- **Acceptance criteria:**
  - Swapping the reasoning model DeepSeek → OpenAI mini is a config
    change only (env), demonstrated in a staging run with identical
    tool behaviour.
  - A test harness run (one tutored block) shows every grade in the log
    produced by `check_answer` against the bank key; zero grades
    attributable to model judgement.
  - The live-engine adapter interface is documented in code such that
    either engine option can be implemented without touching the tool
    definitions or grading.

## Item 5 — Payment lifecycle (build from scratch)

- **Status today (MEASURED):** **0% built.** No payment dependency in
  `package.json`, no payment env vars, no checkout route, no webhook
  handler, no pricing page, no plan definitions, no entitlement checks,
  no billing UI (Settings has only Account / Notifications / Security).
  Repo notes (`GEMINI.md`) record Stripe was once present and was
  **removed entirely**. Today every signed-up user gets everything free
  because the code has no concept of "paid."
- **Change (Stripe is the provider — it is the path this repo used
  before removal):**
  1. Add the `stripe` dependency and `STRIPE_*` env vars (secret key,
     webhook secret, price IDs) to code and `.env.example`.
  2. **Plan definitions as data** (a `plans` table or a single typed
     config module the code reads — not literals scattered in pages):
     tier name, price, included avatar minutes, included features.
  3. **Entitlement record:** a `subscriptions` table keyed to the
     Supabase user: plan, status, current period end, Stripe customer /
     subscription IDs. This record is the only source of truth for
     "paid."
  4. **Checkout:** a `/pricing` page (linked from the landing page,
     which today has no pricing section or prices) and a checkout-session
     API route.
  5. **Webhook handler:** one route handling subscription created,
     renewed (`invoice.paid`), payment failed (`invoice.payment_failed`),
     and cancelled/ended (`customer.subscription.deleted`) → updates the
     entitlement record. Signature-verified; idempotent.
  6. **Gating:** entitlement checks in `proxy.ts` and in the paid API
     routes, alongside the existing auth checks.
  7. **Free tier, defined:** what a non-payer gets (proposal to be fixed
     with Item 6 numbers before launch — e.g. quiz access with limits,
     no live-avatar minutes). Until this is defined, gating cannot ship.
  8. **Billing UI:** a Billing tab in Settings showing plan + status,
     with manage/cancel via the Stripe billing portal.
- **Acceptance criteria:**
  - In Stripe test mode, a user can: view pricing → check out → land
    back with an active entitlement → use a gated feature → cancel in
    the portal → lose gated access at period end. Each transition is
    driven by the webhook, not by polling or manual edits.
  - A failed-payment webhook moves the entitlement to a past-due state
    and gated access responds per the free-tier definition.
  - No route serving a paid feature lacks an entitlement check
    (enumerated in the item's PR).

## Item 6 — Usage metering (before selling avatar minutes)

- **Status today (MEASURED):** nothing counts usage against a limit —
  `usage_minutes` / `minutes_used`: 0 hits. Quiz attempts are recorded
  for analytics but never read as quota.
- **Change:** per-user, per-billing-cycle metering of **live avatar
  minutes** (the plan's main cost driver), recorded at session end (and
  heartbeat-guarded against abandoned sessions), read by the entitlement
  gate from Item 5. Cap enforcement happens server-side, not in the
  client.
- **Numbers — PROPOSED, not ruled:**
  - **PROPOSED:** $49/mo and $99/mo tiers (the working scenario from the
    Dec 30 economics; the audit found **no plan data in code**, so these
    prices are not yet a decision).
  - **PROPOSED (Muse's proposal, explicitly not Jim's ruling):** a
    **1,000 avatar-minute/month cap** on the $49 tier. Do not ship this
    number as decided.
  - Context for the decision (MEASURED, Dec 30): at full 1,000-minute
    usage, a $49 user costs roughly $0.35 × 16.7 ≈ $5.80 of face time
    plus ~$1.08 × 16.7 ≈ $18 of fast-tier TTS per month at list prices —
    the cap and the tier price must be decided together, with TTS, not
    GPU, as the binding cost.
- **Acceptance criteria:**
  - Metered minutes for a test account reconcile with session logs to
    within 1 minute over a billing cycle.
  - Hitting the cap ends new avatar sessions with a clear in-app message
    and an upgrade path; quiz features are unaffected unless the plan
    definition says otherwise.
  - The cap value lives in the Item 5 plan data — changing it needs no
    code deploy.

## Item 7 — Load the Step 2 bank

- **Status today (MEASURED):** the app serves Step 1 only (3,092 items).
  No Step 2 source exists in the migrations or routes.
- **Change:** load the Step 2 bank — **4,085 questions** (Medicine 1,773 /
  Surgery 701 / Pediatrics 734 / OB-GYN 523 / Psychiatry 354), currently
  being scraped and verified locally — into the `questions` table via the
  existing ingestion pattern (`scripts/migrate-questions-to-supabase.mjs`).
  Only verified records load: the local bank's two-source verification
  (tutor-capture canonical; review variants stored separately, never
  mixed) is the quality gate. The existing serving rule already excludes
  keyless rows (`lib/qbank.ts`) — keep it.
- **Acceptance criteria:**
  - Row counts per subject in production match the verified local bank
    exactly (1,773 / 701 / 734 / 523 / 354; total 4,085).
  - Step 2 tests can be built and taken end-to-end, with attempts
    persisted like Step 1.
  - Zero loaded records lack an answer key or carry a mixed
    tutor/review variant.

## Item 8 — Onboarding (last)

- **Status today (MEASURED):** absent — `onboarding`: 0 hits. New users
  land on an empty `/dashboard`.
- **Change:** a short first-run flow after email verification: pick exam
  (Step 1 / Step 2), set a daily target, land in a first test or a first
  Clea session. Build it only after Items 5–6 work, so the flow can
  present the student's actual plan and remaining minutes truthfully.
- **Acceptance criteria:**
  - A brand-new account reaches a first question or first Clea session
    in ≤3 steps after verification.
  - The flow reads plan/entitlement state from Item 5's record — no
    hard-coded plan text.

---

## Order of work (dependency summary)

1. Supabase restore → 2. FlashHead serving + Wav2Lip retirement →
3. ASR/TTS stack → 4. Harness + deterministic grading → 5. Payments →
6. Metering → 7. Step 2 bank → 8. Onboarding.

Items 1–6 are the minimum to charge the first subscription honestly with
the avatar live. Item 7 widens the catalogue; Item 8 is polish. Expression
work is parked (Item 3) and the live-engine choice stays an adapter
decision (Item 4) until Jim rules.
