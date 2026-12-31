#!/usr/bin/env python3
"""FlashHead serving worker — one process = one stream slot.

Loads the FlashHead Lite pipeline ONCE, warms it (torch.compile) with
silence slices, then serves ONE persistent WebSocket session at a time.
The pipeline carries per-session state (`latent_motion_frames` is updated
by every generate() call), so a pipeline instance can never be shared
across sessions — concurrency comes from running N worker processes
(the gateway allocates them), never from sharing one pipeline.

Wire protocol (WebSocket):
  client -> server, text JSON:
    {"type":"hello","stream_id": "...", "meter_session_id": "..."}
        Must be the first message; binds the session for accounting.
    {"type":"sentence_start","seq": <int>}
    {"type":"sentence_end","seq": <int>}
        The sentence's audio is ONE binary message between start/end.
    {"type":"interrupt"}
        Barge-in: bump the epoch, drop queued/un-generated audio. Frames
        already sent carry the old epoch and are discarded client-side.
    {"type":"close"}
        Graceful session end (the socket close alone also ends it).
  client -> server, binary: the sentence audio (WAV bytes, any sample
    rate — decoded and resampled to 16 kHz here).
  server -> client, text JSON events:
    {"type":"ready", ...}        after hello, session live
    {"type":"chunk","seq":n,"chunk":k,"frames":24,"gen_ms":...}
    {"type":"sentence_done","seq":n,"audio_s":...,"frames":F}
        F = frames covering the sentence's real audio (the final chunk
        is silence-padded to a full slice; frames beyond F are the
        settling tail and may be shown or dropped by the player).
    {"type":"error","message": "..."}
  server -> client, binary frames:
    16-byte header + JPEG: [u32be epoch][u32be seq][u32be frame_in_sentence]
    [u32be session_frame_idx]. Frame rate is 25 fps, 512x512.

Generation is the repo's stream mode, verbatim in shape: a rolling
8-second audio deque; each 0.96 s slice (15,360 samples @16k) is embedded
from the deque window and run through the pipeline; the 9 motion-overlap
frames of each 33-frame chunk are dropped, yielding 24 new frames per
slice. The deque and the pipeline's latent motion state persist across
sentences inside a session, so the face stays continuous between
sentences instead of restarting from the still photo every time.

Lip-sync: FH_LIPSYNC_ADVANCE_FRAMES (default 0 = OFF, per the Dec 30
ruling that no corrective constant ships). Setting it to 1 advances the
CONDITIONING waveform by one frame (640 samples) at session start — the
verified 1:1 feature-advance mechanism — as an optional nudge. The audio
the student hears is never touched; only the conditioning stream shifts.

Status: the worker atomically rewrites $FH_STATUS_DIR/worker-<port>.json
on every state change and every few seconds while busy. The gateway
reads these files for health/accounting; a close command arrives as
$FH_STATUS_DIR/worker-<port>.cmd ({"cmd":"close_session"}) written by
the gateway when the app closes the metered session server-side.

Run with cwd = the SoulX-FlashHead repo dir so `flash_head` imports.
"""
import argparse
import asyncio
import io
import json
import os
import threading
import time
from collections import deque

import numpy as np

STATE = {
    "warm": False, "state": "loading", "error": None,
    "model_load_s": None, "base_data_s": None, "warmup_s": None,
    "stream_id": None, "meter_session_id": None, "connected_at": None,
    "sentences": 0, "chunks": 0, "frames_sent": 0, "last_chunk_ms": None,
}
CFG = {}
STATUS_PATH = None
CMD_PATH = None


def write_status(**kw):
    STATE.update(kw)
    STATE["updated_at"] = time.time()
    if STATUS_PATH:
        tmp = STATUS_PATH + ".tmp"
        with open(tmp, "w") as f:
            json.dump(STATE, f)
        os.replace(tmp, STATUS_PATH)


# ------------------------------------------------------------------ audio
def decode_audio_bytes(data: bytes) -> np.ndarray:
    """Decode WAV/MP3 bytes to float32 mono at the pipeline sample rate."""
    import soundfile as sf
    import librosa
    try:
        arr, sr = sf.read(io.BytesIO(data), dtype="float32", always_2d=False)
        if arr.ndim > 1:
            arr = arr.mean(axis=1)
        if sr != CFG["sample_rate"]:
            arr = librosa.resample(arr, orig_sr=sr, target_sr=CFG["sample_rate"])
        return np.ascontiguousarray(arr, dtype=np.float32)
    except Exception:
        # Fall back to librosa's loader (handles mp3 via ffmpeg/audioread).
        path = os.path.join(CFG["workdir"], f"in_{int(time.time()*1000)}.audio")
        with open(path, "wb") as f:
            f.write(data)
        arr, _ = librosa.load(path, sr=CFG["sample_rate"], mono=True)
        os.remove(path)
        return arr


def encode_jpeg(frame_u8: np.ndarray) -> bytes:
    from PIL import Image
    buf = io.BytesIO()
    Image.fromarray(frame_u8).save(buf, format="JPEG",
                                   quality=CFG["jpeg_quality"])
    return buf.getvalue()


# ------------------------------------------------------------------ session
class Session:
    """Per-connection generation state + a generation thread.

    The WS event loop never blocks on the GPU: sentence audio lands in a
    queue; a daemon thread owns the pipeline and pushes finished frames
    into an asyncio queue the sender drains.
    """

    def __init__(self, loop, send_text, send_binary):
        self.loop = loop
        self.send_text = send_text      # coroutine fn(str)
        self.send_binary = send_binary  # coroutine fn(bytes)
        p = CFG["params"]
        self.sample_rate = p["sample_rate"]
        self.tgt_fps = p["tgt_fps"]
        self.frame_num = p["frame_num"]
        self.motion = p["motion_frames_num"]
        self.slice_len = self.frame_num - self.motion
        self.slice_samples = self.slice_len * self.sample_rate // self.tgt_fps
        self.samples_per_frame = self.sample_rate // self.tgt_fps
        cached_len = self.sample_rate * p["cached_audio_duration"]
        self.audio_end_idx = p["cached_audio_duration"] * self.tgt_fps
        self.audio_start_idx = self.audio_end_idx - self.frame_num
        self.dq = deque([0.0] * cached_len, maxlen=cached_len)
        # Conditioning advance (default 0 = off): skip the first
        # k*640 samples of the session's conditioning stream.
        self.advance_skip = CFG["advance_frames"] * self.samples_per_frame
        self.pending = np.zeros(0, dtype=np.float32)
        self.epoch = 1
        self.session_frame_idx = 0
        self.jobs = deque()          # (kind, payload) for the gen thread
        self.jobs_cv = threading.Condition()
        self.alive = True
        self.current_seq = None
        self.sentence_real_samples = 0
        self.sentence_frames_sent = 0
        self.thread = threading.Thread(target=self._gen_loop, daemon=True)

    # -- fed from the WS loop ------------------------------------------------
    def start(self):
        self.thread.start()

    def add_sentence_audio(self, seq: int, samples: np.ndarray):
        with self.jobs_cv:
            self.jobs.append(("audio", (seq, samples)))
            self.jobs_cv.notify()

    def end_sentence(self, seq: int):
        with self.jobs_cv:
            self.jobs.append(("flush", seq))
            self.jobs_cv.notify()

    def interrupt(self):
        self.epoch += 1
        with self.jobs_cv:
            self.jobs.clear()
            self.jobs_cv.notify()
        self.pending = np.zeros(0, dtype=np.float32)

    def stop(self):
        self.alive = False
        with self.jobs_cv:
            self.jobs_cv.notify()

    # -- generation thread ---------------------------------------------------
    def _emit(self, coro):
        fut = asyncio.run_coroutine_threadsafe(coro, self.loop)
        return fut

    def _gen_loop(self):
        import torch
        from flash_head.inference import get_audio_embedding, run_pipeline
        pipeline = CFG["pipeline"]
        while self.alive:
            with self.jobs_cv:
                while self.alive and not self.jobs:
                    self.jobs_cv.wait(timeout=0.5)
                if not self.alive:
                    return
                kind, payload = self.jobs.popleft()
            try:
                if kind == "audio":
                    seq, samples = payload
                    if self.current_seq != seq:
                        self.current_seq = seq
                        self.sentence_real_samples = 0
                        self.sentence_frames_sent = 0
                    self.sentence_real_samples += len(samples)
                    if self.advance_skip > 0:
                        skip = min(self.advance_skip, len(samples))
                        samples = samples[skip:]
                        self.advance_skip -= skip
                    self.pending = np.concatenate([self.pending, samples])
                    while len(self.pending) >= self.slice_samples:
                        slc, self.pending = (self.pending[:self.slice_samples],
                                             self.pending[self.slice_samples:])
                        self._run_slice(get_audio_embedding, run_pipeline,
                                        torch, seq, slc)
                elif kind == "flush":
                    seq = payload
                    if len(self.pending) > 0:
                        pad = self.slice_samples - len(self.pending)
                        slc = np.concatenate(
                            [self.pending,
                             np.zeros(pad, dtype=np.float32)])
                        self.pending = np.zeros(0, dtype=np.float32)
                        self._run_slice(get_audio_embedding, run_pipeline,
                                        torch, seq, slc)
                    real_frames = int(np.ceil(
                        self.sentence_real_samples / self.samples_per_frame))
                    self._emit(self.send_text(json.dumps({
                        "type": "sentence_done", "seq": seq,
                        "audio_s": round(self.sentence_real_samples
                                         / self.sample_rate, 3),
                        "frames": real_frames,
                        "frames_sent": self.sentence_frames_sent,
                    })))
                    write_status(sentences=STATE["sentences"] + 1)
                    self.current_seq = None
            except Exception as e:  # keep the session alive; surface it
                import traceback
                self._emit(self.send_text(json.dumps({
                    "type": "error",
                    "message": f"{type(e).__name__}: {e}",
                    "traceback": traceback.format_exc()[-1200:],
                })))

    def _run_slice(self, get_audio_embedding, run_pipeline, torch, seq, slc):
        t0 = time.time()
        self.dq.extend(slc.tolist())
        emb = get_audio_embedding(CFG["pipeline"], np.array(self.dq),
                                  self.audio_start_idx, self.audio_end_idx)
        video = run_pipeline(CFG["pipeline"], emb)
        video = video[self.motion:]
        torch.cuda.synchronize()
        gen_ms = round((time.time() - t0) * 1000, 1)
        frames = video.cpu().numpy().astype(np.uint8)
        for i in range(frames.shape[0]):
            jpg = encode_jpeg(frames[i])
            header = (int(self.epoch).to_bytes(4, "big")
                      + int(seq).to_bytes(4, "big")
                      + int(self.sentence_frames_sent).to_bytes(4, "big")
                      + int(self.session_frame_idx).to_bytes(4, "big"))
            self._emit(self.send_binary(header + jpg))
            self.sentence_frames_sent += 1
            self.session_frame_idx += 1
        write_status(chunks=STATE["chunks"] + 1,
                     frames_sent=STATE["frames_sent"] + int(frames.shape[0]),
                     last_chunk_ms=gen_ms)
        self._emit(self.send_text(json.dumps({
            "type": "chunk", "seq": seq,
            "frames": int(frames.shape[0]), "gen_ms": gen_ms,
        })))


# ------------------------------------------------------------------ warmup
def warm_up():
    """Feed silence slices through a throwaway session until the compile
    is done (2 consecutive chunks < 0.5 s), then reset all state."""
    sess = Session(None, None, None)
    import torch
    from flash_head.inference import get_audio_embedding, run_pipeline
    times = []
    fast = 0
    silence = np.zeros(sess.slice_samples, dtype=np.float32)
    for _ in range(40):
        t0 = time.time()
        sess.dq.extend(silence.tolist())
        emb = get_audio_embedding(CFG["pipeline"], np.array(sess.dq),
                                  sess.audio_start_idx, sess.audio_end_idx)
        video = run_pipeline(CFG["pipeline"], emb)
        _ = video[sess.motion:]
        torch.cuda.synchronize()
        dt = time.time() - t0
        times.append(round(dt, 3))
        fast = fast + 1 if dt < 0.5 else 0
        if fast >= 2:
            break
    reset_pipeline_state()
    return times


def reset_pipeline_state():
    """Return the pipeline's latent motion state to the cond image."""
    fn = getattr(CFG["pipeline"], "reset_person_name", None)
    if callable(fn):
        try:
            fn()
        except Exception:
            pass


# ------------------------------------------------------------------ WS app
async def handle_ws(ws):
    if STATE["state"] == "busy":
        await ws.close(code=4409, reason="worker busy")
        return
    loop = asyncio.get_running_loop()
    out_lock = asyncio.Lock()

    async def send_text(s):
        async with out_lock:
            await ws.send(s)

    async def send_binary(b):
        async with out_lock:
            await ws.send(b)

    session = None
    awaiting_audio_for = None
    cmd_task = None
    try:
        async for raw in ws:
            if isinstance(raw, bytes):
                if session is not None and awaiting_audio_for is not None:
                    samples = decode_audio_bytes(raw)
                    session.add_sentence_audio(awaiting_audio_for, samples)
                    awaiting_audio_for = None
                continue
            msg = json.loads(raw)
            t = msg.get("type")
            if t == "hello":
                if session is not None:
                    continue
                session = Session(loop, send_text, send_binary)
                session_start = time.time()
                write_status(state="busy",
                             stream_id=msg.get("stream_id"),
                             meter_session_id=msg.get("meter_session_id"),
                             connected_at=session_start,
                             sentences=0, chunks=0, frames_sent=0)
                session.start()
                await send_text(json.dumps({
                    "type": "ready", "fps": session.tgt_fps,
                    "frame_size": 512,
                    "advance_frames": CFG["advance_frames"],
                }))
                cmd_task = asyncio.create_task(watch_cmd_file(ws, session))
            elif t == "sentence_start" and session is not None:
                awaiting_audio_for = int(msg["seq"])
            elif t == "sentence_end" and session is not None:
                session.end_sentence(int(msg["seq"]))
            elif t == "interrupt" and session is not None:
                session.interrupt()
                await send_text(json.dumps(
                    {"type": "interrupted", "epoch": session.epoch}))
            elif t == "ping":
                await send_text(json.dumps({"type": "pong"}))
            elif t == "close":
                break
    except Exception:
        pass
    finally:
        if cmd_task:
            cmd_task.cancel()
        if session is not None:
            session.stop()
        reset_pipeline_state()
        write_status(state="idle", stream_id=None, meter_session_id=None,
                     connected_at=None)


async def watch_cmd_file(ws, session):
    """Gateway writes worker-<port>.cmd {"cmd":"close_session"} when the
    app closes the metered session server-side — drop the socket so the
    stream (and its accounting) ends with the meter."""
    while True:
        await asyncio.sleep(0.5)
        try:
            if CMD_PATH and os.path.exists(CMD_PATH):
                with open(CMD_PATH) as f:
                    cmd = json.load(f)
                os.remove(CMD_PATH)
                if cmd.get("cmd") == "close_session":
                    await ws.close(code=4401, reason="meter session closed")
                    return
        except Exception:
            pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt_dir", required=True)
    ap.add_argument("--wav2vec_dir", required=True)
    ap.add_argument("--model_type", default="lite")
    ap.add_argument("--cond_image", required=True)
    ap.add_argument("--port", type=int, required=True)
    ap.add_argument("--workdir", default="/workspace/fh_jobs")
    ap.add_argument("--status_dir", default="/workspace/fh_status")
    ap.add_argument("--jpeg_quality", type=int, default=80)
    ap.add_argument("--advance_frames", type=int,
                    default=int(os.environ.get("FH_LIPSYNC_ADVANCE_FRAMES", "0")))
    args = ap.parse_args()
    os.makedirs(args.workdir, exist_ok=True)
    os.makedirs(args.status_dir, exist_ok=True)
    global STATUS_PATH, CMD_PATH
    STATUS_PATH = os.path.join(args.status_dir, f"worker-{args.port}.json")
    CMD_PATH = os.path.join(args.status_dir, f"worker-{args.port}.cmd")
    CFG["workdir"] = args.workdir
    CFG["jpeg_quality"] = args.jpeg_quality
    CFG["advance_frames"] = args.advance_frames

    write_status(state="loading", port=args.port)
    import torch
    from flash_head.inference import (get_base_data, get_infer_params,
                                      get_pipeline)
    t = time.time()
    pipeline = get_pipeline(world_size=1, ckpt_dir=args.ckpt_dir,
                            wav2vec_dir=args.wav2vec_dir,
                            model_type=args.model_type)
    torch.cuda.synchronize()
    model_load_s = round(time.time() - t, 2)
    t = time.time()
    get_base_data(pipeline, cond_image_path_or_dir=args.cond_image,
                  base_seed=42, use_face_crop=False)
    base_data_s = round(time.time() - t, 2)
    CFG["pipeline"] = pipeline
    CFG["params"] = get_infer_params()
    CFG["sample_rate"] = CFG["params"]["sample_rate"]
    CFG["port"] = args.port

    t = time.time()
    times = warm_up()
    write_status(warm=True, state="idle", model_load_s=model_load_s,
                 base_data_s=base_data_s, warmup_s=round(time.time() - t, 2),
                 warmup_chunk_times_s=times)
    print(f"FH_WORKER_READY port={args.port} {json.dumps(STATE)}", flush=True)

    from websockets.asyncio.server import serve

    async def _serve():
        async with serve(handle_ws, "0.0.0.0", args.port, max_size=None):
            await asyncio.Future()

    asyncio.run(_serve())


if __name__ == "__main__":
    main()
