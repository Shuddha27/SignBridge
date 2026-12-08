import type {
  AppSettings,
  ConversationEntry,
  HistorySession,
  InputMode,
  LearnProgress,
  SentenceState,
  TTSVoice,
  VocabularyPayload,
} from './types';

const API_BASE = (import.meta as any).env?.VITE_API_URL || '';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () =>
    request<{
      status: string;
      model_loaded: boolean;
      model_type: string | null;
      model_version: string | null;
      landmarker_loaded: boolean;
      tts_available: boolean;
      classes: string[];
      trained_signs: string[];
      overall_accuracy: number | null;
      warnings: string[];
    }>('/api/health'),

  vocabulary: () => request<VocabularyPayload>('/api/vocabulary'),

  getSentence: () => request<SentenceState>('/api/sentence'),
  sentenceAction: (payload: {
    action: 'confirm' | 'dismiss' | 'delete_last' | 'clear' | 'undo' | 'replace' | 'set_mode';
    word?: string;
    index?: number;
    mode?: InputMode;
  }) =>
    request<SentenceState>('/api/sentence/action', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  ttsVoices: () => request<{ available: boolean; voices: TTSVoice[] }>('/api/tts/voices'),
  ttsSpeak: (text: string, rate?: number, voice_id?: string) =>
    request<{ spoken: boolean; tts_available: boolean }>('/api/tts/speak', {
      method: 'POST',
      body: JSON.stringify({ text, rate, voice_id }),
    }),
  ttsStop: () => request<{ stopped: boolean }>('/api/tts/stop', { method: 'POST' }),

  learnProgress: () => request<LearnProgress>('/api/learn/progress'),
  recordLearnEvent: (sign_id: string, kind: 'practice' | 'quiz', score: number, passed: boolean) =>
    request<LearnProgress>('/api/learn/event', {
      method: 'POST',
      body: JSON.stringify({ sign_id, kind, score, passed }),
    }),

  saveRecordedTake: (payload: {
    sign_id: string;
    signer_id: string;
    consent_granted: boolean;
    frames: number[][];
  }) =>
    request<{ saved: boolean; file: string; shape: number[] }>('/api/record/save', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listHistory: () => request<{ sessions: HistorySession[] }>('/api/history'),
  createHistory: (sentences: string[], signs_used: string[], entries: ConversationEntry[]) =>
    request<{ session: HistorySession }>('/api/history', {
      method: 'POST',
      body: JSON.stringify({ sentences, signs_used, entries }),
    }),
  deleteHistory: (id: string) => request<{ deleted: boolean }>(`/api/history/${id}`, { method: 'DELETE' }),
  clearHistory: () => request<{ cleared: boolean }>('/api/history', { method: 'DELETE' }),

  getSettings: () => request<AppSettings>('/api/settings'),
  updateSettings: (patch: Partial<AppSettings>) =>
    request<AppSettings>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  exportData: () => request<Record<string, unknown>>('/api/data/export'),
  resetData: () => request<Record<string, unknown>>('/api/data/reset', { method: 'DELETE' }),
  retrainModel: () =>
    request<{ retrained: boolean; model_type: string; classes: number; samples: number; accuracy: number | null }>(
      '/api/model/retrain',
      { method: 'POST' }
    ),
};
