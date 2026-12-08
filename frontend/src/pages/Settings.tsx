import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import type { AppSettings, TTSVoice } from '../lib/types';

interface SettingsProps {
  settings: AppSettings;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onResetAll: () => void;
}

export const Settings: React.FC<SettingsProps> = ({ settings, onUpdate, onResetAll }) => {
  const [voices, setVoices] = useState<TTSVoice[]>([]);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    api.ttsVoices().then((r) => setVoices(r.voices)).catch(() => {});
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devs) => setCameras(devs.filter((d) => d.kind === 'videoinput')))
        .catch(() => {});
    }
  }, []);

  const handleExport = async () => {
    const data = await api.exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `signbridge-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm" style={{ color: 'var(--sb-muted)' }}>
          All preferences are saved locally on this device.
        </p>
      </div>

      {/* Language */}
      <section className="sb-card p-5 flex flex-col gap-3">
        <h2 className="text-base font-bold">Language</h2>
        <div className="flex gap-2">
          {[
            { id: 'en', label: 'English' },
            { id: 'hi', label: 'हिन्दी (Hindi)' },
          ].map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => onUpdate({ language: l.id as 'en' | 'hi' })}
              className="px-4 py-2 rounded-xl border text-sm font-semibold sb-transition"
              style={{
                backgroundColor: settings.language === l.id ? 'var(--sb-primary)' : 'var(--sb-bg)',
                borderColor: settings.language === l.id ? 'var(--sb-primary)' : 'var(--sb-border)',
                color: settings.language === l.id ? '#FFFFFF' : 'var(--sb-text)',
              }}
            >
              {l.label}
            </button>
          ))}
        </div>
      </section>

      {/* Voice & Speech */}
      <section className="sb-card p-5 flex flex-col gap-4">
        <h2 className="text-base font-bold">Voice & Speech (Offline pyttsx3)</h2>
        <label className="text-sm font-medium flex flex-col gap-1">
          OS Voice
          <select
            value={settings.voice_id}
            onChange={(e) => onUpdate({ voice_id: e.target.value })}
            className="px-3 py-2 rounded-xl border"
            style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-bg)' }}
          >
            <option value="">System Default Voice</option>
            {voices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm font-medium flex flex-col gap-1">
          Speech Speed ({settings.speech_rate} WPM)
          <input
            type="range"
            min={110}
            max={250}
            step={5}
            value={settings.speech_rate}
            onChange={(e) => onUpdate({ speech_rate: Number(e.target.value) })}
          />
        </label>
      </section>

      {/* Recognition */}
      <section className="sb-card p-5 flex flex-col gap-4">
        <h2 className="text-base font-bold">Recognition</h2>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Sentence Input Mode</span>
          <div className="flex gap-2">
            {(['confirm', 'auto'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onUpdate({ input_mode: m })}
                className="px-4 py-2 rounded-xl border text-sm font-semibold capitalize"
                style={{
                  backgroundColor: settings.input_mode === m ? 'var(--sb-primary)' : 'var(--sb-bg)',
                  borderColor: settings.input_mode === m ? 'var(--sb-primary)' : 'var(--sb-border)',
                  color: settings.input_mode === m ? '#FFFFFF' : 'var(--sb-text)',
                }}
              >
                {m === 'confirm' ? 'Confirm (Default)' : 'Auto'}
              </button>
            ))}
          </div>
          {settings.input_mode === 'auto' && (
            <p className="text-xs flex items-center gap-1.5 font-medium" style={{ color: 'var(--sb-accent)' }}>
              <AlertTriangle size={14} /> Warning: Auto mode adds recognised words immediately without confirmation and can add wrong words.
            </p>
          )}
        </div>

        <label className="text-sm font-medium flex flex-col gap-1">
          Confidence Threshold ({Math.round(settings.confidence_threshold * 100)}%)
          <input
            type="range"
            min={0.6}
            max={0.95}
            step={0.05}
            value={settings.confidence_threshold}
            onChange={(e) => onUpdate({ confidence_threshold: Number(e.target.value) })}
          />
        </label>

        <label className="text-sm font-medium flex flex-col gap-1">
          Hand Detection Sensitivity ({Math.round((settings.detection_confidence ?? 0.35) * 100)}%)
          <input
            type="range"
            min={0.30}
            max={0.60}
            step={0.05}
            value={settings.detection_confidence ?? 0.35}
            onChange={(e) => onUpdate({ detection_confidence: Number(e.target.value) })}
          />
          <span className="text-xs" style={{ color: 'var(--sb-muted)' }}>
            Lower (30–35%) helps in dim lighting; higher reduces false hand detections.
          </span>
        </label>

        <label className="text-sm font-medium flex flex-col gap-1">
          Camera
          <select
            value={settings.camera_id}
            onChange={(e) => onUpdate({ camera_id: e.target.value })}
            className="px-3 py-2 rounded-xl border"
            style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-bg)' }}
          >
            <option value="">Default Webcam</option>
            {cameras.map((cam, idx) => (
              <option key={cam.deviceId} value={cam.deviceId}>
                {cam.label || `Camera ${idx + 1}`}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center justify-between text-sm font-medium cursor-pointer">
          <span>Show hand landmark skeleton overlay</span>
          <input
            type="checkbox"
            checked={settings.landmark_overlay}
            onChange={(e) => onUpdate({ landmark_overlay: e.target.checked })}
          />
        </label>
      </section>

      {/* Appearance */}
      <section className="sb-card p-5 flex flex-col gap-4">
        <h2 className="text-base font-bold">Appearance</h2>

        <label className="flex items-center justify-between text-sm font-medium cursor-pointer">
          <span>Dark mode</span>
          <input
            type="checkbox"
            checked={settings.dark_mode}
            onChange={(e) => onUpdate({ dark_mode: e.target.checked })}
          />
        </label>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Caption Text Size</span>
          <div className="flex gap-2">
            {(['normal', 'large', 'xlarge'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onUpdate({ text_size: sz })}
                className="px-3.5 py-1.5 rounded-xl border text-xs font-semibold capitalize"
                style={{
                  backgroundColor: settings.text_size === sz ? 'var(--sb-primary)' : 'var(--sb-bg)',
                  borderColor: settings.text_size === sz ? 'var(--sb-primary)' : 'var(--sb-border)',
                  color: settings.text_size === sz ? '#FFFFFF' : 'var(--sb-text)',
                }}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Data & Privacy */}
      <section className="sb-card p-5 flex flex-col gap-3">
        <h2 className="text-base font-bold">Data & Privacy</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="px-4 py-2 rounded-xl border text-sm font-semibold flex items-center gap-1.5"
            style={{ borderColor: 'var(--sb-border)' }}
          >
            <Download size={15} /> Export my data (.json)
          </button>
          <button
            type="button"
            onClick={() => api.clearHistory()}
            className="px-4 py-2 rounded-xl border text-sm font-semibold"
            style={{ borderColor: 'var(--sb-border)', color: 'var(--sb-danger)' }}
          >
            Delete history
          </button>
          {confirmReset ? (
            <button
              type="button"
              onClick={() => {
                onResetAll();
                setConfirmReset(false);
              }}
              className="px-4 py-2 rounded-xl text-sm font-bold text-white"
              style={{ backgroundColor: 'var(--sb-danger)' }}
            >
              Confirm Delete All Local Data
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-4 py-2 rounded-xl border text-sm font-semibold flex items-center gap-1.5"
              style={{ borderColor: 'var(--sb-border)', color: 'var(--sb-danger)' }}
            >
              <Trash2 size={15} /> Delete my data
            </button>
          )}
        </div>
      </section>

      {/* About & Honest Limits (Section 4 & 7.4) */}
      <section className="sb-card p-5 flex flex-col gap-2">
        <h2 className="text-base font-bold">About SignBridge</h2>
        <p className="text-sm" style={{ color: 'var(--sb-muted)' }}>
          SignBridge is an offline-first Indian Sign Language (ISL) assistant for 25 essential counter and everyday signs.
        </p>
        <ul className="text-sm list-disc pl-5 flex flex-col gap-1" style={{ color: 'var(--sb-muted)' }}>
          <li>It recognises only the fixed 25-sign vocabulary and does not translate fluent ISL.</li>
          <li>It does not model ISL grammar or non-manual markers (facial expressions, mouth patterns) in this release.</li>
          <li>ISL signs vary across Indian regions and Deaf schools; always confirm recognised words before speaking.</li>
          <li>No raw video is ever stored; all landmarks, history, and learning progress stay local on your device.</li>
        </ul>
      </section>
    </div>
  );
};
