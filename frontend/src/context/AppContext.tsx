import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type {
  AppSettings,
  ConversationMessage,
  FeedbackEntry,
  SentenceHistoryItem,
  SignProgress,
} from '../types';
import { DEFAULT_QUICK_REPLIES, VOCABULARY } from '../data/vocabulary';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  highContrast: false,
  fontScale: 1,
  confidenceThreshold: 0.8,
  confirmMode: true,
  mirroredPreview: true,
  showSkeleton: true,
  pushToRecognise: false,
  speechRate: 1.0,
  speechVolume: 1.0,
  selectedVoiceURI: '',
  selectedCameraId: '',
  contributeLandmarks: false,
  partnerFontSizePx: 36,
};

interface BackendHealth {
  connected: boolean;
  modelLoaded: boolean;
  modelVersion: string;
  vocabSize: number;
}

interface AppContextValue {
  consentAccepted: boolean;
  acceptConsent: () => void;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => void;
  sentenceHistory: SentenceHistoryItem[];
  addSentenceToHistory: (words: string[], spoken: boolean) => void;
  clearSentenceHistory: () => void;
  messages: ConversationMessage[];
  addMessage: (sender: 'signer' | 'partner', text: string) => void;
  clearMessages: () => void;
  quickReplies: string[];
  setQuickReplies: (replies: string[]) => void;
  feedbackLog: FeedbackEntry[];
  addFeedback: (entry: Omit<FeedbackEntry, 'id' | 'ts'>) => void;
  progress: Record<string, SignProgress>;
  recordPractice: (signId: string, success: boolean) => void;
  resetProgress: () => void;
  backend: BackendHealth;
  speakingText: string | null;
  ttsNotice: string | null;
  speakText: (text: string) => void;
  stopSpeaking: () => void;
  exportAllData: () => void;
  deleteAllLocalData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [consentAccepted, setConsentAccepted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('signbridge_consent') === 'true';
    } catch {
      return false;
    }
  });

  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJson<Partial<AppSettings>>('signbridge_settings', {}),
  }));

  const [sentenceHistory, setSentenceHistory] = useState<SentenceHistoryItem[]>(() =>
    loadJson('signbridge_sentences', [])
  );
  const [messages, setMessages] = useState<ConversationMessage[]>(() =>
    loadJson('signbridge_messages', [])
  );
  const [quickReplies, setQuickRepliesState] = useState<string[]>(() =>
    loadJson('signbridge_quick_replies', DEFAULT_QUICK_REPLIES)
  );
  const [feedbackLog, setFeedbackLog] = useState<FeedbackEntry[]>(() =>
    loadJson('signbridge_feedback', [])
  );
  const [progress, setProgress] = useState<Record<string, SignProgress>>(() =>
    loadJson('signbridge_progress', {})
  );

  const [backend, setBackend] = useState<BackendHealth>({
    connected: false,
    modelLoaded: false,
    modelVersion: 'standalone-ui-v0.1.0',
    vocabSize: VOCABULARY.length,
  });

  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);

  // Sync theme, high-contrast & font-scale to DOM + meta color-scheme
  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', settings.theme === 'system' ? 'light dark' : settings.theme);
    }
    try {
      if (settings.theme === 'system') {
        localStorage.removeItem('signbridge_color_scheme');
      } else {
        localStorage.setItem('signbridge_color_scheme', settings.theme);
      }
      localStorage.setItem('signbridge_high_contrast', String(settings.highContrast));
      localStorage.setItem('signbridge_font_scale', String(settings.fontScale));
      localStorage.setItem('signbridge_settings', JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }

    if (settings.highContrast) {
      document.documentElement.dataset.contrast = 'high';
    } else {
      delete document.documentElement.dataset.contrast;
    }
    document.documentElement.style.setProperty('--font-scale', String(settings.fontScale));
  }, [settings]);

  // Optional local Python Flask health check (127.0.0.1:5000) — never blocks UI
  useEffect(() => {
    let active = true;
    fetch('http://127.0.0.1:5000/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) {
          setBackend({
            connected: true,
            modelLoaded: Boolean(data.model_loaded),
            modelVersion: data.model_version || 'v0.1.0',
            vocabSize: data.vocab_size || VOCABULARY.length,
          });
        }
      })
      .catch(() => {
        // Standalone UI mode when Python backend is not running yet
      });
    return () => {
      active = false;
    };
  }, []);

  const acceptConsent = useCallback(() => {
    setConsentAccepted(true);
    try {
      localStorage.setItem('signbridge_consent', 'true');
    } catch {}
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const addSentenceToHistory = useCallback((words: string[], spoken: boolean) => {
    if (words.length === 0) return;
    const item: SentenceHistoryItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ts: Date.now(),
      words,
      displayText: words.join(' '),
      spoken,
    };
    setSentenceHistory((prev) => {
      const next = [item, ...prev].slice(0, 50);
      try {
        localStorage.setItem('signbridge_sentences', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const clearSentenceHistory = useCallback(() => {
    setSentenceHistory([]);
    try {
      localStorage.removeItem('signbridge_sentences');
    } catch {}
  }, []);

  const addMessage = useCallback((sender: 'signer' | 'partner', text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const msg: ConversationMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ts: Date.now(),
      sender,
      text: trimmed,
    };
    setMessages((prev) => {
      const next = [...prev, msg];
      try {
        localStorage.setItem('signbridge_messages', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const clearMessages = useCallback(() => {
    setMessages([]);
    try {
      localStorage.removeItem('signbridge_messages');
    } catch {}
  }, []);

  const setQuickReplies = useCallback((replies: string[]) => {
    setQuickRepliesState(replies);
    try {
      localStorage.setItem('signbridge_quick_replies', JSON.stringify(replies));
    } catch {}
  }, []);

  const addFeedback = useCallback((entry: Omit<FeedbackEntry, 'id' | 'ts'>) => {
    const full: FeedbackEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ts: Date.now(),
    };
    setFeedbackLog((prev) => {
      const next = [full, ...prev];
      try {
        localStorage.setItem('signbridge_feedback', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const recordPractice = useCallback((signId: string, success: boolean) => {
    setProgress((prev) => {
      const curr = prev[signId] || { attempts: 0, successes: 0, lastPractisedTs: null };
      const next = {
        ...prev,
        [signId]: {
          attempts: curr.attempts + 1,
          successes: curr.successes + (success ? 1 : 0),
          lastPractisedTs: Date.now(),
        },
      };
      try {
        localStorage.setItem('signbridge_progress', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const resetProgress = useCallback(() => {
    setProgress({});
    try {
      localStorage.removeItem('signbridge_progress');
    } catch {}
  }, []);

  const stopSpeaking = useCallback(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingText(null);
  }, []);

  const speakText = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      if (!('speechSynthesis' in window)) {
        setTtsNotice('Offline speech synthesis unavailable in this browser — continuing in text-only mode.');
        return;
      }
      const voices = window.speechSynthesis.getVoices();
      if (voices.length === 0) {
        setTtsNotice('No OS speech voice detected — displaying text visually (text-only mode).');
      } else {
        setTtsNotice(null);
      }

      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(trimmed);
      utter.rate = settings.speechRate;
      utter.volume = settings.speechVolume;
      if (settings.selectedVoiceURI) {
        const match = voices.find((v) => v.voiceURI === settings.selectedVoiceURI);
        if (match) utter.voice = match;
      }
      utter.onstart = () => setSpeakingText(trimmed);
      utter.onend = () => setSpeakingText(null);
      utter.onerror = () => {
        setSpeakingText(null);
        setTtsNotice('Speech output interrupted — text remains visible on screen.');
      };
      setSpeakingText(trimmed);
      window.speechSynthesis.speak(utter);
    },
    [settings.speechRate, settings.speechVolume, settings.selectedVoiceURI]
  );

  const exportAllData = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings,
      sentenceHistory,
      messages,
      feedbackLog,
      progress,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `signbridge-local-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [settings, sentenceHistory, messages, feedbackLog, progress]);

  const deleteAllLocalData = useCallback(() => {
    setSentenceHistory([]);
    setMessages([]);
    setFeedbackLog([]);
    setProgress({});
    setQuickRepliesState(DEFAULT_QUICK_REPLIES);
    try {
      localStorage.removeItem('signbridge_sentences');
      localStorage.removeItem('signbridge_messages');
      localStorage.removeItem('signbridge_feedback');
      localStorage.removeItem('signbridge_progress');
      localStorage.removeItem('signbridge_quick_replies');
    } catch {}
  }, []);

  return (
    <AppContext.Provider
      value={{
        consentAccepted,
        acceptConsent,
        settings,
        updateSettings,
        resetSettings,
        sentenceHistory,
        addSentenceToHistory,
        clearSentenceHistory,
        messages,
        addMessage,
        clearMessages,
        quickReplies,
        setQuickReplies,
        feedbackLog,
        addFeedback,
        progress,
        recordPractice,
        resetProgress,
        backend,
        speakingText,
        ttsNotice,
        speakText,
        stopSpeaking,
        exportAllData,
        deleteAllLocalData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
