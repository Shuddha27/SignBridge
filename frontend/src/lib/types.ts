export type InputMode = 'confirm' | 'auto';
export type Language = 'en' | 'hi';
export type TextSize = 'normal' | 'large' | 'xlarge';

export interface SignBreakdown {
  handshape: string;
  movement: string;
  location: string;
  hands_note: string;
}

export interface SignItem {
  id: string;
  label: string;
  label_hi: string;
  category: string;
  phase: 1 | 2;
  type: 'static' | 'dynamic';
  hands: 1 | 2;
  validation_status: string;
  learn_gif: string;
  sign_gif: string;
  breakdown: SignBreakdown;
}

export interface VocabularyPayload {
  version: string;
  reference_authority: string;
  categories: string[];
  signs: SignItem[];
}

export interface TopCandidate {
  id: string;
  label: string;
  confidence: number;
}

export interface SentenceState {
  mode: InputMode;
  words: string[];
  pending_word: string | null;
  text: string;
  can_undo: boolean;
}

export interface TranslateFrameResponse {
  status: 'no_hands' | 'buffering' | 'idle' | 'not_sure' | 'recognised' | 'landmarker_missing';
  label: string;
  sign_id?: string | null;
  confidence: number;
  streak?: number;
  top3: TopCandidate[];
  landmarks: number[][][];
  buffer_fill?: number;
  sentence: SentenceState;
  accepted: boolean;
  accepted_word?: string | null;
  latency_ms: number;
}

export interface LearnScore {
  sign_id: string;
  overall_score: number;
  handshape_score: number;
  movement_score: number;
  location_score: number;
  passed: boolean;
  weakest_part: 'handshape' | 'movement' | 'location';
  feedback: string;
}

export interface SignProgress {
  status: 'not_started' | 'practising' | 'learned';
  practice_passes: number;
  quiz_passes: number;
  best_score: number;
  attempts: Array<{ kind: string; score: number; passed: boolean; at: string }>;
}

export interface LearnProgress {
  xp: number;
  streak: number;
  last_active_date: string;
  daily_goal: number;
  today_date: string;
  today_signs: string[];
  signs: Record<string, SignProgress>;
}

export interface ConversationEntry {
  id: string;
  speaker: 'signer' | 'partner';
  text: string;
  timestamp: string;
}

export interface HistorySession {
  id: string;
  created_at: string;
  sentences: string[];
  signs_used: string[];
  entries: ConversationEntry[];
}

export interface AppSettings {
  language: Language;
  voice_id: string;
  speech_rate: number;
  input_mode: InputMode;
  confidence_threshold: number;
  detection_confidence: number;
  landmark_overlay: boolean;
  dark_mode: boolean;
  text_size: TextSize;
  camera_id: string;
}

export interface TTSVoice {
  id: string;
  name: string;
  languages: string;
}
