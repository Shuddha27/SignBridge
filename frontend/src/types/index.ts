export type SignCategory =
  | 'Greetings & Courtesy'
  | 'Responses & Urgency'
  | 'Pronouns, Verbs & Questions'
  | 'Everyday Needs'
  | 'Health & Places'
  | 'People';

export interface SignEntry {
  id: string;
  label: string;
  hindi: string;
  category: SignCategory;
  phase1: boolean;
  signType: 'static' | 'dynamic';
  hands: 1 | 2;
  description: string;
  example: string;
  islValidated: boolean;
}

export interface PredictionResult {
  label: string;
  confidence: number;
  alternatives: { label: string; confidence: number }[];
  isIdle: boolean;
  isUncertain: boolean;
  timestamp: number;
}

export interface SentenceHistoryItem {
  id: string;
  ts: number;
  words: string[];
  displayText: string;
  spoken: boolean;
}

export interface ConversationMessage {
  id: string;
  ts: number;
  sender: 'signer' | 'partner';
  text: string;
}

export interface FeedbackEntry {
  id: string;
  ts: number;
  predictedLabel: string;
  correctedLabel: string;
  confidence: number;
  modelVersion: string;
}

export interface SignProgress {
  attempts: number;
  successes: number;
  lastPractisedTs: number | null;
}

export type ThemeMode = 'system' | 'light' | 'dark';

export interface AppSettings {
  theme: ThemeMode;
  highContrast: boolean;
  fontScale: number;
  confidenceThreshold: number;
  confirmMode: boolean; // true = Confirm mode (default, SAF-02), false = Auto mode
  mirroredPreview: boolean;
  showSkeleton: boolean;
  pushToRecognise: boolean;
  speechRate: number;
  speechVolume: number;
  selectedVoiceURI: string;
  selectedCameraId: string;
  contributeLandmarks: boolean; // opt-in, default false (FR-FBK-03)
  partnerFontSizePx: number;
}
