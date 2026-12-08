import React, { useEffect, useRef, useState } from 'react';
import { CameraOff, Video } from 'lucide-react';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

interface CameraProps {
  active: boolean;
  cameraId?: string;
  mirrored?: boolean;
  showLandmarks?: boolean;
  landmarks?: number[][][];
  statusPill?: { text: string; tone: 'live' | 'ok' | 'warn' | 'muted' };
  onFrame?: (base64Jpeg: string) => void;
  fps?: number;
  className?: string;
}

export const Camera: React.FC<CameraProps> = ({
  active,
  cameraId,
  mirrored = true,
  showLandmarks = true,
  landmarks = [],
  statusPill,
  onFrame,
  fps = 15,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const captureRef = useRef<HTMLCanvasElement | null>(null);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  const [camError, setCamError] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let stream: MediaStream | null = null;

    async function start() {
      try {
        setCamError(null);
        const videoConstraint: MediaTrackConstraints = cameraId
          ? { deviceId: { exact: cameraId }, width: { ideal: 640 }, height: { ideal: 480 } }
          : { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' };
        stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraint, audio: false });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        setCamError(err instanceof Error ? err.message : 'Camera unavailable');
      }
    }
    start();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [active, cameraId]);

  useEffect(() => {
    if (!active || !onFrameRef.current) return;
    const intervalMs = Math.max(50, Math.round(1000 / fps));
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !onFrameRef.current) return;
      if (!captureRef.current) {
        captureRef.current = document.createElement('canvas');
      }
      const canvas = captureRef.current;
      canvas.width = 480;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      onFrameRef.current(dataUrl);
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [active, fps]);

  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!showLandmarks || !landmarks.length) return;

    ctx.lineWidth = 2;
    ctx.strokeStyle = '#818CF8';
    ctx.fillStyle = '#F59E0B';

    for (const hand of landmarks) {
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = hand[a];
        const pb = hand[b];
        if (!pa || !pb) continue;
        const ax = (mirrored ? 1 - pa[0] : pa[0]) * canvas.width;
        const ay = pa[1] * canvas.height;
        const bx = (mirrored ? 1 - pb[0] : pb[0]) * canvas.width;
        const by = pb[1] * canvas.height;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
      for (const pt of hand) {
        const px = (mirrored ? 1 - pt[0] : pt[0]) * canvas.width;
        const py = pt[1] * canvas.height;
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [landmarks, showLandmarks, mirrored]);

  const pillStyles: Record<'live' | 'ok' | 'warn' | 'muted', { bg: string; color: string }> = {
    live: { bg: 'var(--sb-accent-soft)', color: 'var(--sb-accent)' },
    ok: { bg: 'var(--sb-success-soft)', color: 'var(--sb-success)' },
    warn: { bg: 'var(--sb-danger-soft)', color: 'var(--sb-danger)' },
    muted: { bg: 'rgba(17,24,39,0.65)', color: '#F3F4F6' },
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border aspect-[4/3] w-full flex items-center justify-center bg-[#0F1222] ${className}`}
      style={{ borderColor: 'var(--sb-border)' }}
    >
      {camError ? (
        <div className="flex flex-col items-center gap-2 p-6 text-center text-gray-200">
          <CameraOff size={32} />
          <p className="font-semibold">Camera unavailable</p>
          <p className="text-sm text-gray-400">{camError}</p>
        </div>
      ) : !active ? (
        <div className="flex flex-col items-center gap-2 p-6 text-center text-gray-300">
          <Video size={32} />
          <p className="text-sm">Camera paused</p>
        </div>
      ) : (
        <>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
            style={{ transform: mirrored ? 'scaleX(-1)' : 'none' }}
          />
          <canvas
            ref={overlayRef}
            width={640}
            height={480}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />
        </>
      )}

      {statusPill && (
        <div
          className="absolute top-3 left-3 px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 backdrop-blur-sm"
          style={pillStyles[statusPill.tone]}
        >
          {statusPill.tone === 'live' && (
            <span className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: 'var(--sb-accent)' }} />
          )}
          <span>{statusPill.text}</span>
        </div>
      )}
    </div>
  );
};
