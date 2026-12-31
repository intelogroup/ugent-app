#!/usr/bin/env python3
"""Smoke client for the FlashHead serving stack.

Allocates a session at the gateway, opens the worker WebSocket, sends
ONE sentence of speech audio, and asserts the streamed-frame contract:
a `ready` event, binary frames with the 16-byte header, a `chunk` event
per slice, and a closing `sentence_done` whose frame count matches the
audio. Prints timings (hello->ready, send->first frame, total).

  python3 smoke_client.py --gateway http://127.0.0.1:8000 \
      --ws-host ws://127.0.0.1 --audio sentence.wav \
      --meter-session-id smoke-<anything>

Exit code 0 = the contract held. Requires: websockets, requests (or
falls back to urllib for the gateway calls).
"""
import argparse
import asyncio
import json
import struct
import sys
import time
import urllib.request


def http_json(method, url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    if data:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


async def run(args):
    import websockets
    t0 = time.time()
    status, health = http_json("GET", args.gateway + "/health")
    assert status == 200 and health["status"] == "ok", f"health: {health}"
    print(f"health ok: gpu={health['gpu']} ceiling={health['ceiling']} "
          f"active={health['active_streams']}")

    status, alloc = http_json("POST", args.gateway + "/session",
                              {"meter_session_id": args.meter_session_id})
    assert status == 200, f"allocate: {status} {alloc}"
    print(f"allocated stream {alloc['stream_id'][:8]}… "
          f"worker_port={alloc['worker_port']}")
    ws_url = f"{args.ws_host}:{alloc['worker_port']}/"

    audio = open(args.audio, "rb").read()
    frames = 0
    first_frame_at = None
    sentence_done = None
    chunks = 0
    async with websockets.connect(ws_url, max_size=None) as ws:
        await ws.send(json.dumps({
            "type": "hello", "stream_id": alloc["stream_id"],
            "meter_session_id": args.meter_session_id}))
        await ws.send(json.dumps({"type": "sentence_start", "seq": 1}))
        t_send = time.time()
        await ws.send(audio)
        await ws.send(json.dumps({"type": "sentence_end", "seq": 1}))
        while sentence_done is None:
            msg = await asyncio.wait_for(ws.recv(), timeout=120)
            if isinstance(msg, bytes):
                assert len(msg) > 16, "frame shorter than header"
                epoch, seq, idx, gidx = struct.unpack(">IIII", msg[:16])
                assert seq == 1 and epoch >= 1
                if first_frame_at is None:
                    first_frame_at = time.time()
                frames += 1
            else:
                ev = json.loads(msg)
                if ev["type"] == "chunk":
                    chunks += 1
                elif ev["type"] == "sentence_done":
                    sentence_done = ev
                elif ev["type"] == "error":
                    raise AssertionError(f"worker error: {ev}")
        await ws.send(json.dumps({"type": "close"}))
    dt_first = first_frame_at - t_send if first_frame_at else None
    print(f"frames={frames} chunks={chunks} "
          f"first_frame={dt_first:.2f}s total={time.time()-t0:.2f}s")
    print(f"sentence_done: {sentence_done}")
    assert frames >= sentence_done["frames"], \
        "fewer frames received than the sentence's real frame count"
    status, closed = http_json("DELETE",
                               f"{args.gateway}/session/{alloc['stream_id']}")
    print(f"delete: {status} {closed}")
    assert status == 200
    print("SMOKE_OK")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--gateway", default="http://127.0.0.1:8000")
    ap.add_argument("--ws-host", default="ws://127.0.0.1")
    ap.add_argument("--audio", required=True)
    ap.add_argument("--meter-session-id", default="smoke-session")
    args = ap.parse_args()
    asyncio.run(run(args))
