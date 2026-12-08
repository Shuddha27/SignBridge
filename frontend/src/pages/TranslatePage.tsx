import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Video,
  VideoOff,
  Pause,
  Play,
  Square,
  Check,
  X,
  Volume2,
  VolumeX,
  Undo2,
  Delete,
  Trash2,
  AlertCircle,
  Sparkles,
  Hand,
  Grid,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QUICK_PHRASES, VOCABULARY } from '../data/vocabulary';
import type { PredictionResult } from '../types';

type CameraState = 'off' | 'starting' | 'active' | 'paused' | 'error';

export const TranslatePage: React.FC = () => {
  const {
    consentAccepted,
    settings,
    updateSettings,
    backend,
    speakText,
    stopSpeaking,
    speakingText,
    ttsNotice,
    addSentenceToHistory,
    addMessage,
    addFeedback,
  } = useApp();

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraState, setCameraState] = useState<CameraState>('off');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [fps, setFps] = useState<number>(0);

  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [pendingWord, setPendingWord] = useState<string | null>(null);
  const [sentence, setSentence] = useState<string[]>([]);
  const [undoStack, setUndoStack] = useState<string[][]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const [wrongModalOpen, setWrongModalOpen] = useState(false);
  const [lengthWarning, setLengthWarning] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraState('off');
    setFps(0);
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      setDevices(all.filter((d) => d.kind === 'videoinput'));
    } catch {
      // ignore
    }
  }, []);

  const startCamera = useCallback(async () => {
    if (!consentAccepted) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setCameraError(
        'Camera API is unavailable in this browser. Please use Chrome or Edge on http://localhost:5174.'
      );
      return;
    }

    setCameraState('starting');
    setCameraError(null);

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      const constraints: MediaStreamConstraints = {
        video: settings.selectedCameraId
          ? { deviceId: { exact: settings.selectedCameraId }, width: { ideal: 640 }, height: { ideal: 480 } }
          : { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraState('active');
      refreshDevices();

      // Handle unexpected camera disconnect (FR-CAM-08)
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          setCameraState('error');
          setCameraError('Camera stream interrupted. Reconnect your webcam and click Start Camera.');
        };
      }
    } catch (err) {
      setCameraState('error');
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraError(
          'Camera permission denied. Click the camera icon in your browser address bar to allow access, then retry.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraError(
          'No webcam detected. Connect a USB or built-in camera, or use the Quick Phrases / Manual Picker below.'
        );
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setCameraError(
          'Camera is busy in another application (Zoom, Meet, Teams). Close the other app and click Start Camera.'
        );
      } else {
        setCameraError('Could not start camera. Check device connection and permissions.');
      }
    }
  }, [consentAccepted, settings.selectedCameraId, refreshDevices]);

  // Clean up camera on unmount (FR-CAM-05)
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Frame loop: sends frames to local Python Flask API if connected; tracks live FPS
  useEffect(() => {
    if (cameraState !== 'active') return;
    let cancelled = false;
    let frameCount = 0;
    let lastFpsTick = performance.now();

    const loop = async () => {
      if (cancelled) return;
      frameCount++;
      const now = performance.now();
      if (now - lastFpsTick >= 1000) {
        setFps(frameCount);
        frameCount = 0;
        lastFpsTick = now;
      }

      if (backend.connected && backend.modelLoaded && videoRef.current && canvasRef.current) {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video.readyState >= 2) {
          canvas.width = 320;
          canvas.height = 240;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const frameData = canvas.toDataURL('image/jpeg', 0.65);
            try {
              const res = await fetch('http://127.0.0.1:5000/api/frame', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ frame: frameData, mirrored: settings.mirroredPreview }),
              });
              if (res.ok) {
                const data = await res.json();
                const isUncertain =
                  !data.idle && (data.confidence ?? 0) < settings.confidenceThreshold;
                setPrediction({
                  label: isUncertain ? 'Not sure' : data.label,
                  confidence: data.confidence ?? 0,
                  alternatives: data.top3 ?? [],
                  isIdle: Boolean(data.idle),
                  isUncertain,
                  timestamp: Date.now(),
                });
                if (data.accepted && !isUncertain && !data.idle) {
                  if (settings.confirmMode) {
                    setPendingWord(data.label);
                  } else {
                    appendWord(data.label);
                  }
                }
              }
            } catch {
              // ignore transient frame errors
            }
          }
        }
      }

      if (!cancelled) {
        setTimeout(() => requestAnimationFrame(loop), backend.connected ? 65 : 200);
      }
    };

    const raf = requestAnimationFrame(loop);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [cameraState, backend.connected, backend.modelLoaded, settings.confidenceThreshold, settings.confirmMode, settings.mirroredPreview]);

  const appendWord = useCallback((word: string) => {
    setSentence((prev) => {
      if (prev.length >= 30) {
        setLengthWarning(true);
        return prev;
      }
      setLengthWarning(false);
      setUndoStack((u) => [...u.slice(-19), prev]);
      return [...prev, word];
    });
  }, []);

  const confirmPending = useCallback(() => {
    if (!pendingWord) return;
    appendWord(pendingWord);
    setPendingWord(null);
  }, [pendingWord, appendWord]);

  const rejectPending = useCallback(() => {
    setPendingWord(null);
  }, []);

  const deleteLast = useCallback(() => {
    setSentence((prev) => {
      if (prev.length === 0) return prev;
      setUndoStack((u) => [...u.slice(-19), prev]);
      return prev.slice(0, -1);
    });
    setLengthWarning(false);
  }, []);

  const clearSentence = useCallback(() => {
    setSentence((prev) => {
      if (prev.length > 0) {
        setUndoStack((u) => [...u.slice(-19), prev]);
      }
      return [];
    });
    setLengthWarning(false);
  }, []);

  const undoSentence = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const last = u[u.length - 1];
      setSentence(last);
      return u.slice(0, -1);
    });
  }, []);

  const handleSpeak = useCallback(() => {
    // FR-TTS-09: Never speak unconfirmed/pending words in Confirm mode
    if (sentence.length === 0) return;
    const text = sentence.join(' ');
    speakText(text);
    addSentenceToHistory(sentence, true);
    addMessage('signer', text);
  }, [sentence, speakText, addSentenceToHistory, addMessage]);

  // Keyboard shortcuts (UI-04, ACC-02)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Enter' && pendingWord) {
        e.preventDefault();
        confirmPending();
      } else if (e.key.toLowerCase() === 's' && sentence.length > 0) {
        e.preventDefault();
        handleSpeak();
      } else if (e.key === 'Backspace' && sentence.length > 0) {
        e.preventDefault();
        deleteLast();
      } else if (e.key === 'Escape') {
        stopSpeaking();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingWord, sentence.length, confirmPending, handleSpeak, deleteLast, stopSpeaking]);

  const handleCorrectWord = (correctLabel: string) => {
    if (replaceIndex !== null) {
      const old = sentence[replaceIndex];
      setUndoStack((u) => [...u.slice(-19), sentence]);
      setSentence((prev) => prev.map((w, i) => (i === replaceIndex ? correctLabel : w)));
      addFeedback({
        predictedLabel: old,
        correctedLabel: correctLabel,
        confidence: prediction?.confidence ?? 0,
        modelVersion: backend.modelVersion,
      });
      setReplaceIndex(null);
      setWrongModalOpen(false);
      return;
    }

    if (pendingWord) {
      addFeedback({
        predictedLabel: pendingWord,
        correctedLabel: correctLabel,
        confidence: prediction?.confidence ?? 0,
        modelVersion: backend.modelVersion,
      });
      setPendingWord(null);
      appendWord(correctLabel);
      setWrongModalOpen(false);
    }
  };

  // Demo sign trigger when no ML model is connected yet
  const triggerDemoSign = (word: string) => {
    const conf = 0.91;
    setPrediction({
      label: word,
      confidence: conf,
      alternatives: [
        { label: word, confidence: conf },
        { label: 'Help', confidence: 0.05 },
        { label: 'Need', confidence: 0.03 },
      ],
      isIdle: false,
      isUncertain: false,
      timestamp: Date.now(),
    });
    if (settings.confirmMode) {
      setPendingWord(word);
    } else {
      appendWord(word);
    }
  };

  return (
    <div className="stack-md">
      {/* Visual Speaking Indicator (FR-TTS-06) */}
      {speakingText && (
        <div className="glass-card chip-success flex-between" style={{ padding: '0.75rem 1.1rem' }} role="status" aria-live="polite">
          <div className="flex-row">
            <Volume2 size={20} aria-hidden="true" />
            <span>
              <strong>Speaking aloud:</strong> “{speakingText}”
            </span>
          </div>
          <button type="button" className="btn btn-sm btn-danger" onClick={stopSpeaking}>
            <VolumeX size={15} aria-hidden="true" /> Stop
          </button>
        </div>
      )}

      {ttsNotice && (
        <div className="chip chip-warning" role="status" style={{ padding: '0.6rem 1rem', borderRadius: 'var(--radius-md)' }}>
          <AlertCircle size={17} aria-hidden="true" />
          <span>{ttsNotice}</span>
        </div>
      )}

      {/* Main 2-column layout designed to fit 1280x720 without scrolling */}
      <div className="translate-grid">
        {/* Left: Webcam & Controls */}
        <section className="glass-card stack-sm" style={{ padding: '0.85rem' }} aria-label="Camera preview and controls">
          <div className="flex-between">
            <div className="flex-row">
              <span className={`chip ${cameraState === 'active' ? 'chip-success' : cameraState === 'error' ? 'chip-danger' : ''}`}>
                {cameraState === 'active' ? <Video size={14} aria-hidden="true" /> : <VideoOff size={14} aria-hidden="true" />}
                <span>
                  {cameraState === 'active'
                    ? `Camera Active • ${fps} FPS`
                    : cameraState === 'paused'
                    ? 'Camera Paused'
                    : cameraState === 'error'
                    ? 'Camera Unavailable'
                    : 'Camera Off'}
                </span>
              </span>
              {!backend.modelLoaded && (
                <span className="chip chip-info">
                  <Sparkles size={14} aria-hidden="true" />
                  <span>No ML Model — Demo / Manual Mode</span>
                </span>
              )}
            </div>

            {devices.length > 1 && (
              <select
                className="select"
                style={{ width: 'auto', padding: '0.35rem 0.65rem', fontSize: '0.85rem' }}
                aria-label="Select camera"
                value={settings.selectedCameraId}
                onChange={(e) => updateSettings({ selectedCameraId: e.target.value })}
              >
                <option value="">Default Camera</option>
                {devices.map((d, idx) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="camera-stage">
            <video
              ref={videoRef}
              muted
              playsInline
              className={`camera-video ${settings.mirroredPreview ? 'mirrored' : ''}`}
              style={{ display: cameraState === 'active' || cameraState === 'paused' ? 'block' : 'none' }}
            />
            <canvas ref={canvasRef} style={{ display: 'none' }} />

            {cameraState === 'off' && (
              <div className="stack-sm" style={{ textAlign: 'center', color: '#E2ECE6', padding: '1.5rem' }}>
                <Hand size={42} style={{ margin: '0 auto', opacity: 0.85 }} aria-hidden="true" />
                <p style={{ margin: 0, fontWeight: 600 }}>Webcam is off</p>
                <p style={{ margin: 0, fontSize: '0.88rem', opacity: 0.8 }}>
                  Click Start Camera to preview &amp; sign, or use Quick Phrases / Manual Picker.
                </p>
              </div>
            )}

            {cameraState === 'error' && cameraError && (
              <div className="stack-sm" style={{ textAlign: 'center', color: '#FECACA', padding: '1.5rem', maxWidth: '420px' }}>
                <AlertCircle size={38} style={{ margin: '0 auto' }} aria-hidden="true" />
                <p style={{ margin: 0, fontWeight: 700 }}>Camera Error</p>
                <p style={{ margin: 0, fontSize: '0.88rem' }}>{cameraError}</p>
              </div>
            )}

            {cameraState === 'active' && (
              <div className="camera-overlay-bottom">
                <span className="chip" style={{ background: 'rgba(12, 20, 16, 0.72)', color: '#F0F7F2', borderColor: 'rgba(255,255,255,0.2)' }}>
                  Keep both hands &amp; upper body framed in good light
                </span>
              </div>
            )}
          </div>

          <div className="flex-between">
            <div className="flex-row">
              {cameraState !== 'active' ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={startCamera}
                  disabled={!consentAccepted || cameraState === 'starting'}
                >
                  <Play size={16} aria-hidden="true" />
                  <span>{cameraState === 'paused' ? 'Resume Camera' : 'Start Camera'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    videoRef.current?.pause();
                    setCameraState('paused');
                  }}
                >
                  <Pause size={16} aria-hidden="true" />
                  <span>Pause</span>
                </button>
              )}

              {(cameraState === 'active' || cameraState === 'paused') && (
                <button type="button" className="btn btn-danger" onClick={stopCamera}>
                  <Square size={16} aria-hidden="true" />
                  <span>Stop</span>
                </button>
              )}
            </div>

            <div className="flex-row">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => updateSettings({ mirroredPreview: !settings.mirroredPreview })}
              >
                Mirror: {settings.mirroredPreview ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => updateSettings({ confirmMode: !settings.confirmMode })}
              >
                Mode: {settings.confirmMode ? 'Confirm' : 'Auto'}
              </button>
            </div>
          </div>
        </section>

        {/* Right: Prediction, Pending Word & Sentence Builder */}
        <section className="glass-card stack-md" style={{ padding: '0.85rem', justifyContent: 'space-between' }} aria-label="Recognition and sentence builder">
          {/* Live Prediction Card */}
          <div className="stack-sm">
            <div className="flex-between">
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Live Recognition
              </span>
              <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                {prediction ? `${Math.round(prediction.confidence * 100)}%` : '—'}
              </span>
            </div>

            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: prediction?.isUncertain ? 'var(--warning-text)' : 'var(--text-primary)' }}>
              {prediction ? prediction.label : 'Waiting for sign…'}
            </div>

            <div className="confidence-track" aria-hidden="true">
              <div
                className="confidence-fill"
                style={{ width: `${Math.round((prediction?.confidence ?? 0) * 100)}%` }}
              />
            </div>

            {prediction && prediction.alternatives.length > 0 && (
              <div className="flex-row" style={{ marginTop: '0.2rem' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Top alternatives:</span>
                {prediction.alternatives.map((alt) => (
                  <button
                    key={alt.label}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => appendWord(alt.label)}
                  >
                    {alt.label} ({Math.round(alt.confidence * 100)}%)
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Pending Word Confirmation Bar (SAF-02) */}
          {pendingWord && (
            <div
              className="glass-card-strong flex-between"
              style={{ padding: '0.75rem 1rem', borderColor: 'var(--accent-primary)' }}
              role="region"
              aria-label="Pending word confirmation"
            >
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  Pending Word (Confirm before speaking)
                </div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{pendingWord}</div>
              </div>
              <div className="flex-row">
                <button type="button" className="btn btn-primary btn-sm" onClick={confirmPending}>
                  <Check size={16} aria-hidden="true" />
                  <span>Confirm</span>
                  <span className="kbd-hint">Enter</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setWrongModalOpen(true)}
                >
                  Wrong
                </button>
                <button type="button" className="btn btn-sm btn-danger" onClick={rejectPending} aria-label="Dismiss pending word">
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Sentence Bar */}
          <div className="stack-sm">
            <div className="flex-between">
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Sentence ({sentence.length}/30)
              </span>
              {lengthWarning && (
                <span className="chip chip-warning">Max 30 words reached</span>
              )}
            </div>

            <div className="sentence-bar" aria-live="polite">
              {sentence.length === 0 ? (
                <span style={{ color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                  Confirmed words appear here. Use Quick Phrases or Manual Picker below to test anytime.
                </span>
              ) : (
                sentence.map((word, idx) => (
                  <button
                    key={`${word}-${idx}`}
                    type="button"
                    className="word-chip"
                    title="Click to replace or remove this word"
                    onClick={() => {
                      setReplaceIndex(idx);
                      setWrongModalOpen(true);
                    }}
                  >
                    <span>{word}</span>
                    <X size={14} aria-hidden="true" />
                  </button>
                ))
              )}
            </div>

            {/* Primary Action Buttons (UI-04) */}
            <div className="flex-row">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={sentence.length === 0}
                onClick={handleSpeak}
              >
                <Volume2 size={18} aria-hidden="true" />
                <span>Speak</span>
                <span className="kbd-hint">S</span>
              </button>
              <button
                type="button"
                className="btn"
                disabled={sentence.length === 0}
                onClick={deleteLast}
              >
                <Delete size={17} aria-hidden="true" />
                <span>Delete</span>
              </button>
              <button
                type="button"
                className="btn"
                disabled={undoStack.length === 0}
                onClick={undoSentence}
              >
                <Undo2 size={17} aria-hidden="true" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={sentence.length === 0}
                onClick={clearSentence}
              >
                <Trash2 size={17} aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Quick Phrases & Manual 25-Sign Picker (FR-SEN-05, FR-SEN-08) */}
      <section className="glass-card stack-sm" style={{ padding: '0.75rem 0.9rem' }}>
        <div className="flex-between">
          <div className="flex-row">
            <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>Quick Phrases:</span>
            {QUICK_PHRASES.map((qp) => (
              <button
                key={qp.label}
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setUndoStack((u) => [...u.slice(-19), sentence]);
                  setSentence(qp.words);
                }}
              >
                {qp.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => setShowPicker((v) => !v)}
          >
            <Grid size={15} aria-hidden="true" />
            <span>{showPicker ? 'Hide 25-Sign Picker' : '25-Sign Manual / Demo Picker'}</span>
          </button>
        </div>

        {showPicker && (
          <div className="flex-row" style={{ paddingTop: '0.5rem', borderTop: '1px solid var(--glass-border)' }}>
            {VOCABULARY.map((sign) => (
              <button
                key={sign.id}
                type="button"
                className="btn btn-sm"
                onClick={() => triggerDemoSign(sign.label)}
                title={`${sign.label} (${sign.hindi}) — ${sign.category}`}
              >
                {sign.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Replace / Flag Wrong Word Modal */}
      {wrongModalOpen && (
        <dialog open className="glass-dialog" aria-labelledby="replace-title">
          <div className="stack-md">
            <div className="flex-between">
              <h3 id="replace-title" style={{ margin: 0 }}>
                {replaceIndex !== null
                  ? `Replace or Remove “${sentence[replaceIndex]}”`
                  : `Correct Prediction “${pendingWord}”`}
              </h3>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setWrongModalOpen(false);
                  setReplaceIndex(null);
                }}
              >
                Close
              </button>
            </div>

            {replaceIndex !== null && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setUndoStack((u) => [...u.slice(-19), sentence]);
                  setSentence((prev) => prev.filter((_, i) => i !== replaceIndex));
                  setReplaceIndex(null);
                  setWrongModalOpen(false);
                }}
              >
                <Trash2 size={16} aria-hidden="true" />
                Remove this word from sentence
              </button>
            )}

            <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Choose the intended ISL sign (logged locally for accuracy feedback):
            </div>

            <div className="flex-row" style={{ maxHeight: '240px', overflowY: 'auto' }}>
              {VOCABULARY.map((sign) => (
                <button
                  key={sign.id}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => handleCorrectWord(sign.label)}
                >
                  {sign.label}
                </button>
              ))}
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
};
