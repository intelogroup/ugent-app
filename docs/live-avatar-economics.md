# Live avatar economics for the $49 plan

*Decision record — Dec 12, 2026. Companion workbook (formula-driven): "Ugent $49 Plan — Live Avatar Cost Model" (kept in Muse; the GitHub connector cannot push binary files).*

## The plan being priced

- $49/month per user.
- Each user gets **2–3 hours of live avatar talking per day** — 3,600 min/month at 2 h/day, 5,400 at 3 h/day.
- Stripe takes ~$1.72. The stack around the face (LLM, speech recognition, TTS, hosting) is budgeted at ~$6.50/user/mo on our own stack.
- **The face therefore has a $40.78/user/mo budget.** Break-even avatar rate: **≤ $0.0113/min at 2 h/day, ≤ $0.0076/min at 3 h/day.**

## Verdict

No managed per-minute avatar API carries this plan at full usage. The plan works
self-hosted on **SoulX-FlashHead Lite**, pooled across students, with the GPU
rendering only while the tutor speaks. **Simli** is the only managed lane that
survives, and only at negotiated enterprise rates — a bridge, not the foundation.
**InfiniteTalk** cannot serve live conversation; it is the pick for pre-rendered
avatar lessons instead.

## Lane comparison (margin per user per month, after Stripe + own stack)

| Lane | At 2 h/day | At 3 h/day |
|---|---|---|
| HeyGen LiveAvatar FULL (~$0.18/min) | −$607 | −$931 |
| HeyGen LiveAvatar LITE (~$0.09/min) | −$283 | −$445 |
| Tavus (~$0.30/min) | −$1,039 | −$1,579 |
| Simli Pro ($0.0095/min) | +$6.58 | −$10.52 |
| Simli Enterprise ($0.005/min) | +$22.78 | +$13.78 |
| Rented GPU, 1 stream/card, session-billed ($0.75/h) | −$4.22 | −$26.72 |
| FlashHead Lite, rented RTX 4090, 3 streams/card | +$16.78 | +$4.78 |
| FlashHead Lite + render-on-speech (45%) | +$29.98 | +$24.58 |
| Owned 4090 pool + render-on-speech | +$38.08 | +$36.73 |

Break-even usage makes the same point: HeyGen LITE at $49 breaks even at
~15 min/day of avatar — the plan advertises 8–12× that.

## The three finalists

| | Simli | InfiniteTalk | FlashHead Lite |
|---|---|---|---|
| Type | Managed API | Open model (Meituan) | Open model (Soul AI Lab) |
| Built for | Live conversation | Recorded video / dubbing | Live conversation |
| Real-time | Yes, <~300 ms | No — ~5 FPS on one card | Yes — 96 FPS; 3 concurrent streams per RTX 4090 |
| Resolution | ~720p, soft look | 480p/720p, best lip-sync (1.8 mm err) | 512×512, head only |
| Hardware | Their cloud | Own 48 GB-class GPU, ~28 GB weights | Own RTX 4090, ~6.4 GB VRAM |
| License | Commercial service | Apache 2.0 | Apache 2.0 (Lite VAE is OpenRAIL-M — respect its terms) |
| Cost / avatar min | $0.0095 list, $0.005 negotiated | GPU time, paid once per lesson | ~$0.007 rented session-billed; ~$0.003 render-on-speech |
| Role in Ugent | Bridge while small | Recorded course library | **The live tutor** |

## Design rules that make $49 work

1. **Render on speech, not on session time.** The tutor talks ~40–50% of a
   session; the GPU idles (or serves someone else) while the student reads,
   thinks, and answers. This roughly halves GPU cost.
2. **Pool the GPUs.** FlashHead Lite runs 3 concurrent streams on one RTX 4090.
   One community L4 at 24/7 (~$321/mo) breaks even at ~7 students and costs
   ~$12.85/user at a pool of 25, ~$6.42 at 50.
3. **Own the stack around the face.** Self-hosted TTS and speech recognition
   plus a cheap LLM keep the non-avatar cost near $6.50/user/mo; an all-API
   stack (Deepgram + GPT + ElevenLabs class) runs ~$3.71/hour and kills the plan
   by itself.

## Caveats

- FlashHead Lite is 512×512 and head-only; the Pro model is prettier but not
  real-time on one card (10.8 FPS on a 4090; needs 2× RTX 5090).
- Soul AI Lab sells no hosted FlashHead plan. Third-party batch APIs exist
  (~$0.32–0.90 per generated minute) — wrong shape for live use and too pricey.
- Simli bills per streamed minute with a 1-minute minimum per session, and its
  concurrency caps (10 on Pro, 50 on Scale) bind before its minute price does.
- Vendor rates moved four times in 2026 on HeyGen alone; treat every rate here
  as a quote dated Dec 2026, not a constant.

## Prior research trail

- Nov 8, 2026: FlashHead identified as the Ugent pick (self-hosted, open
  weights, ~$0.0004/s of output in a Modal measurement).
- Nov 10, 2026: Emma/Nuplex vs FlashHead (Emma has no published price, is
  beta/closed/no-healthcare — experience bar only); HeyGen LiveAvatar priced
  (LITE ~$0.09, FULL ~$0.18–0.19); LiveAvatar rates roughly flat May→Nov 2026,
  $19 Starter tier killed, hikes landed on video generation instead.
