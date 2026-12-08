import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Award, CheckCircle2, Flame, Sparkles, Video } from 'lucide-react';
import { Camera, type CameraHandle } from '../components/Camera';
import { SignCard } from '../components/SignCard';
import { api } from '../lib/api';
import type { AppSettings, LearnProgress, SignItem } from '../lib/types';
import { ReconnectingSocket } from '../lib/ws';

interface LearnProps {
  signs: SignItem[];
  categories: string[];
  trainedSigns: string[];
  progress: LearnProgress | null;
  settings: AppSettings;
  onOpenLesson: (signId: string) => void;
}

export const Learn: React.FC<LearnProps> = ({ signs, categories, trainedSigns, progress, settings, onOpenLesson }) => {
  const [showRecord, setShowRecord] = useState(false);
  const [recSignId, setRecSignId] = useState(signs[0]?.id || 'hello');
  const [signerId, setSignerId] = useState('local_signer');
  const [consent, setConsent] = useState(false);
  const [recording, setRecording] = useState(false);
  const [capturedFrames, setCapturedFrames] = useState<number[][]>([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [retraining, setRetraining] = useState(false);

  const recCamRef = useRef<CameraHandle | null>(null);
  const recSockRef = useRef<ReconnectingSocket<{ has_hands: boolean; landmarks: number[][][]; frame_126: number[] }> | null>(null);
  const recordingRef = useRef(recording);
  recordingRef.current = recording;

  useEffect(() => {
    if (!showRecord) return;
    const sock = new ReconnectingSocket<{ has_hands: boolean; landmarks: number[][][]; frame_126: number[] }>(
      '/ws/record',
      (msg) => {
        recCamRef.current?.drawLandmarks(msg.landmarks || []);
        if (recordingRef.current && msg.frame_126) {
          setCapturedFrames((prev) => {
            if (prev.length >= 30) {
              setRecording(false);
              return prev;
            }
            return [...prev, msg.frame_126];
          });
        }
      }
    );
    recSockRef.current = sock;
    return () => sock.close();
  }, [showRecord]);

  const handleRecFrame = useCallback((b64: string) => {
    recSockRef.current?.send({ image: b64, mirrored: true });
  }, []);

  const handleSaveTake = async () => {
    if (!consent || capturedFrames.length < 5) return;
    const res = await api.saveRecordedTake({
      sign_id: recSignId,
      signer_id: signerId,
      consent_granted: consent,
      frames: capturedFrames,
    });
    setSavedMsg(`Saved ${res.file} (${res.shape.join('×')} landmarks only — no video stored)`);
    setCapturedFrames([]);
  };

  const phase1Signs = signs.filter((s) => s.phase === 1);
  const phase1Learned = phase1Signs.filter((s) => progress?.signs?.[s.id]?.status === 'learned').length;
  const phase2Unlocked = phase1Learned === phase1Signs.length && phase1Signs.length > 0;
  const totalLearned = signs.filter((s) => progress?.signs?.[s.id]?.status === 'learned').length;

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-6">
      {/* Header + Stats */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Learn ISL</h1>
          <p className="text-sm" style={{ color: 'var(--sb-muted)' }}>
            Watch → Practise → Quiz → Mastered. Complete the 12 Phase 1 signs to unlock all 25.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowRecord((v) => !v)}
          className="px-4 py-2 rounded-xl border text-sm font-semibold flex items-center gap-2 sb-transition"
          style={{
            borderColor: 'var(--sb-border)',
            backgroundColor: showRecord ? 'var(--sb-primary-soft)' : 'var(--sb-surface)',
            color: showRecord ? 'var(--sb-primary)' : 'var(--sb-text)',
          }}
        >
          <Video size={16} /> {showRecord ? 'Close Record Mode' : 'Record Mode (Contribute Landmarks)'}
        </button>
      </div>

      {/* Progress Banner */}
      <div className="sb-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2 font-bold" style={{ color: 'var(--sb-accent)' }}>
            <Flame size={20} /> {progress?.streak ?? 0} day streak
          </div>
          <div className="flex items-center gap-2 font-bold" style={{ color: 'var(--sb-primary)' }}>
            <Sparkles size={18} /> {progress?.xp ?? 0} XP
          </div>
          <div className="flex items-center gap-2 font-bold" style={{ color: 'var(--sb-success)' }}>
            <Award size={18} /> {totalLearned} / 25 Learned
          </div>
        </div>

        <div className="w-full sm:w-64">
          <div className="flex justify-between text-xs mb-1" style={{ color: 'var(--sb-muted)' }}>
            <span>Phase 1 Mastery</span>
            <span>{phase1Learned}/12</span>
          </div>
          <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--sb-border)' }}>
            <div
              className="h-full rounded-full sb-transition"
              style={{
                width: `${Math.round((phase1Learned / Math.max(1, phase1Signs.length)) * 100)}%`,
                backgroundColor: 'var(--sb-success)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Optional Record Mode Panel (Section 7.3) */}
      {showRecord && (
        <div className="sb-card p-5 flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-bold">Record Mode — Landmark Data Collection</h2>
            <p className="text-sm" style={{ color: 'var(--sb-muted)' }}>
              Stores wrist-normalised (30, 126) landmark <code>.npy</code> arrays locally. Raw video is never saved.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Camera
              ref={recCamRef}
              active={showRecord}
              cameraId={settings.camera_id}
              showLandmarks
              onFrame={handleRecFrame}
              statusPill={{
                text: recording ? `Recording ${capturedFrames.length}/30` : `${capturedFrames.length}/30 frames ready`,
                tone: recording ? 'live' : 'muted',
              }}
            />

            <div className="flex flex-col gap-3">
              <label className="text-sm font-medium flex flex-col gap-1">
                Sign
                <select
                  value={recSignId}
                  onChange={(e) => setRecSignId(e.target.value)}
                  className="px-3 py-2 rounded-xl border"
                  style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-bg)' }}
                >
                  {signs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} ({s.label_hi})
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-medium flex flex-col gap-1">
                Signer ID (for signer-independent split)
                <input
                  type="text"
                  value={signerId}
                  onChange={(e) => setSignerId(e.target.value)}
                  className="px-3 py-2 rounded-xl border"
                  style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-bg)' }}
                />
              </label>

              <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-1"
                />
                <span>
                  I consent to saving only anonymised hand-landmark coordinates (<code>.npy</code>) locally on this device.
                </span>
              </label>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSavedMsg(null);
                    setCapturedFrames([]);
                    setRecording(true);
                  }}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-white"
                  style={{ backgroundColor: 'var(--sb-primary)' }}
                >
                  Record 30-frame take
                </button>
                <button
                  type="button"
                  disabled={!consent || capturedFrames.length < 5}
                  onClick={handleSaveTake}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-40 flex items-center gap-1.5"
                  style={{ backgroundColor: 'var(--sb-success)' }}
                >
                  <CheckCircle2 size={16} /> Keep & Save Take
                </button>
                <button
                  type="button"
                  onClick={() => setCapturedFrames([])}
                  className="px-4 py-2 rounded-xl border text-sm font-medium"
                  style={{ borderColor: 'var(--sb-border)' }}
                >
                  Discard
                </button>
                <button
                  type="button"
                  disabled={retraining}
                  onClick={async () => {
                    setRetraining(true);
                    try {
                      const r = await api.retrainModel();
                      setSavedMsg(`Model retrained (${r.model_type}, ${r.samples} samples)! Ready in Translate & Learn.`);
                    } finally {
                      setRetraining(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: 'var(--sb-accent)' }}
                >
                  {retraining ? 'Retraining...' : 'Retrain Model Now'}
                </button>
              </div>

              {savedMsg && (
                <p className="text-xs font-semibold" style={{ color: 'var(--sb-success)' }}>
                  {savedMsg}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 25-Sign Grid grouped by Category */}
      {categories.map((cat) => {
        const catSigns = signs.filter((s) => s.category === cat);
        if (!catSigns.length) return null;
        return (
          <section key={cat} className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{cat}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {catSigns.map((sign) => {
                const locked = sign.phase === 2 && !phase2Unlocked;
                return (
                  <SignCard
                    key={sign.id}
                    sign={sign}
                    progress={progress?.signs?.[sign.id]}
                    trained={trainedSigns.includes(sign.id)}
                    locked={locked}
                    onClick={() => onOpenLesson(sign.id)}
                  />
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};
