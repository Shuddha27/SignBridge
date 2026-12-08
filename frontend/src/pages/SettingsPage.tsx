import React, { useEffect, useState } from 'react';
import { Download, Trash2, RotateCcw, Sun, Moon, Monitor, Contrast, Volume2, Shield } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ThemeMode } from '../types';

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    resetSettings,
    exportAllData,
    deleteAllLocalData,
    speakText,
    feedbackLog,
    sentenceHistory,
  } = useApp();

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const loadVoices = () => setVoices(window.speechSynthesis.getVoices());
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }, []);

  return (
    <div className="stack-md">
      <div className="flex-between">
        <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Settings &amp; Accessibility</h1>
        <button type="button" className="btn btn-sm" onClick={resetSettings}>
          <RotateCcw size={15} aria-hidden="true" />
          <span>Reset to Defaults</span>
        </button>
      </div>

      {/* Appearance & Accessibility */}
      <section className="glass-card stack-md" style={{ padding: '0.95rem 1.05rem' }}>
        <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Appearance &amp; Accessibility (WCAG 2.1 AA)</h2>

        <div className="flex-between">
          <div>
            <strong>Theme Mode</strong>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Cream &amp; Forest Green (Light), Deep Pine (Dark), or System default
            </div>
          </div>
          <div className="flex-row">
            {(
              [
                { id: 'system', label: 'System', Icon: Monitor },
                { id: 'light', label: 'Light (Cream/Green)', Icon: Sun },
                { id: 'dark', label: 'Dark', Icon: Moon },
              ] as { id: ThemeMode; label: string; Icon: typeof Sun }[]
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`btn btn-sm ${settings.theme === id ? 'btn-primary' : ''}`}
                onClick={() => updateSettings({ theme: id })}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex-between">
          <div>
            <strong>High-Contrast Mode</strong>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Maximises border and text contrast (ACC-07)
            </div>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${settings.highContrast ? 'btn-primary' : ''}`}
            onClick={() => updateSettings({ highContrast: !settings.highContrast })}
          >
            <Contrast size={15} aria-hidden="true" />
            <span>{settings.highContrast ? 'High Contrast: On' : 'High Contrast: Off'}</span>
          </button>
        </div>

        <div className="flex-between">
          <div>
            <strong>Text Size Scale ({Math.round(settings.fontScale * 100)}%)</strong>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Supports up to 200% zoom without layout loss (ACC-03)
            </div>
          </div>
          <div className="flex-row">
            {[1, 1.25, 1.5, 2].map((scale) => (
              <button
                key={scale}
                type="button"
                className={`btn btn-sm ${settings.fontScale === scale ? 'btn-primary' : ''}`}
                onClick={() => updateSettings({ fontScale: scale })}
              >
                {scale * 100}%
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Recognition & Safety */}
      <section className="glass-card stack-md" style={{ padding: '0.95rem 1.05rem' }}>
        <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Recognition &amp; Safety</h2>

        <div className="flex-between">
          <div>
            <strong>Sentence Confirmation Mode</strong>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Confirm mode (default) prevents unconfirmed words from being spoken (SAF-02)
            </div>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${settings.confirmMode ? 'btn-primary' : ''}`}
            onClick={() => updateSettings({ confirmMode: !settings.confirmMode })}
          >
            {settings.confirmMode ? 'Confirm Mode (Safe Default)' : 'Auto Mode'}
          </button>
        </div>

        <div className="flex-between">
          <div>
            <strong>Confidence Threshold ({Math.round(settings.confidenceThreshold * 100)}%)</strong>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Predictions below this show “Not sure” instead of guessing (SAF-03)
            </div>
          </div>
          <input
            type="range"
            min={0.5}
            max={0.95}
            step={0.05}
            value={settings.confidenceThreshold}
            onChange={(e) => updateSettings({ confidenceThreshold: parseFloat(e.target.value) })}
            aria-label="Confidence threshold"
          />
        </div>
      </section>

      {/* Offline Speech (TTS) */}
      <section className="glass-card stack-md" style={{ padding: '0.95rem 1.05rem' }}>
        <div className="flex-between">
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Offline Text-to-Speech</h2>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => speakText('Hello, I need help')}
          >
            <Volume2 size={15} aria-hidden="true" />
            <span>Test Voice</span>
          </button>
        </div>

        <div className="flex-between">
          <span>Speech Rate ({settings.speechRate.toFixed(1)}x)</span>
          <input
            type="range"
            min={0.6}
            max={1.5}
            step={0.1}
            value={settings.speechRate}
            onChange={(e) => updateSettings({ speechRate: parseFloat(e.target.value) })}
            aria-label="Speech rate"
          />
        </div>

        <div className="flex-between">
          <span>OS Voice ({voices.length} available)</span>
          <select
            className="select"
            style={{ maxWidth: '340px' }}
            value={settings.selectedVoiceURI}
            onChange={(e) => updateSettings({ selectedVoiceURI: e.target.value })}
            aria-label="Select speech voice"
          >
            <option value="">System Default Voice</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Privacy, Opt-In Contribution & Local Data */}
      <section className="glass-card stack-md" style={{ padding: '0.95rem 1.05rem' }}>
        <div className="flex-row">
          <Shield size={18} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Privacy &amp; Local Data (DPDP Spirit)</h2>
        </div>

        <label className="flex-row" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={settings.contributeLandmarks}
            onChange={(e) => updateSettings({ contributeLandmarks: e.target.checked })}
          />
          <span>
            <strong>Opt-in:</strong> Allow saving anonymised hand-landmark sequences (never video) to local quarantine folder for future model improvement (off by default).
          </span>
        </label>

        <div className="flex-between" style={{ paddingTop: '0.5rem', borderTop: '1px solid var(--glass-border)' }}>
          <span style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Stored locally: {sentenceHistory.length} sentences, {feedbackLog.length} feedback logs. Zero video stored.
          </span>
          <div className="flex-row">
            <button type="button" className="btn btn-sm btn-primary" onClick={exportAllData}>
              <Download size={15} aria-hidden="true" />
              <span>Export Local Data (JSON)</span>
            </button>
            {!confirmDelete ? (
              <button type="button" className="btn btn-sm btn-danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} aria-hidden="true" />
                <span>Delete All Data</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => {
                  deleteAllLocalData();
                  setConfirmDelete(false);
                }}
              >
                Confirm Delete Everything
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
