'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  BoltIcon,
  CheckIcon,
  ClipboardIcon,
  EyeIcon,
  EyeSlashIcon,
  MicrophoneIcon,
  PaperAirplaneIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import CleaLiveOrb from './CleaLiveOrb';
import { useWatch } from '@/lib/watch-context';
import { useCleaAgent } from '@/lib/clea-agent-context';
import { stripMarkdown } from '@/lib/strip-markdown';
import {
  groundingOf,
  messageTextOf,
  shownImagesOf,
  verdictsOf,
} from '@/lib/clea-message';
import { AVATAR_TILE_SLOT_ID } from '@/lib/avatar-tile';
import { CleaFigures, CleaFigureReference } from './clea/CleaFigures';
import { CleaVerdict } from './clea/CleaVerdict';

type CleaMode = 'closed' | 'chat' | 'live';

/**
 * Clea's conversation surface — ONE implementation, two homes (UI revamp,
 * Ruling 4):
 *  - variant "floating" (default): the quick-access widget mounted by
 *    DashboardLayout on every app page — launcher bubble + panel.
 *  - variant "page": the full surface hosted by app/clea/page.tsx —
 *    always open, split view: transcript in the reading column, the
 *    figure column beside it (show_image results render there through
 *    the Figure primitive; the widget renders them inline instead).
 * Both share the same agent state (lib/clea-agent-context), the same
 * message/figure/verdict rendering, and the same avatar tile slot: when
 * the avatar owns the voice surface, FloatingAvatar portals its
 * contained tile into the slot at the head of the conversation and the
 * transcript flows below it (Ruling 8).
 */
export default function CleaChat({ variant = 'floating' }: { variant?: 'floating' | 'page' }) {
  const { watchEnabled, toggleWatch, activity } = useWatch();
  const {
    messages, sendMessage, status, micActive, toggleMic, micModelLoading, voiceSurface, setVoiceSurface,
    setMessages, id: chatId, quickCorrect, setIsSpeaking, registerSpeechInterrupt,
  } = useCleaAgent();
  const [mode, setMode] = useState<CleaMode>('closed');
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [ttsId, setTtsId] = useState<string | null>(null);
  const [autoPlay, setAutoPlay] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('clea-autoplay-tts') === '1';
  });
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const isPage = variant === 'page';

  useEffect(() => {
    if (typeof scrollRef.current?.scrollTo !== 'function') return;
    scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, status, mode]);

  useEffect(() => {
    if (mode === 'closed' || isPage) return;
    if (mode === 'chat') inputRef.current?.focus();

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        leaveLive();
        setMode('closed');
        if (micActive) toggleMic();
      }
    };

    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, isPage]);

  // Releases the orb's voice-surface claim, but only if it still holds it —
  // the avatar may have taken it over in the meantime, and this must not
  // clobber that.
  const leaveLive = () => {
    if (voiceSurface === 'orb') setVoiceSurface(null);
  };

  const closeClea = () => {
    leaveLive();
    // Closing the conversation also releases the avatar surface, so its
    // metered session stops instead of running against a hidden tile.
    if (voiceSurface === 'avatar') setVoiceSurface(null);
    setMode('closed');
    if (micActive) toggleMic();
  };

  // The avatar tile lives inside this surface (the slot below). When the
  // avatar takes the voice surface — its launcher, anywhere in the app —
  // the widget opens to hold the tile; the transcript stays one glance
  // below it, never underneath it.
  useEffect(() => {
    if (!isPage && voiceSurface === 'avatar' && mode === 'closed') {
      setMode('chat');
    }
  }, [isPage, voiceSurface, mode]);

  const [orbPos, setOrbPos] = useState({ x: 300, y: 100 });
  const dragRef = useRef<{ startX: number; startY: number; posX: number; posY: number } | null>(null);

  const startLive = () => {
    setMode('live');
    setVoiceSurface('orb');
    if (!micActive) toggleMic();
  };

  // The avatar taking the voice surface means live mode must close, not
  // just fall silent — otherwise both widgets would sit open at once.
  useEffect(() => {
    if (mode === 'live' && voiceSurface === 'avatar') {
      setMode('chat');
      if (micActive) toggleMic();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, voiceSurface]);

  const handleDragStart = (e: React.MouseEvent) => {
    dragRef.current = { startX: e.clientX, startY: e.clientY, posX: orbPos.x, posY: orbPos.y };
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      setOrbPos({
        x: dragRef.current.posX + ev.clientX - dragRef.current.startX,
        y: dragRef.current.posY + ev.clientY - dragRef.current.startY,
      });
    };
    const onUp = () => { dragRef.current = null; document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    dragRef.current = { startX: t.clientX, startY: t.clientY, posX: orbPos.x, posY: orbPos.y };
    const onMove = (ev: TouchEvent) => {
      if (!dragRef.current) return;
      setOrbPos({
        x: dragRef.current.posX + ev.touches[0].clientX - dragRef.current.startX,
        y: dragRef.current.posY + ev.touches[0].clientY - dragRef.current.startY,
      });
    };
    const onEnd = () => { dragRef.current = null; document.removeEventListener('touchmove', onMove); document.removeEventListener('touchend', onEnd); };
    document.addEventListener('touchmove', onMove);
    document.addEventListener('touchend', onEnd);
  };

  const handleSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    const corrected = await quickCorrect(text);
    sendMessage({ text: corrected });
  };

  function getMessageText(message: (typeof messages)[number]): string {
    return messageTextOf(message);
  }

  const copyMessage = (message: (typeof messages)[number], key: string) => {
    navigator.clipboard.writeText(getMessageText(message));
    setCopiedId(key);
    setTimeout(() => setCopiedId((current) => (current === key ? null : current)), 1500);
  };

  const playingKeyRef = useRef<string | null>(null);
  // Single-slot cache — a replay of the message just played reuses this
  // object URL instead of re-hitting ElevenLabs. Only ever holds the most
  // recent clip: a new one lands, the old one is revoked, so this never
  // accumulates across a chat session.
  const audioCacheRef = useRef<{ key: string; url: string } | null>(null);
  useEffect(() => () => { if (audioCacheRef.current) URL.revokeObjectURL(audioCacheRef.current.url); }, []);

  const playMessage = async (text: string, key: string) => {
    // Guards against a double-click firing before the `disabled` prop's
    // re-render lands — setTtsId alone isn't synchronous enough to block it.
    if (playingKeyRef.current === key) return;
    playingKeyRef.current = key;
    setTtsId(key);
    const clearTts = () => {
      if (playingKeyRef.current === key) playingKeyRef.current = null;
      setTtsId((current) => (current === key ? null : current));
      setIsSpeaking(false);
      registerSpeechInterrupt(null);
    };

    // Registers this playback with the shared isSpeaking/barge-in contract
    // (lib/clea-agent-context.tsx) so useWhisperMic's VAD treats it as Clea
    // talking instead of stray input, and a real user barge-in stops it —
    // without this, autoplay while the mic is on either gets picked back up
    // as a garbled "user" turn or fights the mic's own state.
    const runAudio = async (audio: HTMLAudioElement) => {
      audio.onended = clearTts;
      audio.onerror = clearTts;
      setIsSpeaking(true);
      registerSpeechInterrupt(() => { audio.pause(); clearTts(); });
      try {
        await audio.play();
      } catch {
        clearTts();
      }
    };

    const cached = audioCacheRef.current;
    if (cached?.key === key) {
      await runAudio(new Audio(cached.url));
      return;
    }

    try {
      const res = await fetch('/api/tts-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) { clearTts(); return; }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (audioCacheRef.current) URL.revokeObjectURL(audioCacheRef.current.url);
      audioCacheRef.current = { key, url };
      await runAudio(new Audio(url));
    } catch {
      clearTts();
    }
  };

  useEffect(() => {
    window.localStorage.setItem('clea-autoplay-tts', autoPlay ? '1' : '0');
  }, [autoPlay]);

  // Auto-play only the reply to a turn sent *this session* — trigger on the
  // streaming->ready transition, not on `status === 'ready'` alone, which
  // would also fire once on mount/hydrate and replay old history.
  const prevStatusRef = useRef(status);
  const lastAutoPlayedIdRef = useRef<string | null>(null);
  useEffect(() => {
    const wasBusy = prevStatusRef.current !== 'ready';
    prevStatusRef.current = status;
    if (!autoPlay || status !== 'ready' || !wasBusy) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== 'assistant') return;
    const key = last.id || String(messages.length - 1);
    if (lastAutoPlayedIdRef.current === key) return;
    lastAutoPlayedIdRef.current = key;
    void playMessage(getMessageText(last), key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, autoPlay]);

  const clearChat = async () => {
    await fetch('/api/clea-chat', { method: 'DELETE', body: JSON.stringify({ id: chatId }) });
    setMessages([]);
    localStorage.removeItem('clea-chat-id');
  };

  const microphoneButton = (compact = false) => (
    <button
      type="button"
      onClick={toggleMic}
      disabled={micModelLoading}
      aria-label={micModelLoading ? 'Loading voice model' : micActive ? 'Stop visual microphone' : 'Start visual microphone'}
      title={micActive ? 'Stop dictation' : 'Dictate with your voice'}
      aria-pressed={micActive}
      className={`${compact ? 'h-9 w-9' : 'h-11 w-11'} flex shrink-0 items-center justify-center rounded-full transition focus:outline-none focus:ring-2 focus:ring-action focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60 ${
        micActive
          ? 'bg-action text-white shadow-md'
          : 'text-text-muted hover:bg-action-tint hover:text-action-deep'
      }`}
    >
      <MicrophoneIcon className="h-4 w-4" />
    </button>
  );

  if (mode === 'live') {
    return (
      <div
        role="dialog"
        aria-label="Clea Live mode"
        className="fixed z-50 cursor-grab active:cursor-grabbing touch-none select-none"
        style={{ left: orbPos.x, top: orbPos.y }}
        onMouseDown={handleDragStart}
        onTouchStart={handleTouchStart}
      >
        <CleaLiveOrb />
      </div>
    );
  }

  // Figures are numbered across the whole conversation, so the transcript
  // references and the /clea figure column agree on "Figure N".
  const figureStarts: number[] = [];
  {
    let n = 0;
    for (const m of messages) {
      figureStarts.push(n);
      n += shownImagesOf(m).length;
    }
  }
  const allFigures = messages.flatMap((m) => shownImagesOf(m));

  const header = (
    <header className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
      <div className="flex items-center gap-3">
        <img src="/clea2-avatar-photo.png" alt="" className="h-8 w-8 rounded-full object-cover" />
        <div>
          <h2 className="text-sm font-semibold text-ink">Clea</h2>
          <p className="text-xs text-text-muted">Study Assistant</p>
          {watchEnabled && activity && (
            <p className="text-xs font-medium text-action-deep">
              Watching: Q{activity.questionNumber}/{activity.totalQuestions}
              {activity.subject ? ` · ${activity.subject}` : ''}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={toggleWatch}
          aria-label={watchEnabled ? 'Turn off Watch' : 'Turn on Watch'}
          aria-pressed={watchEnabled}
          className={`flex items-center justify-center rounded-full p-1.5 transition focus:outline-none focus:ring-2 focus:ring-action ${
            watchEnabled
              ? 'bg-action-tint text-action-deep'
              : 'text-text-subtle hover:bg-neutral-100 hover:text-text-muted'
          }`}
        >
          {watchEnabled ? <EyeIcon className="h-4 w-4" /> : <EyeSlashIcon className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setAutoPlay((on) => !on)}
          aria-label={autoPlay ? 'Turn off auto-play replies' : 'Turn on auto-play replies'}
          aria-pressed={autoPlay}
          title={autoPlay ? 'Auto-play: on' : 'Auto-play: off'}
          className={`flex items-center justify-center rounded-full p-1.5 transition focus:outline-none focus:ring-2 focus:ring-action ${
            autoPlay
              ? 'bg-action-tint text-action-deep'
              : 'text-text-subtle hover:bg-neutral-100 hover:text-text-muted'
          }`}
        >
          {autoPlay ? <SpeakerWaveIcon className="h-4 w-4" /> : <SpeakerXMarkIcon className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={startLive}
          aria-label="Start Clea Live"
          className="flex items-center gap-1 rounded-full bg-action-tint px-2.5 py-1.5 text-xs font-semibold text-action-deep transition hover:bg-action-tint/70 focus:outline-none focus:ring-2 focus:ring-action focus:ring-offset-2"
        >
          <BoltIcon className="h-3.5 w-3.5" />
          Live
        </button>
        <button
          type="button"
          onClick={clearChat}
          aria-label="Clear chat"
          className="rounded-lg p-2 text-text-subtle transition hover:bg-neutral-100 hover:text-danger focus:outline-none focus:ring-2 focus:ring-action"
        >
          <TrashIcon className="h-4 w-4" />
        </button>
        {!isPage && (
          <button
            type="button"
            onClick={closeClea}
            aria-label="Close Clea study assistant"
            className="rounded-lg p-2 text-text-muted transition hover:bg-neutral-100 hover:text-ink focus:outline-none focus:ring-2 focus:ring-action"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        )}
      </div>
    </header>
  );

  const messageList = (
    <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto bg-background-primary p-4" aria-live="polite">
      {messages.map((message, index) => {
        const isUser = message.role === 'user';
        const text = getMessageText(message);
        const grounded = groundingOf(message);
        const msgKey = message.id || String(index);
        const justCopied = copiedId === msgKey;
        const isPlaying = ttsId === msgKey;
        const shownImages = shownImagesOf(message);
        const verdicts = verdictsOf(message);
        const actions = (
          <div className={`mt-1.5 flex items-center gap-1 ${isUser ? 'justify-end' : 'justify-start'}`}>
            {/* Only the icons fade — a badge inside the dimmed group
                inherits its opacity and is unreadable at rest. */}
            <span className={`flex gap-1 ${justCopied ? 'opacity-100' : 'opacity-0'} transition-opacity group-hover:opacity-100 group-focus-within:opacity-100`}>
              <button
                type="button"
                onClick={() => copyMessage(message, msgKey)}
                aria-label={justCopied ? 'Copied' : 'Copy message'}
                className={`rounded p-0.5 transition ${justCopied ? 'text-emerald-600 opacity-100' : isUser ? 'hover:text-ink' : 'hover:text-ink'}`}
              >
                {justCopied ? <CheckIcon className="h-3.5 w-3.5" /> : <ClipboardIcon className="h-3.5 w-3.5" />}
              </button>
              {!isUser && (
                <button
                  type="button"
                  onClick={() => playMessage(text, msgKey)}
                  disabled={isPlaying}
                  aria-label={isPlaying ? 'Playing message' : 'Play message'}
                  aria-pressed={isPlaying}
                  className={`rounded p-0.5 transition ${isPlaying ? 'text-action-deep opacity-100 animate-pulse' : 'hover:text-ink'}`}
                >
                  <SpeakerWaveIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </span>
            {grounded !== null && (
              <span
                title={
                  grounded
                    ? 'Based on First Aid, Pathoma, or the question bank'
                    : 'Those sources returned nothing — this is the model’s own knowledge'
                }
                className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wide ${
                  grounded
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                }`}
              >
                {grounded ? 'Verified' : 'AI'}
              </span>
            )}
          </div>
        );
        // The system prompt bans markdown, but the model emits it in
        // ~37% of replies and nothing renders it — so asterisks and
        // list markers reach the user literally. Strip on display,
        // same as the TTS path already does.
        const textBody = (
          <p>
            {message.parts
              .filter((part) => part.type === 'text')
              .map((part, partIndex) => (
                <span key={partIndex}>{stripMarkdown((part as { text: string }).text)}</span>
              ))}
          </p>
        );
        if (isUser) {
          return (
            <div key={msgKey} className="group flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-neutral-200 px-3 py-2 text-sm leading-relaxed text-ink">
                {textBody}
                {actions}
              </div>
            </div>
          );
        }
        return (
          <div key={msgKey} className="group flex justify-start gap-2.5">
            <img src="/clea2-avatar-photo.png" alt="" aria-hidden="true" className="mt-0.5 h-7 w-7 shrink-0 rounded-full object-cover" />
            <div className="min-w-0 max-w-[85%] text-sm leading-relaxed text-ink-soft">
              {textBody}
              {verdicts.map((verdict, i) => (
                <CleaVerdict key={i} {...verdict} />
              ))}
              {isPage
                ? shownImages.map((img, i) => (
                    <CleaFigureReference
                      key={i}
                      index={figureStarts[index] + i}
                      caption={img.caption}
                    />
                  ))
                : <CleaFigures images={shownImages} startIndex={figureStarts[index]} />}
              {actions}
            </div>
          </div>
        );
      })}
      {messages.length <= 1 && status !== 'submitted' && (
        <div className="flex flex-wrap gap-2 pt-1">
          {['Quiz me on my weakest system', 'Explain my last miss', 'Show me a figure'].map((starter) => (
            <button
              key={starter}
              type="button"
              onClick={async () => {
                const corrected = await quickCorrect(starter);
                sendMessage({ text: corrected });
              }}
              className="pressable rounded-full border border-hairline bg-background-primary px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-sunken"
            >
              {starter}
            </button>
          ))}
        </div>
      )}
      {status === 'submitted' && (
        <div className="flex justify-start gap-2.5">
          <img src="/clea2-avatar-photo.png" alt="" aria-hidden="true" className="mt-0.5 h-7 w-7 shrink-0 rounded-full object-cover" />
          <p className="text-sm leading-relaxed text-text-muted">Clea is thinking…</p>
        </div>
      )}
    </div>
  );

  const composer = (
    <form
      onSubmit={handleSend}
      className="flex items-center gap-1.5 border-t border-neutral-200 bg-white p-2.5"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1 rounded-full bg-neutral-100 py-1 pl-1 pr-1.5">
        {microphoneButton(true)}
        <label htmlFor={isPage ? 'clea-message-page' : 'clea-message'} className="sr-only">Message Clea</label>
        <input
          ref={inputRef}
          id={isPage ? 'clea-message-page' : 'clea-message'}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={micActive ? 'Listening...' : 'Ask Clea...'}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-sm text-ink outline-none placeholder:text-text-subtle"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Send message"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition focus:outline-none focus:ring-2 focus:ring-action focus:ring-offset-2 disabled:cursor-not-allowed ${
            draft.trim()
              ? 'bg-action text-white hover:bg-action-strong'
              : 'bg-neutral-200 text-text-muted'
          }`}
        >
          <PaperAirplaneIcon className="h-4 w-4" />
        </button>
      </div>
    </form>
  );

  // The avatar tile's slot: FloatingAvatar portals the contained tile
  // here while it owns the voice surface. Rendered only while claimed,
  // so the conversation pays no layout cost for a hidden avatar.
  const avatarSlot = voiceSurface === 'avatar' && (
    <div
      id={AVATAR_TILE_SLOT_ID}
      data-testid="clea-avatar-slot"
      className="border-b border-neutral-200 bg-white px-4 py-4"
    />
  );

  if (isPage) {
    return (
      <section
        role="region"
        aria-label="Clea study assistant"
        className="grid items-start gap-6 lg:grid-cols-[minmax(0,720px)_minmax(0,1fr)]"
      >
        <div className="flex h-[calc(100vh-13rem)] min-h-[520px] flex-col overflow-hidden rounded-[20px] bg-white shadow-card">
          {header}
          {avatarSlot}
          {messageList}
          {composer}
        </div>
        <aside aria-label="Figures from Clea" className="min-w-0">
          <h3 className="text-eyebrow uppercase text-text-muted">Figures</h3>
          {allFigures.length > 0 ? (
            <div className="mt-3 space-y-5">
              <CleaFigures images={allFigures} />
            </div>
          ) : (
            <p className="mt-3 max-w-[42ch] text-caption leading-relaxed text-text-muted">
              When Clea shows a figure from a question — a rash photo, a scan, an EKG — it appears
              here, beside the conversation.
            </p>
          )}
        </aside>
      </section>
    );
  }

  if (mode === 'chat') {
    return (
      <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-50 md:bottom-6 md:right-6">
        <section
          role="dialog"
          aria-label="Clea study assistant"
          className="flex h-[min(600px,calc(100vh-6rem))] w-[calc(100vw-2rem)] max-w-[400px] flex-col overflow-hidden rounded-[20px] bg-white shadow-float"
        >
          {header}
          {avatarSlot}
          {messageList}
          {composer}
        </section>
      </div>
    );
  }

  // Closed state below lg (Deslop residuals, Ruling 7): no floating round
  // launcher. Clea docks as a full-width bottom bar — portrait + name +
  // state — and DashboardLayout reserves a matching bottom exclusion zone
  // (pb-24 on the content column) so no page content ever renders beneath
  // it. On lg+ the Sidebar presence card is the door and this renders
  // nothing visible (lg:hidden).
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 lg:hidden">
      <div className="border-t border-hairline bg-background-primary pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(31,36,55,0.06)]">
        <button
          type="button"
          onClick={() => setMode('chat')}
          aria-label="Open Clea study assistant"
          className="pressable flex h-14 w-full items-center gap-3 px-4 text-left focus:outline-none focus:ring-2 focus:ring-inset focus:ring-action"
        >
          <span className="relative shrink-0">
            <img src="/clea2-avatar-photo.png" alt="" className="h-9 w-9 rounded-full object-cover" />
            {micActive && (
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -top-0.5 h-3 w-3 animate-pulse rounded-full border-2 border-white bg-rose-500"
              />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold leading-5 text-ink">Ask Clea</span>
            <span className="block truncate text-xs leading-4 text-text-muted" aria-live="polite">
              {micActive ? 'Listening…' : 'Study assistant · tap to open'}
            </span>
          </span>
        </button>
      </div>
    </div>
  );
}
