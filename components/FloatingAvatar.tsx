'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { XMarkIcon, PlayIcon, MicrophoneIcon } from '@heroicons/react/24/outline';
import { useCleaAgent } from '@/lib/clea-agent-context';
import { stripMarkdown } from '@/lib/strip-markdown';
import { SentenceStreamer } from '@/lib/flashhead/sentences';
import {
  allocateStream,
  releaseStream,
  workerWsUrl,
  decodeFrameHeader,
  type Allocation,
} from '@/lib/flashhead/protocol';
import { isWavBytes, audioBufferToWav } from '@/lib/flashhead/wav';

const SIZE = 200;

// FlashHead serving gateway base URL (services/flashhead — the pod's
// gateway, e.g. https://<pod>-8000.proxy.runpod.net). Empty = no face
// service configured: the avatar runs voice-only and nothing is metered
// (the meter sells live-face minutes; text + voice are never gated).
const FLASHHEAD_URL = process.env.NEXT_PUBLIC_FLASHHEAD_URL || '';
const FACE_FPS = 25;
// If a sentence's first face frame hasn't arrived within this window
// after its audio is ready, start the audio anyway — voice first beats
// a frozen face when the pod hiccups.
const FIRST_FRAME_WAIT_MS = 600;

// Spoken instantly while the real reply is still computing (RAG + LLM
// generation can take a couple seconds) so the user hears something within
// ~1s instead of staring at silence. Deliberately generic — never references
// message content, so it's safe to fire before we know what the question was.
const FILLER_PHRASES = ['One moment.', 'Let me check that.', 'Give me a second.'];
const FILLER_DELAY_MS = 700;

interface FaceSegment {
  seq: number;
  frames: Map<number, ImageBitmap>;
  done: boolean;
  startCtxTime: number | null;
  firstFrameWaiters: (() => void)[];
  doneWaiters: (() => void)[];
}

export default function FloatingAvatar() {
  const [expanded, setExpanded] = useState(false);
  const [pos, setPos] = useState(() => ({
    x: typeof window === 'undefined' ? 300 : window.innerWidth - SIZE - 24,
    y: 24,
  }));
  const THUMB_SIZE = 64;
  const [thumbPos, setThumbPos] = useState({ x: 300, y: 48 });

  useEffect(() => {
    setThumbPos({ x: window.innerWidth - THUMB_SIZE - 48, y: 48 });
  }, []);
  const videoSrc = '/clea1-avatar-720p.mp4';
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  // Idle video pause/resume is imperative (at the exact talk on/off calls),
  // not an effect on `streaming` — an effect fires a render tick after the
  // opacity change, so the video kept playing live for an extra frame right
  // as the crossfade started, reading as a pop at the transition instant.
  const idleVideoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Transition tracer — off by default, enable with localStorage.clea-avatar-trace='1'.
  const trace = (label: string, extra?: Record<string, number>) => {
    if (typeof window === 'undefined' || window.localStorage?.getItem('clea-avatar-trace') !== '1') return;
    const parts = extra ? ' ' + Object.entries(extra).map(([k, v]) => `${k}=${v.toFixed(3)}`).join(' ') : '';
    console.log(`[avatar-trace] +${performance.now().toFixed(1)}ms ${label}${parts}`);
  };

  const dragRef = useRef<{ startX: number; startY: number; posX: number; posY: number } | null>(null);
  const lastSpokenTextRef = useRef<string | null>(null);
  // Speech queue: SENTENCES, not whole replies. The messages effect cuts
  // the streaming reply into sentences (lib/flashhead/sentences) and
  // enqueues each as it completes, so sentence N renders/plays while the
  // brain is still writing N+1 — the streamed transport that replaces the
  // old whole-reply Wav2Lip clip flow.
  const queueRef = useRef<string[]>([]);
  const pumpingRef = useRef(false);
  // Bumped by every stopSpeaking(). speak() captures the value at entry and
  // bails at each await boundary once it no longer matches — a barge-in
  // landing mid-fetch cancels the stale flow before it can start playing
  // over the reply that replaced it.
  const speechGenRef = useRef(0);
  const statusRef = useRef<string>('ready');

  // Playback: one shared AudioContext; sentences are scheduled back-to-back
  // on a playhead cursor so inter-sentence gaps come only from TTS/render
  // latency, never from element hand-offs.
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playheadRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const getCtx = () => {
    if (!audioCtxRef.current) audioCtxRef.current = new AudioContext();
    if (audioCtxRef.current.state === 'suspended') audioCtxRef.current.resume().catch(() => {});
    return audioCtxRef.current;
  };

  // Next-sentence TTS prefetch: while sentence N plays, sentence N+1's
  // audio is already downloading, so its face render starts immediately
  // when N ends.
  const ttsPrefetchRef = useRef<{ text: string; promise: Promise<ArrayBuffer | null> } | null>(null);
  const fetchTts = (text: string): Promise<ArrayBuffer | null> =>
    fetch('/api/tts-audio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
  const startTtsPrefetch = (text: string) => {
    if (ttsPrefetchRef.current?.text === text) return;
    ttsPrefetchRef.current = { text, promise: fetchTts(text) };
  };

  // ---- FlashHead face session -------------------------------------------
  // Lifecycle, bound to the payments meter (see beginAvatarSession):
  // meter start (402 at cap = no face, ever) -> gateway allocation ->
  // worker WebSocket. Stop, surface-leave, or an unexpected socket drop
  // all close the meter — a dropped connection must never leave orphan
  // minutes accruing against a face nobody is watching.
  const faceWsRef = useRef<WebSocket | null>(null);
  const allocationRef = useRef<Allocation | null>(null);
  const faceStateRef = useRef<'down' | 'connecting' | 'live'>('down');
  const faceSeqRef = useRef(0);
  const faceEpochRef = useRef(0);
  const faceIntentionalCloseRef = useRef(false);
  const segmentsRef = useRef<Map<number, FaceSegment>>(new Map());
  const paintSegRef = useRef<FaceSegment | null>(null);
  const paintRafRef = useRef<number | null>(null);
  const [faceNotice, setFaceNotice] = useState<string | null>(null);

  const closeFaceSocket = () => {
    faceIntentionalCloseRef.current = true;
    const ws = faceWsRef.current;
    faceWsRef.current = null;
    if (ws) {
      ws.onclose = null;
      ws.onerror = null;
      try { ws.close(); } catch { /* noop */ }
    }
    const alloc = allocationRef.current;
    allocationRef.current = null;
    faceStateRef.current = 'down';
    if (alloc && FLASHHEAD_URL) void releaseStream(FLASHHEAD_URL, alloc.stream_id);
  };

  const handleFaceDrop = () => {
    // The worker socket died on its own (pod hiccup, network). Close the
    // meter NOW — minutes must not accrue against a dead face — release
    // the slot, and keep Clea going voice-only.
    faceWsRef.current = null;
    allocationRef.current = null;
    faceStateRef.current = 'down';
    trace('face-drop');
    setFaceNotice('Live face disconnected — voice and text continue.');
    stopAvatarSession();
  };

  const connectFace = async (meterSessionId: string): Promise<boolean> => {
    if (!FLASHHEAD_URL) return false;
    faceStateRef.current = 'connecting';
    let alloc: Allocation;
    try {
      alloc = await allocateStream(FLASHHEAD_URL, meterSessionId);
    } catch (err) {
      // 503 = every stream slot busy (honest admission control at the
      // card's verified ceiling); anything else = gateway unreachable.
      setFaceNotice(
        err instanceof Error && err.message === 'flashhead_at_capacity'
          ? 'Clea’s live face is busy with other students right now — voice and text still work.'
          : 'Live face is unavailable right now — voice and text still work.',
      );
      faceStateRef.current = 'down';
      return false;
    }
    allocationRef.current = alloc;
    const ws = new WebSocket(workerWsUrl(FLASHHEAD_URL, alloc.worker_port));
    ws.binaryType = 'arraybuffer';
    faceWsRef.current = ws;
    faceIntentionalCloseRef.current = false;
    const ready = new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), 20000);
      ws.onmessage = (ev) => {
        if (typeof ev.data === 'string') {
          try {
            const j = JSON.parse(ev.data) as { type?: string };
            if (j.type === 'ready') {
              clearTimeout(timer);
              resolve(true);
              // Rebind to the full session handler once ready.
              ws.onmessage = onFaceMessage;
            } else if (j.type === 'error') {
              clearTimeout(timer);
              resolve(false);
            }
          } catch { /* ignore */ }
          return;
        }
        onFaceMessage(ev);
      };
      ws.onerror = () => { clearTimeout(timer); resolve(false); };
      ws.onclose = () => { clearTimeout(timer); resolve(false); };
    });
    ws.onopen = () => {
      ws.send(JSON.stringify({
        type: 'hello',
        stream_id: alloc.stream_id,
        meter_session_id: meterSessionId,
      }));
    };
    const ok = await ready;
    if (!ok) {
      closeFaceSocket();
      return false;
    }
    // From here, an unexpected close is a mid-session drop.
    ws.onclose = () => { if (!faceIntentionalCloseRef.current) handleFaceDrop(); };
    ws.onerror = () => { if (!faceIntentionalCloseRef.current) handleFaceDrop(); };
    faceStateRef.current = 'live';
    trace('face-live', { port: alloc.worker_port });
    return true;
  };

  const onFaceMessage = (ev: MessageEvent) => {
    if (typeof ev.data === 'string') {
      try {
        const j = JSON.parse(ev.data) as {
          type?: string; seq?: number; message?: string;
        };
        if (j.type === 'sentence_done' && typeof j.seq === 'number') {
          const seg = segmentsRef.current.get(j.seq);
          if (seg) {
            seg.done = true;
            for (const w of seg.doneWaiters.splice(0)) w();
          }
        } else if (j.type === 'error') {
          console.error('[flashhead] worker error', j.message);
        }
      } catch { /* ignore */ }
      return;
    }
    const data = ev.data as ArrayBuffer;
    const header = decodeFrameHeader(data);
    if (!header) return;
    if (header.epoch !== 0 && faceEpochRef.current !== 0 && header.epoch < faceEpochRef.current) return;
    faceEpochRef.current = Math.max(faceEpochRef.current, header.epoch);
    const seg = segmentsRef.current.get(header.seq);
    if (!seg) return; // frame for an interrupted/finished sentence
    createImageBitmap(new Blob([data.slice(16)], { type: 'image/jpeg' }))
      .then((bitmap) => {
        seg.frames.set(header.frameInSentence, bitmap);
        if (seg.frames.size === 1) {
          for (const w of seg.firstFrameWaiters.splice(0)) w();
        }
      })
      .catch(() => {});
  };

  // ---- Metered avatar session (payments) --------------------------------
  const avatarSessionIdRef = useRef<string | null>(null);
  const avatarSessionStateRef = useRef<'idle' | 'starting' | 'live' | 'blocked'>('idle');
  const avatarSurfaceGenRef = useRef(0);
  const [avatarCapMessage, setAvatarCapMessage] = useState<string | null>(null);

  const beginAvatarSession = async () => {
    if (!FLASHHEAD_URL) return; // voice-only surface: nothing to meter
    if (avatarSessionStateRef.current === 'starting' || avatarSessionStateRef.current === 'live') return;
    if (avatarSessionStateRef.current === 'blocked') return;
    avatarSessionStateRef.current = 'starting';
    const gen = avatarSurfaceGenRef.current;
    let sessionId: string | null = null;
    try {
      const res = await fetch('/api/avatar-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start' }),
      });
      if (res.status === 402) {
        const data = (await res.json().catch(() => null)) as { message?: string } | null;
        if (gen === avatarSurfaceGenRef.current) {
          avatarSessionStateRef.current = 'blocked';
          setAvatarCapMessage(
            data?.message ??
              'You have used all of your live avatar minutes for now. Text-mode Clea and the quiz are still available.',
          );
        }
        return; // at cap: the face never starts; text + voice keep working
      }
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as { sessionId?: string } | null;
        sessionId = data?.sessionId ?? null;
      }
    } catch { /* metering unreachable — fail closed below via connectFace */ }
    if (gen !== avatarSurfaceGenRef.current) {
      // The surface changed while the start was in flight — close the
      // just-opened session instead of leaking it.
      if (sessionId) {
        fetch('/api/avatar-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'stop', sessionId }),
          keepalive: true,
        }).catch(() => {});
      }
      avatarSessionStateRef.current = 'idle';
      return;
    }
    if (!sessionId) {
      // No meter session, no face — never run the face unmetered.
      avatarSessionStateRef.current = 'idle';
      setFaceNotice('Live face is unavailable right now — voice and text still work.');
      return;
    }
    avatarSessionIdRef.current = sessionId;
    const faceOk = await connectFace(sessionId);
    if (gen !== avatarSurfaceGenRef.current) {
      stopAvatarSession();
      return;
    }
    if (!faceOk) {
      // The face never started (capacity / gateway down): close the meter
      // we just opened so the user is never billed for voice-only time.
      stopAvatarSession();
      return;
    }
    avatarSessionStateRef.current = 'live';
    setAvatarCapMessage(null);
    setFaceNotice(null);
  };

  const stopAvatarSession = () => {
    avatarSurfaceGenRef.current++;
    closeFaceSocket();
    const id = avatarSessionIdRef.current;
    avatarSessionIdRef.current = null;
    // Reset to idle (including from 'blocked') so the next surface-take
    // re-checks with the server — the server is the source of truth, and a
    // user who just upgraded must not stay blocked by a stale client flag.
    avatarSessionStateRef.current = 'idle';
    if (!id) return;
    fetch('/api/avatar-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'stop', sessionId: id }),
      keepalive: true,
    }).catch(() => {});
  };

  // ---- Playback ----------------------------------------------------------

  const endTalkVisual = () => {
    if (paintRafRef.current) { cancelAnimationFrame(paintRafRef.current); paintRafRef.current = null; }
    paintSegRef.current = null;
    trace('talk-off');
    idleVideoRef.current?.play().catch(() => {});
    setStreaming(false);
    setIsSpeaking(false);
  };

  const startPaintLoop = () => {
    if (paintRafRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas) {
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== SIZE * dpr) {
        canvas.width = SIZE * dpr;
        canvas.height = SIZE * dpr;
      }
    }
    // Seed the canvas with the current idle frame before the first face
    // frame paints — otherwise the freshly-sized (blank) canvas fades in
    // dark for the frames it takes the stream to catch up.
    const idleVideo = idleVideoRef.current;
    if (ctx && canvas && idleVideo && idleVideo.videoWidth) {
      const scale = Math.max(canvas.width / idleVideo.videoWidth, canvas.height / idleVideo.videoHeight);
      const sw = canvas.width / scale;
      const sh = canvas.height / scale;
      ctx.drawImage(idleVideo, (idleVideo.videoWidth - sw) / 2, (idleVideo.videoHeight - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
    }
    let lastDrawnIdx = -1;
    const paint = () => {
      paintRafRef.current = requestAnimationFrame(paint);
      const seg = paintSegRef.current;
      const c = canvasRef.current;
      const cx = c?.getContext('2d');
      if (!seg || !c || !cx || seg.startCtxTime === null || !audioCtxRef.current) return;
      const elapsed = audioCtxRef.current.currentTime - seg.startCtxTime;
      if (elapsed < 0) return;
      const wantIdx = Math.floor(elapsed * FACE_FPS);
      const bitmap = seg.frames.get(wantIdx) ?? seg.frames.get(lastDrawnIdx);
      if (!bitmap) return;
      const scale = Math.max(c.width / bitmap.width, c.height / bitmap.height);
      const sw = c.width / scale;
      const sh = c.height / scale;
      cx.drawImage(bitmap, (bitmap.width - sw) / 2, (bitmap.height - sh) / 2, sw, sh, 0, 0, c.width, c.height);
      if (seg.frames.has(wantIdx)) lastDrawnIdx = wantIdx;
    };
    paintRafRef.current = requestAnimationFrame(paint);
  };

  const speak = async (rawText: string) => {
    const gen = speechGenRef.current;
    const stale = () => gen !== speechGenRef.current;
    const text = stripMarkdown(rawText).trim();
    if (!text) return;
    lastSpokenTextRef.current = text;
    setLoading(true);
    const t0 = performance.now();
    try {
      // TTS for this sentence (prefetched by the pump when possible).
      let raw: ArrayBuffer | null;
      if (ttsPrefetchRef.current?.text === text) {
        raw = await ttsPrefetchRef.current.promise;
        ttsPrefetchRef.current = null;
      } else {
        raw = await fetchTts(text);
      }
      if (stale()) return;
      if (!raw) throw new Error('tts-audio failed');
      const ctx = getCtx();
      const buffer = await ctx.decodeAudioData(raw.slice(0));
      if (stale()) return;

      const faceLive = faceStateRef.current === 'live' && faceWsRef.current?.readyState === WebSocket.OPEN;
      let seg: FaceSegment | null = null;
      if (faceLive) {
        const seq = ++faceSeqRef.current;
        seg = {
          seq, frames: new Map(), done: false, startCtxTime: null,
          firstFrameWaiters: [], doneWaiters: [],
        };
        segmentsRef.current.set(seq, seg);
        const ws = faceWsRef.current!;
        ws.send(JSON.stringify({ type: 'sentence_start', seq }));
        ws.send(isWavBytes(new Uint8Array(raw)) ? raw : audioBufferToWav(buffer));
        ws.send(JSON.stringify({ type: 'sentence_end', seq }));
      }

      // Schedule this sentence at the playhead. If it would start almost
      // immediately and the face is live, first wait briefly for its
      // first frame so voice and face start together.
      const now = ctx.currentTime;
      let startAt = Math.max(playheadRef.current, now + 0.05);
      if (seg && startAt - now < 0.3) {
        await Promise.race([
          new Promise<void>((r) => seg!.firstFrameWaiters.push(r)),
          new Promise<void>((r) => setTimeout(r, FIRST_FRAME_WAIT_MS)),
        ]);
        if (stale()) return;
        startAt = Math.max(playheadRef.current, ctx.currentTime + 0.05);
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      let resolveEnded: () => void = () => {};
      const ended = new Promise<void>((r) => { resolveEnded = r; });
      source.onended = () => {
        activeSourcesRef.current.delete(source);
        resolveEnded();
      };
      activeSourcesRef.current.add(source);
      source.start(startAt);
      playheadRef.current = startAt + buffer.duration;
      setLatencyMs(performance.now() - t0);
      setIsSpeaking(true);
      if (seg) {
        seg.startCtxTime = startAt;
        paintSegRef.current = seg;
        if (!streaming) {
          trace('talk-on');
          idleVideoRef.current?.pause();
          setStreaming(true);
        }
        startPaintLoop();
      }
      await ended;
      // Give the face a short grace to deliver the sentence's tail frames
      // so the canvas doesn't cut the last syllable's mouth shapes.
      if (seg && !seg.done && !stale()) {
        await Promise.race([
          new Promise<void>((r) => seg!.doneWaiters.push(r)),
          new Promise<void>((r) => setTimeout(r, 500)),
        ]);
      }
      if (seg) {
        for (const bmp of seg.frames.values()) bmp.close();
        segmentsRef.current.delete(seg.seq);
        if (paintSegRef.current === seg) paintSegRef.current = null;
      }
    } catch (err) {
      console.error('speak failed', err);
      setLatencyMs(-1);
    } finally {
      setLoading(false);
    }
  };

  // Called at the top of interrupts too, so it must NOT clear queueRef —
  // callers that want a full interrupt clear the queue themselves first.
  const stopSpeaking = () => {
    speechGenRef.current++;
    for (const s of activeSourcesRef.current) {
      try { s.stop(); } catch { /* already ended */ }
    }
    activeSourcesRef.current.clear();
    playheadRef.current = 0;
    ttsPrefetchRef.current = null;
    if (faceStateRef.current === 'live' && faceWsRef.current?.readyState === WebSocket.OPEN) {
      // Barge-in: the worker bumps its epoch and drops queued audio; the
      // socket (and the metered session) stay open for the next reply.
      faceWsRef.current.send(JSON.stringify({ type: 'interrupt' }));
    }
    for (const seg of segmentsRef.current.values()) {
      for (const bmp of seg.frames.values()) bmp.close();
    }
    segmentsRef.current.clear();
    paintSegRef.current = null;
    endTalkVisual();
  };

  const replayLast = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (lastSpokenTextRef.current) {
      interruptSpeech();
      enqueueSpeech(lastSpokenTextRef.current);
    }
  };

  const runTtsStream = (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = window.prompt('Text for Clea to say:', 'Hello, welcome back to Ugent. Ready to study?');
    if (text) {
      interruptSpeech();
      enqueueSpeech(text);
    }
  };

  const {
    messages,
    status,
    micActive,
    toggleMic,
    micModelLoading,
    voiceSurface,
    setVoiceSurface,
    setIsSpeaking,
    registerSpeechInterrupt,
  } = useCleaAgent();
  const lastSpokenIdRef = useRef<string | null>(null);
  const hasSeenInitialMessagesRef = useRef(false);
  // Which assistant message is currently forming or playing. A fresh reply
  // interrupts older playback instead of stacking audio over it.
  const activeMessageIdRef = useRef<string | null>(null);
  const fillerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fillerFiredRef = useRef(false);
  // Incremental sentence feed for the currently-streaming assistant
  // message: deltas go in, completed sentences come out and are enqueued
  // immediately — first speech no longer waits for the full reply.
  const streamFeedRef = useRef<{
    id: string;
    streamer: SentenceStreamer;
    fed: number;
  } | null>(null);

  const pumpQueue = async () => {
    if (pumpingRef.current) return;
    pumpingRef.current = true;
    try {
      while (queueRef.current.length > 0) {
        const next = queueRef.current[0];
        const following = queueRef.current[1];
        if (following) startTtsPrefetch(following);
        queueRef.current.shift();
        await speak(next);
      }
    } finally {
      pumpingRef.current = false;
      // While the brain is still streaming, more sentences are coming —
      // hold the last face frame instead of crossfading to idle between
      // bursts. The stream-end branch of the messages effect ends the
      // talk visual when the reply is complete and the queue is dry.
      if (statusRef.current !== 'streaming') endTalkVisual();
    }
  };

  const enqueueSpeech = (text: string) => {
    queueRef.current.push(text);
    void pumpQueue();
  };

  const cancelFillerTimer = () => {
    if (fillerTimerRef.current) clearTimeout(fillerTimerRef.current);
    fillerTimerRef.current = null;
  };

  useEffect(() => {
    statusRef.current = status;
    // Skip the very first non-empty messages snapshot — that's history
    // restored from disk on mount, not a fresh reply to speak aloud.
    if (!hasSeenInitialMessagesRef.current) {
      if (messages.length > 0) {
        hasSeenInitialMessagesRef.current = true;
        lastSpokenIdRef.current = messages[messages.length - 1]?.id ?? null;
      }
      return;
    }

    // Only the surface the user is actually looking at speaks — a reply
    // sent from the plain text chat (or while the orb owns voice) must
    // stay silent here, otherwise text replies get spoken unexpectedly.
    if (voiceSurface !== 'avatar') {
      cancelFillerTimer();
      return;
    }

    // Arm a filler ack the moment a turn is submitted, in case the real
    // reply (RAG + LLM generation) takes a while — cancelled below as soon
    // as real text shows up, or here once the turn resolves/errors.
    if (status === 'submitted' && !fillerTimerRef.current && !fillerFiredRef.current) {
      fillerTimerRef.current = setTimeout(() => {
        fillerTimerRef.current = null;
        fillerFiredRef.current = true;
        enqueueSpeech(FILLER_PHRASES[Math.floor(Math.random() * FILLER_PHRASES.length)]);
      }, FILLER_DELAY_MS);
    }
    if (status === 'ready' || status === 'error') {
      cancelFillerTimer();
      fillerFiredRef.current = false;
    }

    const last = messages[messages.length - 1];
    if (!last || last.role !== 'assistant') return;
    if (last.id === lastSpokenIdRef.current && status !== 'streaming') return;

    const text = last.parts
      .filter((part) => part.type === 'text')
      .map((part) => (part as { text: string }).text)
      .join('');
    const hasRealText = text.trim().length > 0;
    // Real content arrived — the filler (if it hasn't fired yet) is no
    // longer needed. If it already fired and is playing, interruptSpeech()
    // below (new message id vs activeMessageIdRef) cuts it over cleanly.
    if (hasRealText) cancelFillerTimer();

    if (last.id !== activeMessageIdRef.current) {
      interruptSpeech();
      activeMessageIdRef.current = last.id;
      streamFeedRef.current = {
        id: last.id,
        streamer: new SentenceStreamer(),
        fed: 0,
      };
    }
    const feed = streamFeedRef.current;
    if (!feed || feed.id !== last.id) return;

    if (status === 'streaming') {
      // Feed only the new delta; completed sentences enqueue immediately.
      const delta = text.slice(feed.fed);
      feed.fed = text.length;
      if (delta) {
        for (const sentence of feed.streamer.push(delta)) {
          enqueueSpeech(sentence);
        }
      }
      return;
    }

    // Stream finished: flush whatever the cutter still holds (the final
    // sentence usually has no following whitespace to confirm its end).
    const rest = [...feed.streamer.push(text.slice(feed.fed)), ...feed.streamer.flush()];
    streamFeedRef.current = null;
    for (const sentence of rest) enqueueSpeech(sentence);
    lastSpokenIdRef.current = last.id;
    if (rest.length === 0 && !pumpingRef.current && queueRef.current.length === 0) {
      endTalkVisual();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, status, voiceSurface]);

  // Stop any in-flight speech as soon as this widget loses (or never
  // holds) the voice surface — e.g. the orb takes over — and on unmount.
  // Leaving the surface also stops the metered avatar session and closes
  // the face socket: no orphan minutes.
  const interruptSpeech = () => {
    queueRef.current = [];
    streamFeedRef.current = null;
    stopSpeaking();
  };

  useEffect(() => {
    if (voiceSurface === 'avatar') {
      // Metered session first: the face socket opens only after the
      // server opens an avatar session. At the minute cap the server 402s
      // and the face never starts.
      // (set-state-in-effect: beginAvatarSession only sets state after an
      // awaited fetch — the rule cannot see across the async boundary.)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void beginAvatarSession();
    } else {
      cancelFillerTimer();
      interruptSpeech();
      stopAvatarSession();
    }
    return () => {
      cancelFillerTimer();
      interruptSpeech();
      stopAvatarSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceSurface]);

  // Let the mic's barge-in detector kill this widget's TTS the moment it
  // fires — only while this widget actually owns the voice surface, so a
  // barge-in never reaches into a surface that isn't speaking.
  useEffect(() => {
    if (voiceSurface !== 'avatar') return;
    registerSpeechInterrupt(interruptSpeech);
    return () => registerSpeechInterrupt(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceSurface]);

  // The orb taking the voice surface means the widget itself must close,
  // not just go silent — otherwise both would sit open at once.
  useEffect(() => {
    if (expanded && voiceSurface === 'orb') setExpanded(false);
  }, [expanded, voiceSurface]);

  const clampPos = (x: number, y: number) => ({
    x: Math.min(Math.max(x, 0), window.innerWidth - SIZE),
    y: Math.min(Math.max(y, 0), window.innerHeight - SIZE),
  });

  // Thumbnail is itself a <button>, so `closest('button')` would always match
  // and block dragging — track movement distance instead and let onClick
  // check draggedRef to tell a real drag from a plain click.
  const draggedRef = useRef(false);

  const handleDragStart = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    draggedRef.current = false;
    dragRef.current = { startX: e.clientX, startY: e.clientY, posX: pos.x, posY: pos.y };
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      if (Math.abs(ev.clientX - dragRef.current.startX) > 3 || Math.abs(ev.clientY - dragRef.current.startY) > 3) {
        draggedRef.current = true;
      }
      // bottom-anchored: mouse moving down should shrink `bottom`, not grow it
      setPos(
        clampPos(
          dragRef.current.posX + ev.clientX - dragRef.current.startX,
          dragRef.current.posY - (ev.clientY - dragRef.current.startY),
        ),
      );
    };
    const onUp = () => {
      dragRef.current = null;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const t = e.touches[0];
    draggedRef.current = false;
    dragRef.current = { startX: t.clientX, startY: t.clientY, posX: pos.x, posY: pos.y };
    const onMove = (ev: TouchEvent) => {
      if (!dragRef.current) return;
      if (Math.abs(ev.touches[0].clientX - dragRef.current.startX) > 3 || Math.abs(ev.touches[0].clientY - dragRef.current.startY) > 3) {
        draggedRef.current = true;
      }
      setPos(
        clampPos(
          dragRef.current.posX + ev.touches[0].clientX - dragRef.current.startX,
          dragRef.current.posY - (ev.touches[0].clientY - dragRef.current.startY),
        ),
      );
    };
    const onEnd = () => {
      dragRef.current = null;
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
    };
    document.addEventListener('touchmove', onMove);
    document.addEventListener('touchend', onEnd);
  };

  const clampThumbPos = (x: number, y: number) => ({
    x: Math.min(Math.max(x, 0), window.innerWidth - THUMB_SIZE),
    y: Math.min(Math.max(y, 0), window.innerHeight - THUMB_SIZE),
  });

  const handleThumbDragStart = (e: React.MouseEvent) => {
    draggedRef.current = false;
    dragRef.current = { startX: e.clientX, startY: e.clientY, posX: thumbPos.x, posY: thumbPos.y };
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      if (Math.abs(ev.clientX - dragRef.current.startX) > 3 || Math.abs(ev.clientY - dragRef.current.startY) > 3) {
        draggedRef.current = true;
      }
      setThumbPos(
        clampThumbPos(
          dragRef.current.posX + ev.clientX - dragRef.current.startX,
          dragRef.current.posY + (ev.clientY - dragRef.current.startY),
        ),
      );
    };
    const onUp = () => {
      dragRef.current = null;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  const handleThumbTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    draggedRef.current = false;
    dragRef.current = { startX: t.clientX, startY: t.clientY, posX: thumbPos.x, posY: thumbPos.y };
    const onMove = (ev: TouchEvent) => {
      if (!dragRef.current) return;
      if (Math.abs(ev.touches[0].clientX - dragRef.current.startX) > 3 || Math.abs(ev.touches[0].clientY - dragRef.current.startY) > 3) {
        draggedRef.current = true;
      }
      setThumbPos(
        clampThumbPos(
          dragRef.current.posX + ev.touches[0].clientX - dragRef.current.startX,
          dragRef.current.posY + (ev.touches[0].clientY - dragRef.current.startY),
        ),
      );
    };
    const onEnd = () => {
      dragRef.current = null;
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
    };
    document.addEventListener('touchmove', onMove);
    document.addEventListener('touchend', onEnd);
  };

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => {
          if (draggedRef.current) return;
          setExpanded(true);
          setVoiceSurface('avatar');
        }}
        onMouseDown={handleThumbDragStart}
        onTouchStart={handleThumbTouchStart}
        aria-label="Open Clea avatar"
        style={{ left: thumbPos.x, top: thumbPos.y }}
        className="fixed z-50 hidden h-16 w-16 cursor-grab touch-none select-none overflow-hidden rounded-full border-2 border-white shadow-lg transition hover:scale-105 active:cursor-grabbing lg:block"
      >
        <Image src="/clea1-avatar-photo.png" alt="Clea" width={64} height={64} className="h-full w-full object-cover" draggable={false} />
      </button>
    );
  }

  return (
    <div
      className="fixed z-50 cursor-grab touch-none select-none active:cursor-grabbing"
      style={{ left: pos.x, bottom: pos.y, width: SIZE, height: SIZE }}
      onMouseDown={handleDragStart}
      onTouchStart={handleTouchStart}
    >
      <div className="relative h-full w-full">
        {/* Circular clip lives on its own layer — corner-positioned buttons below sit
            outside this mask so they aren't clipped by the rounded-full circle. */}
        <div className="absolute inset-0 overflow-hidden rounded-full border-2 border-white shadow-2xl bg-neutral-800">
          {/* Idle video is the always-opaque BOTTOM layer; only the canvas on
              top fades. Fading both at once (idle 0->1, canvas 1->0) made each
              pass through ~0.5 opacity mid-transition, and 0.5-over-0.5 alpha
              compositing sums to less than full opacity against this div's bg —
              a visible brightness dip that read as a "light change". Keeping the
              bottom opaque removes the dip. NOTE: the old Wav2Lip flow also
              seek-matched idle to the last live frame (idle was the same clip
              as the face source); FlashHead renders from a still photo, so no
              such alignment exists — idle is paused under the opaque canvas
              during talk and simply resumes on talk-off. */}
          <video
            ref={idleVideoRef}
            key={videoSrc}
            src={videoSrc}
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 h-full w-full object-cover"
            style={{ opacity: 1 }}
          />
          <canvas
            ref={canvasRef}
            width={SIZE}
            height={SIZE}
            className="absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ease-in-out"
            style={{ opacity: streaming ? 1 : 0 }}
          />
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded(false);
            if (voiceSurface === 'avatar') setVoiceSurface(null);
          }}
          aria-label="Close avatar"
          className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70"
        >
          <XMarkIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={replayLast}
          disabled={loading || !lastSpokenTextRef.current}
          aria-label="Replay last reply"
          className="absolute bottom-1 left-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 disabled:opacity-50"
        >
          <PlayIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleMic();
          }}
          disabled={micModelLoading}
          aria-label={micModelLoading ? 'Loading voice model' : micActive ? 'Stop listening' : 'Start listening'}
          aria-pressed={micActive}
          className={`absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full text-white transition disabled:cursor-wait disabled:opacity-50 ${
            micActive ? 'bg-primary-600' : 'bg-black/50 hover:bg-black/70'
          }`}
        >
          <MicrophoneIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={runTtsStream}
          disabled={loading}
          aria-label="Speak custom text (dev test)"
          className="absolute bottom-1 left-8 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 disabled:opacity-50"
        >
          <PlayIcon className="h-3.5 w-3.5 rotate-90" />
        </button>
      </div>
      {(loading || latencyMs !== null) && (
        <div className="absolute -bottom-6 left-0 w-full text-center text-xs font-medium text-neutral-700">
          {loading ? 'syncing...' : latencyMs === -1 ? 'failed (server down?)' : `${latencyMs!.toFixed(0)}ms`}
        </div>
      )}
      {avatarCapMessage && (
        <div
          role="alert"
          className="absolute -bottom-6 left-1/2 w-64 -translate-x-1/2 rounded-lg bg-neutral-900 px-3 py-2 text-center text-xs font-medium text-white shadow-xl"
        >
          {avatarCapMessage}
        </div>
      )}
      {faceNotice && !avatarCapMessage && (
        <div
          role="status"
          className="absolute -bottom-6 left-1/2 w-64 -translate-x-1/2 rounded-lg bg-neutral-900 px-3 py-2 text-center text-xs font-medium text-white shadow-xl"
        >
          {faceNotice}
        </div>
      )}
    </div>
  );
}
