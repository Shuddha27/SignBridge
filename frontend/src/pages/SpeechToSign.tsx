import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, MicOff, Pause, Play } from 'lucide-react';
import type { SignItem } from '../lib/types';

interface StripToken {
  key: string;
  label: string;
  gif: string;
  fingerspelled: boolean;
}

interface SpeechToSignProps {
  signs: SignItem[];
}

export const SpeechToSign: React.FC<SpeechToSignProps> = ({ signs }) => {
  const [text, setText] = useState('Hello Thank You');
  const [lang, setLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const [listening, setListening] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5>(1);
  const [playing, setPlaying] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const recRef = useRef<any>(null);

  const dictionary = useMemo(() => {
    const map = new Map<string, SignItem>();
    for (const s of signs) {
      map.set(s.label.toLowerCase(), s);
      map.set(s.id.toLowerCase(), s);
      map.set(s.label_hi.toLowerCase(), s);
    }
    return map;
  }, [signs]);

  const tokens = useMemo<StripToken[]>(() => {
    const clean = text.trim();
    if (!clean) return [];
    const words = clean.split(/\s+/);
    const out: StripToken[] = [];

    // Match 2-word phrases like "Thank You" first
    let i = 0;
    while (i < words.length) {
      const twoWord = i + 1 < words.length ? `${words[i]} ${words[i + 1]}`.toLowerCase().replace(/[^a-z\u0900-\u097f ]/g, '') : '';
      if (twoWord && dictionary.has(twoWord)) {
        const s = dictionary.get(twoWord)!;
        out.push({ key: `${i}-${s.id}`, label: s.label, gif: s.sign_gif, fingerspelled: false });
        i += 2;
        continue;
      }

      const single = words[i].toLowerCase().replace(/[^a-z\u0900-\u097f]/g, '');
      if (single && dictionary.has(single)) {
        const s = dictionary.get(single)!;
        out.push({ key: `${i}-${s.id}`, label: s.label, gif: s.sign_gif, fingerspelled: false });
      } else {
        const letters = words[i].toUpperCase().replace(/[^A-Z]/g, '').split('');
        letters.forEach((ch, lIdx) => {
          out.push({
            key: `${i}-ch-${lIdx}-${ch}`,
            label: ch,
            gif: `/signs/alpha/${ch.toLowerCase()}.gif`,
            fingerspelled: true,
          });
        });
      }
      i += 1;
    }
    return out;
  }, [text, dictionary]);

  useEffect(() => {
    setActiveIdx(0);
  }, [tokens.length]);

  useEffect(() => {
    if (!playing || tokens.length === 0) return;
    const ms = Math.round(1400 / speed);
    const timer = window.setInterval(() => {
      setActiveIdx((idx) => (idx + 1) % tokens.length);
    }, ms);
    return () => window.clearInterval(timer);
  }, [playing, speed, tokens.length]);

  const toggleMic = () => {
    setSpeechError(null);
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechError('Browser Speech Recognition is unavailable; type your message below (works offline).');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = lang;
    rec.interimResults = true;
    rec.onresult = (ev: any) => {
      const transcript = Array.from(ev.results)
        .map((r: any) => r[0].transcript)
        .join(' ');
      setText(transcript);
    };
    rec.onerror = () => {
      setListening(false);
      setSpeechError('Microphone recognition stopped. You can type below anytime (offline fallback).');
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  };

  return (
    <div className="max-w-5xl mx-auto flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold">Speech-to-Sign</h1>
        <p className="text-sm" style={{ color: 'var(--sb-muted)' }}>
          Speak or type in English or Hindi. Unknown words are fingerspelled letter by letter.
        </p>
      </div>

      {/* Input Card */}
      <div className="sb-card p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={toggleMic}
            aria-label={listening ? 'Stop microphone' : 'Start microphone'}
            className="w-16 h-16 rounded-full text-white flex items-center justify-center shrink-0 sb-transition shadow-md"
            style={{ backgroundColor: listening ? 'var(--sb-danger)' : 'var(--sb-primary)' }}
          >
            {listening ? <MicOff size={26} /> : <Mic size={26} />}
          </button>

          <div className="flex-1 min-w-[220px] flex flex-col gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type a sentence (e.g. Hello Thank You, Need Water)..."
              className="w-full px-4 py-3 rounded-xl border text-lg font-medium"
              style={{
                borderColor: 'var(--sb-border)',
                backgroundColor: 'var(--sb-bg)',
                color: 'var(--sb-text)',
              }}
            />
            {speechError && (
              <p className="text-xs" style={{ color: 'var(--sb-accent)' }}>
                {speechError}
              </p>
            )}
          </div>

          <div className="flex rounded-xl border overflow-hidden" style={{ borderColor: 'var(--sb-border)' }}>
            {(['en-IN', 'hi-IN'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className="px-3.5 py-2 text-sm font-semibold sb-transition"
                style={{
                  backgroundColor: lang === code ? 'var(--sb-primary)' : 'var(--sb-surface)',
                  color: lang === code ? '#FFFFFF' : 'var(--sb-text)',
                }}
              >
                {code === 'en-IN' ? 'English' : 'हिन्दी'}
              </button>
            ))}
          </div>
        </div>

        {/* Playback Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--sb-border)' }}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-white flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--sb-primary)' }}
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
              {playing ? 'Pause' : 'Play all'}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium mr-1" style={{ color: 'var(--sb-muted)' }}>
              Speed
            </span>
            {([0.5, 1, 1.5] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeed(sp)}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold sb-transition"
                style={{
                  backgroundColor: speed === sp ? 'var(--sb-primary-soft)' : 'var(--sb-surface)',
                  borderColor: speed === sp ? 'var(--sb-primary)' : 'var(--sb-border)',
                  color: speed === sp ? 'var(--sb-primary)' : 'var(--sb-text)',
                }}
              >
                {sp}×
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Horizontal Sign Strip */}
      <div className="sb-card p-5">
        {tokens.length === 0 ? (
          <p className="text-base" style={{ color: 'var(--sb-muted)' }}>
            Speak or type words above to see the ISL sign sequence.
          </p>
        ) : (
          <div className="flex gap-4 overflow-x-auto pb-2">
            {tokens.map((tok, idx) => {
              const isCurrent = idx === activeIdx;
              return (
                <button
                  key={tok.key}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className="shrink-0 w-44 p-3 rounded-2xl border-2 flex flex-col items-center gap-2 sb-transition"
                  style={{
                    borderColor: isCurrent ? 'var(--sb-primary)' : 'var(--sb-border)',
                    backgroundColor: isCurrent ? 'var(--sb-primary-soft)' : 'var(--sb-bg)',
                  }}
                >
                  <img
                    src={tok.gif}
                    alt={tok.label}
                    className="w-36 h-28 object-contain rounded-xl"
                    style={{ backgroundColor: 'var(--sb-surface)' }}
                  />
                  <span className="text-xl font-bold">{tok.label}</span>
                  <span
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: tok.fingerspelled ? 'var(--sb-accent-soft)' : 'var(--sb-success-soft)',
                      color: tok.fingerspelled ? 'var(--sb-accent)' : 'var(--sb-success)',
                    }}
                  >
                    {tok.fingerspelled ? 'fingerspelled' : 'ISL sign'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
