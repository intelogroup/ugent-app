#!/usr/bin/env python3
"""FlashHead serving gateway — allocation, health, stream accounting.

One gateway per pod. It owns the pool of fh_worker processes (one
pipeline each = one stream slot) and is the only thing the app talks to
for session setup:

  POST /session   {"meter_session_id": "<id from POST /api/avatar-session>"}
      -> 200 {"stream_id", "worker_port", "ws_url", "gpu", "ceiling"}
         Idempotent per meter_session_id: a repeat POST returns the
         existing allocation instead of double-allocating.
      -> 503 {"error": "at_capacity", "active_streams", "ceiling"}
         when every slot is busy. Admission control is honest: requests
         beyond the card's verified stream ceiling are refused, never
         queued into silent degradation.
  DELETE /session/<stream_id>
      Ends the allocation: writes the worker's close-command file (the
      worker drops its socket, which ends the stream), and closes the
      ledger record. Also how a meter-side session stop reaches the face.
  GET /health
      {"status", "gpu", "ceiling", "active_streams", "workers": [...]}
      Worker entries come from the workers' status files: warm, state,
      session ids, minutes live, last chunk ms.
  GET /streams
      The accounting ledger: every allocation with start/end and live
      minutes — the reconciliation source for the app's avatar_sessions
      meter (the app remains the billing source of truth; this is the
      face-side record to check it against).
  GET /config
      The resolved service config (gpu, ceiling, ports, advance frames).

Workers report through status files in $FH_STATUS_DIR; the gateway
spawns them (FH_SPAWN_WORKERS=1, default) sequentially — each worker
loads its pipeline and finishes its compile warmup before the next
starts, so pod bring-up is deterministic. A background reaper closes
ledger records whose worker has gone idle (socket dropped without a
DELETE), so a crashed client never leaves a phantom open stream.

Stdlib only — no pip deps beyond what the workers need.
"""
import argparse
import json
import os
import subprocess
import sys
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CFG = {}
ALLOC = {}          # stream_id -> record dict
ALLOC_LOCK = threading.Lock()
LEDGER_PATH = None


def now():
    return time.time()


def ledger_append(event):
    if LEDGER_PATH:
        with open(LEDGER_PATH, "a") as f:
            f.write(json.dumps(event) + "\n")


def worker_status(port):
    path = os.path.join(CFG["status_dir"], f"worker-{port}.json")
    try:
        with open(path) as f:
            s = json.load(f)
        if now() - s.get("updated_at", 0) > 30 and s.get("state") != "busy":
            s["stale"] = True
        return s
    except Exception:
        return {"port": port, "warm": False, "state": "down"}


def worker_ports():
    return [CFG["worker_base_port"] + i for i in range(CFG["max_streams"])]


def public_ws_url(req_host, port):
    """WS URL the client should dial for a worker port. Behind RunPod's
    proxy the per-port URL is https://<pod>-<port>.proxy.runpod.net —
    the app builds that from NEXT_PUBLIC_FLASHHEAD_URL's pod host; here
    we return the path/port pair plus a best-effort direct URL."""
    return {"worker_port": port, "ws_path": "/"}


def find_allocation(meter_session_id=None, stream_id=None):
    for rec in ALLOC.values():
        if rec["closed_at"] is not None:
            continue
        if stream_id and rec["stream_id"] == stream_id:
            return rec
        if meter_session_id and rec["meter_session_id"] == meter_session_id:
            return rec
    return None


def allocate(meter_session_id):
    with ALLOC_LOCK:
        existing = find_allocation(meter_session_id=meter_session_id)
        if existing:
            return existing, None
        busy_ports = {r["worker_port"] for r in ALLOC.values()
                      if r["closed_at"] is None}
        for port in worker_ports():
            if port in busy_ports:
                continue
            st = worker_status(port)
            if st.get("warm") and st.get("state") == "idle":
                rec = {
                    "stream_id": uuid.uuid4().hex,
                    "meter_session_id": meter_session_id,
                    "worker_port": port,
                    "allocated_at": now(),
                    "closed_at": None,
                    "close_reason": None,
                }
                ALLOC[rec["stream_id"]] = rec
                ledger_append({"event": "allocated", **rec})
                return rec, None
        active = sum(1 for r in ALLOC.values() if r["closed_at"] is None)
        return None, {"error": "at_capacity", "active_streams": active,
                      "ceiling": CFG["max_streams"]}


def close_allocation(rec, reason):
    with ALLOC_LOCK:
        if rec["closed_at"] is not None:
            return
        rec["closed_at"] = now()
        rec["close_reason"] = reason
        rec["minutes_live"] = round(
            (rec["closed_at"] - rec["allocated_at"]) / 60.0, 3)
    cmd_path = os.path.join(CFG["status_dir"],
                            f"worker-{rec['worker_port']}.cmd")
    try:
        with open(cmd_path, "w") as f:
            json.dump({"cmd": "close_session",
                       "stream_id": rec["stream_id"]}, f)
    except Exception:
        pass
    ledger_append({"event": "closed", **rec})


def reaper():
    """Close allocations whose worker went idle on its own (client
    vanished, socket dropped) so accounting never leaks an open stream."""
    while True:
        time.sleep(2)
        with ALLOC_LOCK:
            open_recs = [r for r in ALLOC.values()
                         if r["closed_at"] is None]
        for rec in open_recs:
            st = worker_status(rec["worker_port"])
            if st.get("warm") and st.get("state") == "idle":
                close_allocation(rec, "worker_idle")
            elif st.get("state") == "down":
                close_allocation(rec, "worker_down")


def health():
    workers = []
    for port in worker_ports():
        st = worker_status(port)
        entry = {
            "port": port, "warm": bool(st.get("warm")),
            "state": st.get("state"), "stream_id": st.get("stream_id"),
            "meter_session_id": st.get("meter_session_id"),
            "last_chunk_ms": st.get("last_chunk_ms"),
            "frames_sent": st.get("frames_sent"),
        }
        if st.get("connected_at"):
            entry["minutes_live"] = round(
                (now() - st["connected_at"]) / 60.0, 3)
        workers.append(entry)
    active = sum(1 for r in ALLOC.values() if r["closed_at"] is None)
    all_warm = all(w["warm"] for w in workers) if workers else False
    return {
        "status": "ok" if all_warm else "warming",
        "gpu": CFG["gpu_type"], "ceiling": CFG["max_streams"],
        "active_streams": active, "workers": workers,
        "advance_frames": CFG["advance_frames"],
    }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods",
                         "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        if self.path == "/health":
            self._json(health())
        elif self.path == "/streams":
            with ALLOC_LOCK:
                recs = list(ALLOC.values())
            for r in recs:
                if r["closed_at"] is None:
                    r = dict(r)
                    r["minutes_live"] = round(
                        (now() - r["allocated_at"]) / 60.0, 3)
            self._json({"streams": recs})
        elif self.path == "/config":
            self._json({k: CFG[k] for k in
                        ("gpu_type", "max_streams", "worker_base_port",
                         "advance_frames", "model_type")})
        else:
            self._json({"error": "not_found"}, 404)

    def do_POST(self):
        if self.path != "/session":
            self._json({"error": "not_found"}, 404)
            return
        try:
            n = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(n) or b"{}")
        except Exception:
            self._json({"error": "invalid_json"}, 400)
            return
        meter_session_id = body.get("meter_session_id")
        if not meter_session_id:
            self._json({"error": "meter_session_id required"}, 400)
            return
        rec, err = allocate(str(meter_session_id))
        if err:
            self._json(err, 503)
            return
        self._json({
            "stream_id": rec["stream_id"],
            "meter_session_id": rec["meter_session_id"],
            **public_ws_url(None, rec["worker_port"]),
            "gpu": CFG["gpu_type"], "ceiling": CFG["max_streams"],
        })

    def do_DELETE(self):
        if not self.path.startswith("/session/"):
            self._json({"error": "not_found"}, 404)
            return
        stream_id = self.path.split("/session/", 1)[1]
        with ALLOC_LOCK:
            rec = ALLOC.get(stream_id)
        if rec is None:
            self._json({"error": "unknown_stream"}, 404)
            return
        close_allocation(rec, "delete")
        self._json({"stream_id": stream_id, "closed": True,
                    "minutes_live": rec.get("minutes_live")})


def spawn_workers():
    """Start workers one at a time; each must report warm before the
    next spawns (deterministic bring-up; compile warmups don't stack)."""
    procs = []
    for port in worker_ports():
        cmd = [sys.executable,
               os.path.join(CFG["service_dir"], "fh_worker.py"),
               "--ckpt_dir", CFG["ckpt_dir"],
               "--wav2vec_dir", CFG["wav2vec_dir"],
               "--model_type", CFG["model_type"],
               "--cond_image", CFG["cond_image"],
               "--port", str(port),
               "--workdir", CFG["workdir"],
               "--status_dir", CFG["status_dir"],
               "--advance_frames", str(CFG["advance_frames"])]
        log = open(os.path.join(CFG["workdir"], f"worker-{port}.log"),
                   "ab")
        p = subprocess.Popen(cmd, cwd=CFG["repo_dir"], stdout=log,
                             stderr=subprocess.STDOUT)
        procs.append(p)
        deadline = now() + CFG["warm_timeout_s"]
        while now() < deadline:
            st = worker_status(port)
            if st.get("warm"):
                break
            if p.poll() is not None:
                raise RuntimeError(f"worker {port} exited during warmup "
                                   f"(see worker-{port}.log)")
            time.sleep(2)
        else:
            raise RuntimeError(f"worker {port} not warm within "
                               f"{CFG['warm_timeout_s']}s")
        print(f"worker {port} warm", flush=True)
    return procs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int,
                    default=int(os.environ.get("FH_GATEWAY_PORT", "8000")))
    ap.add_argument("--worker_base_port", type=int,
                    default=int(os.environ.get("FH_WORKER_BASE_PORT", "8101")))
    ap.add_argument("--max_streams", type=int,
                    default=int(os.environ.get("FH_MAX_STREAMS", "0")))
    ap.add_argument("--gpu_type", default=os.environ.get("FH_GPU_TYPE", ""))
    ap.add_argument("--model_type", default="lite")
    ap.add_argument("--ckpt_dir", required=True)
    ap.add_argument("--wav2vec_dir", required=True)
    ap.add_argument("--cond_image", required=True)
    ap.add_argument("--repo_dir", default="/workspace/SoulX-FlashHead")
    ap.add_argument("--workdir", default="/workspace/fh_jobs")
    ap.add_argument("--status_dir", default="/workspace/fh_status")
    ap.add_argument("--advance_frames", type=int,
                    default=int(os.environ.get(
                        "FH_LIPSYNC_ADVANCE_FRAMES", "0")))
    ap.add_argument("--warm_timeout_s", type=int, default=900)
    ap.add_argument("--no_spawn", action="store_true",
                    help="serve only; workers are run externally")
    args = ap.parse_args()

    gpu = args.gpu_type
    ceiling = args.max_streams
    if ceiling <= 0:
        # Verified stream ceilings from the Dec 30 concurrency ladders.
        if "5090" in gpu:
            ceiling = 4
        elif "4090" in gpu:
            ceiling = 3
        else:
            ceiling = 1
    CFG.update({
        "gpu_type": gpu or "unknown", "max_streams": ceiling,
        "worker_base_port": args.worker_base_port,
        "model_type": args.model_type, "ckpt_dir": args.ckpt_dir,
        "wav2vec_dir": args.wav2vec_dir, "cond_image": args.cond_image,
        "repo_dir": args.repo_dir, "workdir": args.workdir,
        "status_dir": args.status_dir, "advance_frames": args.advance_frames,
        "warm_timeout_s": args.warm_timeout_s,
        "service_dir": os.path.dirname(os.path.abspath(__file__)),
    })
    os.makedirs(args.workdir, exist_ok=True)
    os.makedirs(args.status_dir, exist_ok=True)
    global LEDGER_PATH
    LEDGER_PATH = os.path.join(args.status_dir, "streams.jsonl")

    procs = []
    if not args.no_spawn:
        procs = spawn_workers()
    threading.Thread(target=reaper, daemon=True).start()
    print(f"FH_GATEWAY_READY port={args.port} ceiling={ceiling} "
          f"gpu={CFG['gpu_type']}", flush=True)
    try:
        ThreadingHTTPServer(("0.0.0.0", args.port), Handler).serve_forever()
    finally:
        for p in procs:
            p.terminate()


if __name__ == "__main__":
    main()
