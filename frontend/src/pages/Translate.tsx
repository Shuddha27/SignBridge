import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Download, Save, Send, Square, Trash2, Volume2 } from 'lucide-react';
import { Camera, type CameraHandle } from '../components/Camera';
import { PredictionChips } from '../components/PredictionChips';
import { SentenceBar } from '../components/SentenceBar';
import { api } from '../lib/api';
import type en from '../i18n/en.json';
import type {
  AppSettings,
  ConversationEntry,
  SentenceState,
  SignItem,
  TranslateFrameResponse,
} from '../lib/types';
import { ReconnectingSocket } from '../lib/ws';

const QUICK_REPLIES = [
  { en: 'Please wait', hi: 'कृपया प्रतीक्षा करें' },
  { en: 'The doctor will see you shortly', hi: 'डॉक्टर अभी आपसे मिलेंगे' },
  { en: 'Please show your ID card', hi: 'कृपया अपना पहचान पत्र दिखाएं' },
  { en: 'Sign here please', hi: 'कृपया यहाँ हस्ताक्षर करें' },
  { en: 'Counter number 2', hi: 'काउंटर नंबर 2' },
];

interface TranslateProps {
  signs: SignItem[];
  settings: AppSettings;
  t: typeof en;
}

export const Translate: React.FC<TranslateProps> = ({ signs, settings, t }) => {
  const [wsConnected, setWsConnected] = useState(false);
  const [cameraActive, setCameraActive] = useState(true);
  const [frameState, setFrameState] = useState<TranslateFrameResponse | null>(null);
  const [showNoHandsHint, setShowNoHandsHint] = useState(false);
  const [sentence, setSentence] = useState<SentenceState>({
    mode: settings.input_mode,
    words: [],
    pending_word: null,
    text: '',
    can_undo: false,
  });
  const [partnerInput, setPartnerInput] = useState('');
  const [partnerDisplay, setPartnerDisplay] = useState('');
  const [log, setLog] = useState<ConversationEntry[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const socketRef = useRef<ReconnectingSocket<TranslateFrameResponse> | null>(null);
  const cameraRef = useRef<CameraHandle | null>(null);
  const diagRef = useRef<HTMLDivElement | null>(null);
  const confBarRef = useRef<HTMLDivElement | null>(null);
  const confTextRef = useRef<HTMLSpanElement | null>(null);
  const inFlightRef = useRef<number>(0);
  const noHandsSinceRef = useRef<number | null>(null);
  const lastUiKeyRef = useRef<string>('');
  const fpsTimestampsRef = useRef<number[]>([]);

  useEffect(() => {
    api.getSentence().then(setSentence).catch(() => {});
    const sock = new ReconnectingSocket<TranslateFrameResponse>(
      '/ws/translate',
      (msg) => {
        inFlightRef.current = 0;

        // Draw landmarks directly on canvas via ref (zero React re-render)
        cameraRef.current?.drawLandmarks(msg.landmarks || []);

        // Track FPS & update diagnostics DOM directly
        const now = performance.now();
        const times = fpsTimestampsRef.current;
        times.push(now);
        while (times.length > 0 && now - times[0] > 1000) times.shift();
        const fps = times.length;

        const hasHands = (msg.landmarks?.length ?? 0) > 0;
        if (msg.status === 'no_hands') {
          if (noHandsSinceRef.current === null) noHandsSinceRef.current = now;
          if (now - noHandsSinceRef.current >= 2000) {
            setShowNoHandsHint(true);
          }
        } else {
          noHandsSinceRef.current = null;
          setShowNoHandsHint(false);
        }

        if (diagRef.current) {
          const fill = msg.buffer_fill ?? 0;
          diagRef.current.textContent = `Hand: ${hasHands ? 'Found' : 'Not found'} · ${fps} FPS · ${msg.latency_ms} ms · buffer ${fill}/30`;
        }

        const pct = Math.round((msg.confidence ?? 0) * 100);
        if (confBarRef.current) confBarRef.current.style.width = `${pct}%`;
        if (confTextRef.current) confTextRef.current.textContent = `Confidence ${pct}%`;

        // Only trigger React state update when status/label/top3/sentence changes
        const uiKey = `${msg.status}|${msg.label}|${msg.accepted}|${msg.sentence?.text}|${msg.sentence?.pending_word}|${msg.top3?.[0]?.id}`;
        if (uiKey !== lastUiKeyRef.current) {
          lastUiKeyRef.current = uiKey;
          setFrameState(msg);
        }
        if (msg.sentence && (msg.accepted || msg.sentence.text !== sentence.text)) {
          setSentence(msg.sentence);
        }
      },
      setWsConnected
    );
    socketRef.current = sock;
    return () => sock.close();
  }, []);

  // Enter key confirms pending word in Confirm mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'INPUT') {
        if (sentence.pending_word) {
          e.preventDefault();
          handleSentenceAction('confirm');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sentence.pending_word]);

  const handleFrame = useCallback(
    (b64: string) => {
      const now = performance.now();
      // Drop stale frames if previous frame is still in flight (< 1500ms)
      if (inFlightRef.current && now - inFlightRef.current < 1500) return;
      const sent = socketRef.current?.send({
        image: b64,
        mirrored: true,
        confidence_threshold: settings.confidence_threshold,
      });
      if (sent) inFlightRef.current = now;
    },
    [settings.confidence_threshold]
  );

  const handleSentenceAction = async (
    action: 'confirm' | 'dismiss' | 'delete_last' | 'clear' | 'undo' | 'replace',
    word?: string,
    index?: number
  ) => {
    const updated = await api.sentenceAction({ action, word, index });
    setSentence(updated);
  };

  const handleSpeak = async () => {
    const text = sentence.text.trim();
    if (!text) return;
    setLog((prev) => [
      {
        id: `${Date.now()}-s`,
        speaker: 'signer',
        text,
        timestamp: new Date().toLocaleTimeString(),
      },
      ...prev,
    ]);
    try {
      const res = await api.ttsSpeak(text, settings.speech_rate, settings.voice_id);
      if (!res.spoken && 'speechSynthesis' in window) {
        const utt = new SpeechSynthesisUtterance(text);
        utt.rate = Math.max(0.5, Math.min(1.8, settings.speech_rate / 175));
        window.speechSynthesis.speak(utt);
      }
    } catch {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
      }
    }
  };

  const handleStopSpeak = async () => {
    api.ttsStop().catch(() => {});
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  };

  const sendPartnerReply = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setPartnerDisplay(clean);
    setPartnerInput('');
    setLog((prev) => [
      {
        id: `${Date.now()}-p`,
        speaker: 'partner',
        text: clean,
        timestamp: new Date().toLocaleTimeString(),
      },
      ...prev,
    ]);
  };

  const saveSession = async () => {
    if (!log.length && !sentence.words.length) return;
    const sentences = log.filter((e) => e.speaker === 'signer').map((e) => e.text);
    if (sentence.text && !sentences.includes(sentence.text)) sentences.push(sentence.text);
    await api.createHistory(sentences, sentence.words, log);
    setNotice('Session saved to History');
    window.setTimeout(() => setNotice(null), 2500);
  };

  const exportLog = () => {
    const content = log
      .slice()
      .reverse()
      .map((e) => `[${e.timestamp}] ${e.speaker === 'signer' ? 'Signer' : 'Partner'}: ${e.text}`)
      .join('\n');
    const blob = new Blob([content || 'No messages yet.'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `signbridge-log-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusPill = (() => {
    if (!wsConnected) return { text: 'Backend offline', tone: 'muted' as const };
    if (frameState?.status === 'landmarker_missing') {
      return { text: 'Setup required', tone: 'warn' as const };
    }
    if (!frameState || frameState.status === 'buffering' || frameState.status === 'idle') {
      return { text: 'Listening', tone: 'live' as const };
    }
    if (frameState.status === 'no_hands') return { text: 'No hands detected', tone: 'muted' as const };
    if (frameState.status === 'not_sure') return { text: 'Not sure', tone: 'warn' as const };
    return { text: 'Recognised', tone: 'ok' as const };
  })();

  const confPct = Math.round((frameState?.confidence ?? 0) * 100);
  const textSizeClass =
    settings.text_size === 'xlarge' ? 'text-3xl' : settings.text_size === 'large' ? 'text-2xl' : 'text-xl';

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Translate</h1>
          <p className="text-sm" style={{ color: 'var(--sb-muted)' }}>
            Sign into the camera, confirm words, and speak aloud offline.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCameraActive((v) => !v)}
          className="px-3.5 py-2 rounded-xl border text-sm font-medium sb-transition"
          style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-surface)' }}
        >
          {cameraActive ? 'Pause camera' : 'Resume camera'}
        </button>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Camera + Confidence Bar */}
        <div className="lg:col-span-6 flex flex-col gap-3">
          <Camera
            ref={cameraRef}
            active={cameraActive}
            cameraId={settings.camera_id}
            showLandmarks={settings.landmark_overlay}
            statusPill={statusPill}
            onFrame={handleFrame}
          />
          <div
            ref={diagRef}
            className="text-xs font-mono px-2"
            style={{ color: 'var(--sb-muted)' }}
          >
            Hand: Not found · 0 FPS · 0 ms · buffer 0/30
          </div>
          {showNoHandsHint && wsConnected && (
            <div
              className="p-3 rounded-xl border text-xs font-medium"
              style={{
                borderColor: 'var(--sb-primary)',
                backgroundColor: 'var(--sb-primary-soft)',
                color: 'var(--sb-text)',
              }}
            >
              Face a bright light (not behind you), keep your whole hand + wrist in frame, about 40–70 cm away, hold
              still for 2 seconds.
            </div>
          )}
          {!wsConnected && (
            <div
              className="p-3 rounded-xl border text-xs font-medium"
              style={{
                borderColor: 'var(--sb-accent)',
                backgroundColor: 'var(--sb-accent-soft)',
                color: 'var(--sb-text)',
              }}
            >
              OpenCV + MediaPipe hand detection backend is offline on <code>127.0.0.1:8000</code>. Run{' '}
              <code>setup.bat</code> (once with Python 3.11) and <code>run.bat</code> to enable live hand landmarks &
              recognition.
            </div>
          )}
          <div className="sb-card p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--sb-muted)' }}>
              <span ref={confTextRef}>Confidence {confPct}%</span>
              <span>Threshold {Math.round(settings.confidence_threshold * 100)}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--sb-border)' }}>
              <div
                ref={confBarRef}
                className="h-full rounded-full sb-transition"
                style={{
                  width: `${confPct}%`,
                  backgroundColor:
                    confPct >= settings.confidence_threshold * 100 ? 'var(--sb-success)' : 'var(--sb-primary)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Right: Current prediction, Top-3, SentenceBar, Speak/Stop */}
        <div className="lg:col-span-6 flex flex-col gap-4">
          <div className="sb-card p-5 flex flex-col gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--sb-muted)' }}>
              Live Recognition
            </span>
            <div className={`${textSizeClass} font-bold`}>
              {frameState?.label || 'Listening'}
            </div>
            <PredictionChips
              candidates={frameState?.top3 || []}
              onPick={(word) => handleSentenceAction('confirm', word)}
            />
          </div>

          <SentenceBar
            sentence={sentence}
            vocabularyWords={signs.map((s) => s.label)}
            onConfirm={() => handleSentenceAction('confirm')}
            onDismiss={() => handleSentenceAction('dismiss')}
            onDeleteLast={() => handleSentenceAction('delete_last')}
            onUndo={() => handleSentenceAction('undo')}
            onClear={() => handleSentenceAction('clear')}
            onReplace={(idx, word) => handleSentenceAction('replace', word, idx)}
            labels={t.translate}
          />

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleSpeak}
              disabled={!sentence.text.trim()}
              className="flex-1 py-3.5 px-5 rounded-2xl text-base font-bold text-white flex items-center justify-center gap-2 disabled:opacity-45 sb-transition hover:opacity-95"
              style={{ backgroundColor: 'var(--sb-primary)' }}
            >
              <Volume2 size={20} /> {t.translate.speak}
            </button>
            <button
              type="button"
              onClick={handleStopSpeak}
              className="py-3.5 px-5 rounded-2xl text-base font-semibold border flex items-center justify-center gap-2 sb-transition"
              style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-surface)' }}
            >
              <Square size={18} /> {t.translate.stop}
            </button>
          </div>
        </div>
      </div>

      {/* Partner Reply + Quick Replies */}
      <div className="sb-card p-5 flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="partner-reply" className="text-sm font-bold">
            {t.translate.partner_label}
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="partner-reply"
              type="text"
              value={partnerInput}
              onChange={(e) => setPartnerInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendPartnerReply(partnerInput)}
              placeholder={t.translate.partner_placeholder}
              className="flex-1 px-4 py-2.5 rounded-xl border text-base"
              style={{
                borderColor: 'var(--sb-border)',
                backgroundColor: 'var(--sb-bg)',
                color: 'var(--sb-text)',
              }}
            />
            <button
              type="button"
              onClick={() => sendPartnerReply(partnerInput)}
              className="px-5 py-2.5 rounded-xl font-semibold text-white flex items-center justify-center gap-2 sb-transition"
              style={{ backgroundColor: 'var(--sb-primary)' }}
            >
              <Send size={16} /> {t.translate.send_reply}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {QUICK_REPLIES.map((qr) => (
            <button
              key={qr.en}
              type="button"
              onClick={() => sendPartnerReply(`${qr.en} / ${qr.hi}`)}
              className="px-3 py-1.5 rounded-xl border text-xs font-medium sb-transition hover:opacity-85"
              style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-bg)' }}
            >
              {qr.en} · {qr.hi}
            </button>
          ))}
        </div>

        {partnerDisplay && (
          <div
            className="p-5 rounded-2xl border-2 text-2xl sm:text-3xl font-bold"
            style={{
              borderColor: 'var(--sb-primary)',
              backgroundColor: 'var(--sb-primary-soft)',
              color: 'var(--sb-text)',
            }}
          >
            {partnerDisplay}
          </div>
        )}
      </div>

      {/* Conversation Log */}
      <div className="sb-card p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">Conversation Log</h2>
          <div className="flex flex-wrap items-center gap-2">
            {notice && (
              <span className="text-xs font-semibold" style={{ color: 'var(--sb-success)' }}>
                {notice}
              </span>
            )}
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(log.map((e) => `${e.speaker}: ${e.text}`).join('\n'))}
              className="px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1"
              style={{ borderColor: 'var(--sb-border)' }}
            >
              <Copy size={14} /> Copy
            </button>
            <button
              type="button"
              onClick={saveSession}
              className="px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1"
              style={{ borderColor: 'var(--sb-border)' }}
            >
              <Save size={14} /> {t.translate.save_session}
            </button>
            <button
              type="button"
              onClick={exportLog}
              className="px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1"
              style={{ borderColor: 'var(--sb-border)' }}
            >
              <Download size={14} /> {t.translate.export_log}
            </button>
            <button
              type="button"
              onClick={() => setLog([])}
              className="px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1"
              style={{ borderColor: 'var(--sb-border)', color: 'var(--sb-danger)' }}
            >
              <Trash2 size={14} /> Clear
            </button>
          </div>
        </div>

        <div className="max-h-56 overflow-y-auto flex flex-col gap-2">
          {log.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--sb-muted)' }}>
              Spoken sentences and partner replies appear here with timestamps.
            </p>
          ) : (
            log.map((entry) => (
              <div
                key={entry.id}
                className="px-3.5 py-2.5 rounded-xl border flex items-baseline justify-between gap-3"
                style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-bg)' }}
              >
                <div>
                  <span
                    className="text-xs font-bold uppercase mr-2"
                    style={{ color: entry.speaker === 'signer' ? 'var(--sb-primary)' : 'var(--sb-accent)' }}
                  >
                    {entry.speaker === 'signer' ? 'Signer' : 'Partner'}
                  </span>
                  <span className="text-base font-medium">{entry.text}</span>
                </div>
                <span className="text-xs shrink-0" style={{ color: 'var(--sb-muted)' }}>
                  {entry.timestamp}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
