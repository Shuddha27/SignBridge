import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Award, CheckCircle2, FlipHorizontal, Sparkles } from 'lucide-react';
import { Camera, type CameraHandle } from '../components/Camera';
import { ScoreRing } from '../components/ScoreRing';
import { api } from '../lib/api';
import type { AppSettings, LearnProgress, LearnScore, SignItem } from '../lib/types';
import { ReconnectingSocket } from '../lib/ws';

type LessonStep = 'watch' | 'practise' | 'quiz' | 'mastered';

interface LessonProps {
  sign: SignItem;
  allSigns: SignItem[];
  trained: boolean;
  progress: LearnProgress | null;
  settings: AppSettings;
  onProgressUpdate: (p: LearnProgress) => void;
  onBack: () => void;
}

export const Lesson: React.FC<LessonProps> = ({
  sign,
  allSigns,
  trained,
  progress,
  settings,
  onProgressUpdate,
  onBack,
}) => {
  const [step, setStep] = useState<LessonStep>('watch');
  const [mirrored, setMirrored] = useState(true);
  const [demoSpeed, setDemoSpeed] = useState<0.5 | 1>(1);

  // Practise / Camera Quiz state
  const [framesCount, setFramesCount] = useState(0);
  const [liveScore, setLiveScore] = useState<LearnScore | null>(null);
  const [attemptRecorded, setAttemptRecorded] = useState(false);

  const lessonCamRef = useRef<CameraHandle | null>(null);

  // Quiz state
  const [quizType, setQuizType] = useState<'camera' | 'mcq'>('mcq');
  const [quizFeedback, setQuizFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const wsRef = useRef<ReconnectingSocket<{
    has_hands: boolean;
    landmarks: number[][][];
    frames_collected: number;
    score: LearnScore | null;
  }> | null>(null);

  const signProg = progress?.signs?.[sign.id];
  const practicePasses = signProg?.practice_passes ?? 0;
  const quizPasses = signProg?.quiz_passes ?? 0;
  const isMastered = signProg?.status === 'learned';

  useEffect(() => {
    const activeCam = step === 'practise' || (step === 'quiz' && quizType === 'camera');
    if (!activeCam) return;

    setAttemptRecorded(false);
    const sock = new ReconnectingSocket<{
      has_hands: boolean;
      landmarks: number[][][];
      frames_collected: number;
      score: LearnScore | null;
    }>(`/ws/learn/${sign.id}`, (msg) => {
      lessonCamRef.current?.drawLandmarks(msg.landmarks || []);
      setFramesCount(msg.frames_collected || 0);
      if (msg.score) setLiveScore(msg.score);
    });
    wsRef.current = sock;
    return () => sock.close();
  }, [step, quizType, sign.id]);

  const handleFrame = useCallback(
    (b64: string) => {
      wsRef.current?.send({ image: b64, mirrored });
    },
    [mirrored]
  );

  const submitPracticeAttempt = async () => {
    if (!liveScore) return;
    const updated = await api.recordLearnEvent(sign.id, 'practice', liveScore.overall_score, liveScore.passed);
    onProgressUpdate(updated);
    setAttemptRecorded(true);
    wsRef.current?.send({ type: 'reset' });
  };

  // Build 4-option MCQ from practised or phase-1 signs
  const mcqOptions = useMemo(() => {
    const pool = allSigns.filter(
      (s) => s.id !== sign.id && (progress?.signs?.[s.id] || s.phase === 1)
    );
    const distractors = pool.slice(0, 3);
    return [sign, ...distractors].sort((a, b) => a.label.localeCompare(b.label));
  }, [allSigns, sign, progress]);

  const handleMcqAnswer = async (chosen: SignItem) => {
    const ok = chosen.id === sign.id;
    if (ok) {
      const updated = await api.recordLearnEvent(sign.id, 'quiz', 100, true);
      onProgressUpdate(updated);
      setQuizFeedback({
        ok: true,
        msg: `Correct! That sign is "${sign.label}". (+20 XP)`,
      });
    } else {
      setQuizFeedback({
        ok: false,
        msg: `Close! Hint: ${sign.breakdown.movement} Try again!`,
      });
    }
  };

  const handleCameraQuizSubmit = async () => {
    if (!liveScore) return;
    if (liveScore.passed) {
      const updated = await api.recordLearnEvent(sign.id, 'quiz', liveScore.overall_score, true);
      onProgressUpdate(updated);
      setQuizFeedback({
        ok: true,
        msg: `Great signing! ${liveScore.overall_score}% match on "${sign.label}". (+20 XP)`,
      });
    } else {
      setQuizFeedback({
        ok: false,
        msg: `Almost (${liveScore.overall_score}%). Tip: ${liveScore.feedback}`,
      });
    }
  };

  const stepsOrder: Array<{ id: LessonStep; label: string }> = [
    { id: 'watch', label: '1. Watch' },
    { id: 'practise', label: '2. Practise' },
    { id: 'quiz', label: '3. Quiz' },
    { id: 'mastered', label: '4. Mastered' },
  ];

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="px-3 py-2 rounded-xl border text-sm font-medium flex items-center gap-1.5"
          style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-surface)' }}
        >
          <ArrowLeft size={16} /> Back to Learn
        </button>

        <div className="text-sm font-semibold" style={{ color: 'var(--sb-muted)' }}>
          {practicePasses}/3 practice · {quizPasses}/1 quiz
        </div>
      </div>

      {/* Title & Stepper */}
      <div className="sb-card p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold">
              {sign.label} <span className="font-normal text-lg" style={{ color: 'var(--sb-muted)' }}>({sign.label_hi})</span>
            </h1>
            <p className="text-sm" style={{ color: 'var(--sb-muted)' }}>
              {sign.category} · {sign.breakdown.hands_note}
            </p>
          </div>
          {isMastered && (
            <span
              className="px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--sb-success-soft)', color: 'var(--sb-success)' }}
            >
              <Award size={14} /> Learned
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {stepsOrder.map((st) => {
            const active = step === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setQuizFeedback(null);
                  setStep(st.id);
                }}
                className="px-3 py-2 rounded-xl text-sm font-semibold border sb-transition"
                style={{
                  backgroundColor: active ? 'var(--sb-primary)' : 'var(--sb-bg)',
                  borderColor: active ? 'var(--sb-primary)' : 'var(--sb-border)',
                  color: active ? '#FFFFFF' : 'var(--sb-text)',
                }}
              >
                {st.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 1: Watch */}
      {step === 'watch' && (
        <div className="sb-card p-5 grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
          <div className="flex flex-col items-center gap-3">
            <div
              className="w-full aspect-[4/3] rounded-2xl border flex items-center justify-center overflow-hidden"
              style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-bg)' }}
            >
              <img
                src={sign.learn_gif}
                alt={`${sign.label} ISL demonstration`}
                className="w-full h-full object-contain"
                style={{
                  transform: mirrored ? 'scaleX(-1)' : 'none',
                  filter: demoSpeed === 0.5 ? 'contrast(1.02)' : 'none',
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setDemoSpeed((s) => (s === 1 ? 0.5 : 1))}
                className="px-3 py-1.5 rounded-xl border text-xs font-semibold"
                style={{ borderColor: 'var(--sb-border)' }}
              >
                Speed: {demoSpeed}×
              </button>
              <button
                type="button"
                onClick={() => setMirrored((m) => !m)}
                className="px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1"
                style={{
                  borderColor: mirrored ? 'var(--sb-primary)' : 'var(--sb-border)',
                  color: mirrored ? 'var(--sb-primary)' : 'var(--sb-text)',
                }}
              >
                <FlipHorizontal size={14} /> Mirror {mirrored ? 'On' : 'Off'}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">How to sign “{sign.label}”</h2>
            <div className="p-3 rounded-xl border" style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-bg)' }}>
              <div className="text-xs font-bold uppercase" style={{ color: 'var(--sb-muted)' }}>Handshape</div>
              <p className="text-sm mt-0.5">{sign.breakdown.handshape}</p>
            </div>
            <div className="p-3 rounded-xl border" style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-bg)' }}>
              <div className="text-xs font-bold uppercase" style={{ color: 'var(--sb-muted)' }}>Movement</div>
              <p className="text-sm mt-0.5">{sign.breakdown.movement}</p>
            </div>
            <div className="p-3 rounded-xl border" style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-bg)' }}>
              <div className="text-xs font-bold uppercase" style={{ color: 'var(--sb-muted)' }}>Location</div>
              <p className="text-sm mt-0.5">{sign.breakdown.location}</p>
            </div>

            <button
              type="button"
              onClick={() => setStep('practise')}
              className="mt-2 py-2.5 px-4 rounded-xl text-sm font-semibold text-white self-start"
              style={{ backgroundColor: 'var(--sb-primary)' }}
            >
              Next: Practise on Camera
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Practise */}
      {step === 'practise' && (
        !trained ? (
          <div className="sb-card p-6 text-center flex flex-col items-center gap-3">
            <h2 className="text-lg font-bold">Not trained yet</h2>
            <p className="text-sm max-w-md" style={{ color: 'var(--sb-muted)' }}>
              “{sign.label}” has no real trained reference model yet, so live camera scoring is disabled. You can still
              watch the demo or contribute takes in Record Mode.
            </p>
            <button
              type="button"
              onClick={() => setStep('watch')}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--sb-primary)' }}
            >
              Back to Watch
            </button>
          </div>
        ) : (
        <div className="sb-card p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-7">
            <Camera
              ref={lessonCamRef}
              active
              cameraId={settings.camera_id}
              mirrored={mirrored}
              showLandmarks
              onFrame={handleFrame}
              statusPill={{
                text: framesCount < 30 ? `Collecting window ${framesCount}/30` : 'Scoring live',
                tone: framesCount < 30 ? 'live' : 'ok',
              }}
            />
          </div>

          <div className="md:col-span-5 flex flex-col items-center text-center gap-4">
            <ScoreRing
              score={liveScore?.overall_score ?? 0}
              size={132}
              strokeWidth={12}
              sublabel="80% to pass"
            />

            <div className="w-full flex flex-col gap-2 text-left text-xs">
              {[
                { name: 'Handshape', val: liveScore?.handshape_score ?? 0 },
                { name: 'Movement', val: liveScore?.movement_score ?? 0 },
                { name: 'Location', val: liveScore?.location_score ?? 0 },
              ].map((part) => (
                <div key={part.name}>
                  <div className="flex justify-between font-semibold mb-0.5">
                    <span>{part.name}</span>
                    <span>{part.val}%</span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--sb-border)' }}>
                    <div
                      className="h-full rounded-full sb-transition"
                      style={{
                        width: `${part.val}%`,
                        backgroundColor: part.val >= 80 ? 'var(--sb-success)' : 'var(--sb-primary)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <p className="text-sm" style={{ color: 'var(--sb-muted)' }}>
              {liveScore?.feedback || `Copy the "${sign.label}" sign on camera to see your live match score.`}
            </p>

            <div className="flex flex-wrap gap-2 justify-center">
              <button
                type="button"
                disabled={!liveScore}
                onClick={submitPracticeAttempt}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
                style={{ backgroundColor: liveScore?.passed ? 'var(--sb-success)' : 'var(--sb-primary)' }}
              >
                {liveScore?.passed ? 'Save Passed Attempt (+10 XP)' : 'Check & Try Again'}
              </button>
              <button
                type="button"
                onClick={() => setStep('quiz')}
                className="px-4 py-2 rounded-xl border text-sm font-semibold"
                style={{ borderColor: 'var(--sb-border)' }}
              >
                Go to Quiz
              </button>
            </div>

            {attemptRecorded && (
              <p className="text-xs font-semibold" style={{ color: 'var(--sb-success)' }}>
                Attempt recorded! ({practicePasses}/3 passed practices)
              </p>
            )}
          </div>
        </div>
        )
      )}

      {/* Step 3: Quiz */}
      {step === 'quiz' && (
        <div className="sb-card p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Quick Quiz</h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setQuizFeedback(null);
                  setQuizType('mcq');
                }}
                className="px-3 py-1.5 rounded-xl border text-xs font-semibold"
                style={{
                  backgroundColor: quizType === 'mcq' ? 'var(--sb-primary-soft)' : 'var(--sb-bg)',
                  borderColor: quizType === 'mcq' ? 'var(--sb-primary)' : 'var(--sb-border)',
                }}
              >
                Type A: Pick from Video
              </button>
              <button
                type="button"
                disabled={!trained}
                onClick={() => {
                  setQuizFeedback(null);
                  setQuizType('camera');
                }}
                className="px-3 py-1.5 rounded-xl border text-xs font-semibold disabled:opacity-40"
                style={{
                  backgroundColor: quizType === 'camera' ? 'var(--sb-primary-soft)' : 'var(--sb-bg)',
                  borderColor: quizType === 'camera' ? 'var(--sb-primary)' : 'var(--sb-border)',
                }}
              >
                Type B: Sign on Camera {!trained ? '(Not trained yet)' : ''}
              </button>
            </div>
          </div>

          {quizType === 'mcq' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
              <img
                src={sign.learn_gif}
                alt="Quiz sign demonstration"
                className="w-full max-w-xs mx-auto rounded-2xl border bg-white"
                style={{ borderColor: 'var(--sb-border)' }}
              />
              <div className="flex flex-col gap-2.5">
                <p className="text-sm font-semibold">Which sign is shown in the demo?</p>
                {mcqOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleMcqAnswer(opt)}
                    className="px-4 py-3 rounded-xl border text-left font-semibold sb-transition hover:opacity-90"
                    style={{ borderColor: 'var(--sb-border)', backgroundColor: 'var(--sb-bg)' }}
                  >
                    {opt.label} <span className="text-xs font-normal" style={{ color: 'var(--sb-muted)' }}>({opt.label_hi})</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
              <Camera
                ref={lessonCamRef}
                active
                cameraId={settings.camera_id}
                mirrored={mirrored}
                showLandmarks
                onFrame={handleFrame}
              />
              <div className="flex flex-col gap-3">
                <p className="text-lg font-bold">Please sign: “{sign.label}”</p>
                <p className="text-sm" style={{ color: 'var(--sb-muted)' }}>
                  Current match: {liveScore?.overall_score ?? 0}% (80% needed)
                </p>
                <button
                  type="button"
                  disabled={!liveScore}
                  onClick={handleCameraQuizSubmit}
                  className="self-start px-5 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
                  style={{ backgroundColor: 'var(--sb-primary)' }}
                >
                  Check My Sign
                </button>
              </div>
            </div>
          )}

          {quizFeedback && (
            <div
              className="p-4 rounded-xl border flex items-center justify-between gap-3"
              style={{
                backgroundColor: quizFeedback.ok ? 'var(--sb-success-soft)' : 'var(--sb-accent-soft)',
                borderColor: quizFeedback.ok ? 'var(--sb-success)' : 'var(--sb-accent)',
              }}
            >
              <span className="text-sm font-semibold">{quizFeedback.msg}</span>
              {quizFeedback.ok && (
                <button
                  type="button"
                  onClick={() => setStep('mastered')}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white"
                  style={{ backgroundColor: 'var(--sb-success)' }}
                >
                  View Mastery
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Step 4: Mastered */}
      {step === 'mastered' && (
        <div className="sb-card p-8 flex flex-col items-center text-center gap-4">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center"
            style={{
              backgroundColor: isMastered ? 'var(--sb-success-soft)' : 'var(--sb-primary-soft)',
              color: isMastered ? 'var(--sb-success)' : 'var(--sb-primary)',
            }}
          >
            {isMastered ? <CheckCircle2 size={36} /> : <Sparkles size={32} />}
          </div>
          <h2 className="text-2xl font-bold">
            {isMastered ? `“${sign.label}” Mastered!` : `Keep Going on “${sign.label}”`}
          </h2>
          <p className="text-sm max-w-md" style={{ color: 'var(--sb-muted)' }}>
            {isMastered
              ? 'You completed 3 passed practice attempts and 1 passed quiz. This sign now has a Learned badge.'
              : `Complete ${Math.max(0, 3 - practicePasses)} more practice pass(es) and ${Math.max(0, 1 - quizPasses)} quiz pass(es) to earn the Learned badge.`}
          </p>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white"
            style={{ backgroundColor: 'var(--sb-primary)' }}
          >
            Back to All 25 Signs
          </button>
        </div>
      )}
    </div>
  );
};
