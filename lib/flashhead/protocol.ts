/**
 * FlashHead serving protocol — the client half of the wire contract
 * implemented by services/flashhead/fh_worker.py + fh_gateway.py.
 * Keep the two in lockstep; the worker docstring is the spec.
 */

export interface FrameHeader {
  epoch: number;
  seq: number;
  frameInSentence: number;
  sessionFrame: number;
}

export const FRAME_HEADER_BYTES = 16;

/** Decode the 16-byte big-endian frame header prepended to each JPEG. */
export function decodeFrameHeader(data: ArrayBuffer): FrameHeader | null {
  if (data.byteLength <= FRAME_HEADER_BYTES) return null;
  const v = new DataView(data);
  return {
    epoch: v.getUint32(0),
    seq: v.getUint32(4),
    frameInSentence: v.getUint32(8),
    sessionFrame: v.getUint32(12),
  };
}

export type WorkerEvent =
  | { type: 'ready'; stream_id: string; fps: number; frame_num: number }
  | { type: 'chunk'; seq: number; chunk_ms: number; frames_total: number }
  | { type: 'sentence_done'; seq: number; audio_s: number; frames: number }
  | { type: 'error'; message: string }
  | { type: 'closed' };

export interface Allocation {
  stream_id: string;
  meter_session_id: string;
  worker_port: number;
  gpu: string;
  ceiling: number;
}

/**
 * Public worker WebSocket URL for an allocation. The gateway sits
 * behind RunPod's per-port proxy: https://<pod>-8000.proxy.runpod.net
 * maps to the gateway, and worker <port> is https://<pod>-<port>... —
 * so the worker URL is derived by swapping the port segment of the
 * gateway URL. For a direct (non-proxy) gateway URL the port is set on
 * the host instead.
 */
export function workerWsUrl(gatewayUrl: string, workerPort: number): string {
  const u = new URL(gatewayUrl);
  const proxyHost = u.hostname.match(/^(.+)-\d+(\.proxy\.runpod\.net)$/);
  if (proxyHost) {
    u.hostname = `${proxyHost[1]}-${workerPort}${proxyHost[2]}`;
  } else {
    u.port = String(workerPort);
  }
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  u.pathname = '/';
  u.search = '';
  return u.toString();
}

/** Ask the gateway for a stream slot for a metered session. */
export async function allocateStream(
  gatewayUrl: string,
  meterSessionId: string,
): Promise<Allocation> {
  const res = await fetch(`${gatewayUrl.replace(/\/$/, '')}/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ meter_session_id: meterSessionId }),
  });
  if (res.status === 503) {
    throw new Error('flashhead_at_capacity');
  }
  if (!res.ok) {
    throw new Error(`flashhead_allocate_failed:${res.status}`);
  }
  return (await res.json()) as Allocation;
}

/** Release a stream slot (best-effort; the gateway reaper is the net). */
export async function releaseStream(
  gatewayUrl: string,
  streamId: string,
): Promise<void> {
  try {
    await fetch(`${gatewayUrl.replace(/\/$/, '')}/session/${streamId}`, {
      method: 'DELETE',
    });
  } catch {
    /* the gateway reaper closes orphaned allocations */
  }
}
