# Avatar stack decision — FlashHead is the face engine

*Decision record — Dec 30, 2026. Extends `docs/live-avatar-economics.md`
(Dec 12, 2026, same PR), whose verdict this record confirms with measured
tests instead of vendor claims. Full test artifacts (videos, raw outputs,
scripts) live in the local workspace `~/workspace/ugent-avatar-test/` —
`SCORECARD.md` there is the primary evidence file; they are not in this repo.*

## The decision (Jim, Dec 30, 2026)

**SoulX-FlashHead is Ugent's avatar face engine.** After the fair-comparison
test — Audio2Face driving Clea's own photo with the same portrait and the same
speech FlashHead had already performed — Jim's verdict: *"FlashHead is the
king now."*

- **FlashHead Lite** is the live-tutor engine: it generates the pixels,
  photoreal, from Clea's portrait + speech.
- **Audio2Face-3D** is retained as the free fallback tier and as the
  emotion-steering reference (its 26-dim emotion input is the proven dial),
  not as the main lane.
- **HeyGen LiveAvatar is rejected**: its per-minute meter loses at every
  real usage level (see economics below).
- **LiveTalk is rejected**: the shipped code is an offline batch runner with
  no streaming server, and its repo carries a license contradiction
  (details below).

## Measured results (Dec 29–30, 2026 — our runs, not vendor claims)

### FlashHead Lite on a rented RTX 4090 (RunPod Community, $0.34/hr)

Driven by Ugent's own avatar: `clea2-avatar-photo.png` + an 8 s English
speech clip. Output `flashhead-test.mp4` — 200 frames, 512×512, 25 fps,
frames visually verified (changing mouth shapes, a blink).

- **Peak VRAM: 6,244 MB per stream** — matches the vendor's ~5.8–6.4 GB.
- **Speed:** steady-state chunks of 0.22 s → **≈100 fps net generation
  (≈4× real-time)** per stream.
- **Concurrency confirmed:** 3 parallel streams on one 4090, combined peak
  **18,710 MB of 24,564 MB**, per-chunk times 0.23–0.72 s under contention —
  every stream still at or above real-time. The vendor's "3 streams per
  4090" holds.
- **Cold start:** ≈3.1 min to first chunk cold (model load + torch.compile);
  ≈80 s with a warm compile cache. A production deployment wants a
  persistent warm server, not per-request launches.
- A second run went **written text → Mac Phonon TTS (voice "Everly") →
  FlashHead**: a 15.3 s Clea video, frames verified. The full
  text-to-talking-avatar chain works end to end.

### Audio2Face-3D (NVIDIA) on plain CPU

The v2.3.1 Claire ONNX model runs under ONNX Runtime with no GPU:

- 3.64 s of speech processed in 0.51 s ≈ **7× real-time** on a throttled
  shared CPU; the 240-frame video build ran at 9.6× real-time.
- **Emotion steering proven:** the 26-dim emotion input, varied on dims
  0/1/2 with identical audio, changed output with mean |Δ| 1.31 / 1.45 /
  2.32 vs neutral. Output is 169 coefficients per call + 55 named
  ARKit-style blendshapes.
- **The A2F stream carries no blinks** (fair-comparison test, Dec 30):
  solved eyeBlink weights are flat ≈ −0.03 (std 0.006) for a whole clip; a
  renderer must add a procedural blink track, as ours did.
- In the fair comparison (same portrait, same speech, 25 fps), A2F's motion
  reads well and the photo identity is exact — but a photo-warp renderer
  hits its ceiling at wide mouth openings (synthetic mouth interior,
  pucker rendered as horizontal contraction). That ceiling is the
  renderer's, not the motion data's; lifting it means building the
  coefficient→blendshape solver onto a rigged 3D Clea.

### LiveTalk-1.3B (GAIR) — test produced zero frames

Rental attempt on a 4090 pod died in setup, in this order: fresh Miniconda
silently refuses `conda create` without `conda tos accept`; the repo's
documented `huggingface-cli` no longer exists (only `hf`); its own
requirements build `pycuda`, which the inference path never imports, and
the failed install dragged in torch 2.14.1 instead of the pinned 2.8.0;
and the **hard blocker: disk full** — the Wan2.1 download died at 5.8 GB of
17.57 GB on a 40 GB container disk (23.6 GB weights + 7.8 GB env + 11 GB
cache). A rerun would need ≥80 GB of disk. Direct code inspection then
settled the lane anyway: the shipped `inference.py` is an offline,
file-in/file-out batch runner — **there is no streaming server in the
repo**; the paper's 24.82 fps / 0.33 s first-frame figures describe an
unshipped full system (with Qwen3-Omni). Its ~20 GB VRAM per stream also
means 1 stream per 4090.

### Spend

Total rental spend across all avatar testing ≈ **$0.93** (FlashHead test
≈ $0.27, FlashHead-from-text ≈ $0.16, LiveTalk episode ≈ $0.50) out of a
$10 RunPod balance. Final account read after wrap-up: **zero pods
running** — nothing left billing.

## Licenses

| Component | License | Commercial read |
|---|---|---|
| FlashHead repo code + DiT weights | Apache-2.0 | Clean |
| FlashHead Lite VAE (LTX) | **Open-RAIL-M** | Use-restricted — the one asterisk in the stack; a tutoring avatar does not approach the restriction list, but counsel should eyeball it once before launch |
| FlashHead Pro chain | Fully Apache-2.0 | Clean — but needs 5090-class hardware (vendor, Nov 2026: real-time on a single RTX 5090 via lossy acceleration) and plan on 1 stream/card, giving up Lite's density |
| Audio2Face-3D SDK code | MIT | Clean |
| Audio2Face-3D models | NVIDIA Open Model License | Commercial use OK per the model card; NVIDIA's own terms, read before shipping |
| Audio2Emotion (auto emotion from voice) | Gated on Hugging Face | Needs Jim to accept NVIDIA's license with his own HF account; manual/curated emotion needs no gate |
| LiveTalk | **Contradiction** | README claims Apache-2.0; the repo's LICENSE.md is CC BY-NC-SA 4.0 (NonCommercial). Do not build a paid product on it unless GAIR clarifies in writing |

## Provider findings (Dec 30, 2026 research)

- **RunPod stays primary.** RTX 4090 pod **$0.34/hr Community** /
  $0.89/hr Secure — no reputable provider beats the Community rate for an
  always-on 4090 (TensorDock "from $0.34" ties only before CPU/RAM/storage
  add-ons; Vast.ai's verified 4090 median is $0.44–0.47/hr). **Serverless
  Flex: $1.34/hr billed per second, scale-to-zero** → ≈$0.45 per
  student-hour at 3 streams per worker.
- **Modal is the credible serverless challenger.** L4 at $0.74/hr
  GPU-only, ~$0.85/hr all-in; per-second, true scale-to-zero, ~1 s
  container starts, persistent Volumes, and native WebSocket + WebRTC —
  the most ergonomic platform surveyed for a one-person team. Two
  catches: Modal has no 4090 (L4/A10 only), and the 100-talker peak
  (~34 workers) exceeds the Starter plan's 10-GPU concurrency cap,
  requiring Team at $250/mo. **Everything hinges on one unrun benchmark:
  how many real-time streams FlashHead sustains on an L4** (roughly a
  third of a 4090's throughput). At ≥2 streams, Modal ≈ $0.43/stream-hr
  and a hybrid (RunPod pods for base load + Modal for burst) wins; at
  1 stream, RunPod wins both shapes outright.
- **Google Cloud Run GPU** (~$1.05/hr all-in, L4) is competitive but
  hard-cuts WebSockets at 60 min max and starts with a ~3–4 instance
  GPU quota. **Salad** has the cheapest 4090 silicon ($0.16–0.44/hr by
  priority) but runs on residential nodes that can disconnect
  mid-session — overflow tier only. **Beam's** serverless headline
  ($0.69/hr GPU-only) is $1.77/hr all-in at a realistic config — more
  than RunPod Flex.
- **NVIDIA-direct is not viable.** DGX Cloud: only ever-announced price
  is from **$36,999 per node per month** (Mar 2023), sales-led, 8-GPU
  nodes. DGX Cloud Lepton publishes no prices, needs a Technical Account
  Manager to activate a workspace, and its own docs state endpoints
  **cannot scale back up from zero** — fatal for bursty tutoring. NVCF
  publishes no pricing and is pivoting to self-hosted software. Brev is
  dev VMs only (L4 ~$0.85–1.02/hr observed, no autoscaling).
- Also eliminated: CoreWeave (no single 4090s; Kubernetes-only, 8-GPU
  nodes, sales gate), AWS (no serverless GPU at all; L4 instance
  $0.80/hr + $0.09/GB egress), OCI (A10 shape $2.00/hr, worst in
  survey; free tier has no GPU), DigitalOcean (RTX 4000 Ada $0.76/hr,
  20 GB — tight for 3 streams), **Fly.io (retired all GPUs on
  1 Aug 2026)**, Hostinger GPU hosting (launched Dec 16, 2026; 4090
  from ~$0.42/hr but hourly billing until deleted and the instance is
  destroyed if prepaid credits run out — watch-list).

## Community challenger scan (Dec 30, 2026)

A sweep of the open-source field (GitHub, Hugging Face, arXiv, independent
multi-model tests) found **no challenger that beats FlashHead Lite on the
combined scorecard** of speed × streams-per-4090 × commercial license ×
shipped streaming code. Every rival fails at least one hard gate.

- **Ditto (Ant Group) — the top challenger.** Ships a real TensorRT
  streaming (online) pipeline, fully Apache-2.0, and adds emotion/gaze/
  pose control FlashHead lacks. But an independent 4090 spike found its
  shipped online mode buggy (85 of 141 frames written, 0 for a short
  clip), the repo has been dormant since Nov 12, 2025, and its
  real-time figure (RTF 0.895, 385 ms first frame) was measured on an
  A100. Streams-per-4090 unverified (estimate 2–3).
- **Baram (arXiv, Dec 29, 2026) — the watch item.** Claims 3 concurrent
  real-time 480p streams per GPU, preferred over commercial services in
  its tests — but measured on H100 / RTX PRO 6000 and released **for
  non-commercial use**. First re-test if its license ever changes.
- Also-rans: LiveTalk (above); MuseTalk 1.5 + LiveTalking (MIT,
  battle-tested WebRTC, but mouth-only 256×256 inpainting into a driving
  video — no generated head motion, per-avatar prep); AvatarForcing
  (one-step streaming, 34 ms/frame claimed at 832×480, Apache-2.0, but
  GPU unnamed and VRAM unpublished); EchoMimic V3-Flash (Apache-clean
  quality leader offline, independently measured at 2.12 fps — not a
  live contender). Kyutai AURA is CC BY-NC; Sonic/Hallo are
  non-commercial; the 14B tier (LongCat, InfiniteTalk, LiveAvatar…) is
  offline or needs datacenter GPUs.
- Independent corroboration of the champion: Tight Studio's Aug 2026
  same-input test measured FlashHead Lite at **5,763 MiB peak VRAM**
  (next-lightest model: 33.7 GB) — while rating its mouth
  motion/identity the weakest of the group. Lite is the density and
  speed king, not the quality king; Pro is the quality answer where
  quality is the product (flagship lessons, marketing).

## Plan economics (Dec 30, 2026 analysis)

The Dec 12 workbook left the non-face cost cell (LLM/STT/TTS/hosting) at
$0. Realistic conversation cost is **~$0.30–0.60 per student-hour**
(~$25–50 per heavy user per month) on every lane — that, not the face,
decides whether a plan holds.

Scenario Jim set: **$99 plan, 200 users ($19,800/mo revenue), peak 100
simultaneous talkers, cap 1,500 min/user/month**, worst case = every user
burns the full cap (300,000 talking minutes):

| Lane | Monthly face cost | Profit vs $19,800 |
|---|---|---|
| HeyGen LiveAvatar LITE (~$0.09/min) | $27,000 | **≈ −$9,000 to −$10,000** |
| FlashHead, always-on pods (34 cards for the peak) | ~$8,330 fixed | **≈ +$9,000** |
| FlashHead, RunPod Serverless Flex | ~$2,250 | **≈ +$15,000** |
| Audio2Face (fallback lane, face ≈ $0) | ~a small CPU server | ≈ +$17,000 |

Notes: HeyGen fits under $49 only at ~10 min of talking per day per
student; a heavy user (3 h/day ≈ 5,400 min/mo) costs ~$486/mo on HeyGen
against a $49–99 subscription. On FlashHead the cap is a product choice,
not a cost-survival line — renting the 34 cards only for a daily peak
window (~4 h/day) drops the pod fleet to ~$1,400/mo and pushes the pod
scenario toward +$16,000. Real usage will land at ~30–50% of cap, which
improves every FlashHead row and does not rescue HeyGen.

**Suggested $49-plan cap: 1,000 min/month** (~33 min/day; worst-case cost
≈ $7.50/user on Audio2Face, ≈ $15/user on serverless FlashHead). *This
cap is Muse's proposal, not Jim's ruling — it is recorded here as an
open product decision.* It also leaves the $99 tier a clean upgrade
story (2,500 min or unlimited-with-fair-use).

## Open items

1. **FlashHead-on-L4 benchmark on Modal** (a few dollars of Starter
   credit): count sustained real-time streams per L4. ≥2 → hybrid
   RunPod + Modal architecture; 1 → RunPod wins outright and the
   provider search closes.
2. **Ditto benchmark**, if ever scheduled: one RTX 4090, official repo,
   TensorRT engines rebuilt for the card, unmodified
   `stream_pipeline_online.py`; one tutor portrait + ten 30 s English
   TTS clips fed as a live stream. Dethrone bar: ≥3 concurrent streams
   at ≥25 fps sustained 10 min with zero dropped-frame failures,
   Sync-C within 0.5 of FlashHead Lite on identical inputs, first frame
   ≤500 ms.
3. **Audio2Face production solver** (coefficients → ARKit blendshape
   solve with clamped [0,1] weights incl. the jaw/eye coefficient block,
   onto a rigged Clea head): **moot for the main lane** — FlashHead
   generates pixels. Build only if the Audio2Face fallback tier is
   built.
4. **Audio2Emotion**: Jim accepts NVIDIA's license on his own Hugging
   Face account if auto emotion detection is wanted; manual emotion
   curation needs no gate.
5. **Lite VAE license read**: one counsel pass over Open-RAIL-M before
   Ugent charges money; if it fails, the fallback is FlashHead Pro on
   5090-class cards (Apache-clean, 1 stream/card) and the plans get
   repriced around that density.
