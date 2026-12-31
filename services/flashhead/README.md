# FlashHead serving — production face service for Ugent

Persistent warm FlashHead Lite serving on RunPod Secure pods. This is
the production shape decided Dec 30, 2026 (spec Item 2 in
`docs/production-readiness-spec.md`):

- **Persistent warm servers, peak-window scheduled** — never per-request
  cold starts (cold process ≈ 176 s to first frame; warm ≈ 45 s; a warm
  server's marginal cost is ~0.2 s per 0.96 s chunk), and never
  always-on at launch scale (an idle pod is pure burn).
- **Production GPU: RTX 5090** (Jim's ruling) — verified ceiling
  **4 concurrent streams/card** (aggregate ~123 fps, ~6.2 GB VRAM per
  stream). RTX 4090 is a config-selectable alternative: ceiling 3
  (~106 fps aggregate). One worker process = one pipeline = one stream;
  the pipeline carries per-session latent state and is never shared.
- **Lip-sync:** no corrective constant ships (the measured +2-frame
  offset was traced to the playback chain, not the file).
  `FH_LIPSYNC_ADVANCE_FRAMES=1` is an optional conditioning-advance
  nudge, **default 0 (off)**.

## Pieces

| File | Role |
|---|---|
| `fh_gateway.py` | Pod-local gateway (stdlib only): session allocation with admission control at the verified ceiling, health, stream accounting ledger. The app talks to this. |
| `fh_worker.py` | One process per stream slot: loads FlashHead Lite once, compile-warms on silence, serves one WebSocket session — sentence audio in, JPEG frames out (protocol in its docstring). |
| `pod_setup.sh` | Idempotent pod provisioning (the Dec-30 v3 recipe + serving deps + byte-exact weight gates). |
| `run_service.sh` / `stop_service.sh` | Peak-window start/stop. |
| `smoke_client.py` | Contract test against a live stack (allocate → 1 sentence → frames → sentence_done → delete). |
| `config.example.json` | The config surface, for reference; the service is configured by env (below). |

## Wire contract (app side)

1. App opens the metered session first: `POST /api/avatar-session`
   `{action:"start"}` → `sessionId` (or **402 at the minute cap — the
   face never starts**).
2. `POST <gateway>/session {"meter_session_id": sessionId}` →
   `{stream_id, worker_port, ...}` or **503 at capacity** (all slots
   busy — refuse honestly, show the busy state, keep text/voice Clea).
   Behind RunPod's proxy, the worker WS URL is
   `wss://<pod-id>-<worker_port>.proxy.runpod.net/`.
3. Browser opens the worker WS, sends `hello` with both ids, then per
   sentence: `sentence_start` → one binary WAV message → `sentence_end`.
   Frames arrive as binary messages (16-byte header + JPEG, 25 fps);
   playback scheduling lives in `components/FloatingAvatar.tsx`.
4. End: browser closes the WS **and** the app stops the meter
   (`POST /api/avatar-session {action:"stop"}`) **and** the app (or the
   gateway reaper, if the client vanished) closes the allocation via
   `DELETE <gateway>/session/<stream_id>`. A dropped worker socket makes
   the app stop the meter immediately — no orphan minutes.

## Config (env)

| Var | Default | Meaning |
|---|---|---|
| `FH_GATEWAY_PORT` | 8000 | Gateway HTTP port |
| `FH_WORKER_BASE_PORT` | 8101 | First worker WS port (workers take consecutive ports) |
| `FH_MAX_STREAMS` | from GPU (5090→4, 4090→3) | Admission ceiling |
| `FH_GPU_TYPE` | `nvidia-smi` name via run_service.sh | Label + ceiling default |
| `FH_LIPSYNC_ADVANCE_FRAMES` | 0 (off) | Optional conditioning advance (1 = mild nudge) |
| `FH_COND_IMAGE` | `/workspace/assets/clea2-avatar-photo.png` | Clea's conditioning photo |
| `FH_STATUS_DIR` / `FH_WORKDIR` | `/workspace/fh_status` / `/workspace/fh_jobs` | Status files, logs, ledger |
| App: `NEXT_PUBLIC_FLASHHEAD_URL` | — | Gateway base URL baked into the client (e.g. `https://<pod>-8000.proxy.runpod.net`) |

## Runbook

**Provision a pod** (RunPod Secure, RTX 5090, ≥ 40 GB container disk —
weights + env are ~20 GB and the 20 GB disks of the early runs filled):
image `runpod/pytorch:2.4.0-py3.11-cuda12.4.1-devel-ubuntu22.04`, ports
`8000/http, 8101/http, 8102/http, 8103/http, 8104/http, 22/tcp` (one
worker port per stream slot). Then on the pod:

```bash
mkdir -p /workspace/services /workspace/assets
# copy this directory to /workspace/services/flashhead and Clea's photo
# to /workspace/assets/clea2-avatar-photo.png
bash /workspace/services/flashhead/pod_setup.sh   # idempotent, ~15-20 min cold
```

**Start the peak window:**

```bash
bash /workspace/services/flashhead/run_service.sh          # 5090: 4 slots
curl -s http://127.0.0.1:8000/health                       # "status":"ok" when warm
python3 /workspace/services/flashhead/smoke_client.py \
  --audio /path/to/one-sentence.wav                        # contract check
```

Warm-up is sequential per worker (compile): budget ~3 min cold /
~45 s warm-cache per worker before `run_service.sh` reports warm.
Point the app at the pod: set `NEXT_PUBLIC_FLASHHEAD_URL` to the
gateway's public URL and redeploy (NEXT_PUBLIC_* is build-time).

**End the window:**

```bash
bash /workspace/services/flashhead/stop_service.sh
# then terminate the pod — billing runs until termination, there is no pause.
```

**Health/accounting checks while live:** `GET /health` (per-worker
state, minutes live, last chunk ms — a healthy busy worker shows
last_chunk_ms ≲ 400 at 2 streams, ≲ 900 at the ceiling) and
`GET /streams` (the face-side ledger; reconcile against the app's
`avatar_sessions` table — the app is the billing truth, this is the
cross-check). The durable copy is `$FH_STATUS_DIR/streams.jsonl`.

**Failure notes (all measured Dec 30, don't re-debug):** a pod whose
`nvidia-smi` lists the card but `/dev/nvidia*` is absent is a defective
host — terminate and redeploy, don't debug inside it. RunPod's proxy
403s Python-urllib's default User-Agent (send a browser UA) and can
silently truncate large HTTP responses through the sandbox egress —
the WS frame path is the byte path for anything big. Setup failures
almost always trace to the pip pin order in `pod_setup.sh`; the order
is load-bearing.

**License note:** FlashHead Lite's DiT weights are Apache-2.0; the LTX
VAE it uses is Open-RAIL-M (use-restricted). Counsel review of the VAE
terms is a launch acceptance item (spec Item 2); the fully-Apache
fallback is the FlashHead Pro chain (real-time on 5090 only).
