import React, { useEffect, useRef } from 'react';
import { ShieldCheck, Video, Lock, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ConsentModal: React.FC = () => {
  const { consentAccepted, acceptConsent } = useApp();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!consentAccepted && !dialog.open) {
      dialog.showModal();
    } else if (consentAccepted && dialog.open) {
      dialog.close();
    }
  }, [consentAccepted]);

  if (consentAccepted) return null;

  return (
    <dialog
      ref={dialogRef}
      className="glass-dialog"
      aria-labelledby="consent-title"
      onCancel={(e) => e.preventDefault()}
    >
      <div className="stack-md">
        <div className="flex-row">
          <img
            src="/logo.jpg"
            alt="SignBridge logo"
            className="brand-logo"
            width={44}
            height={44}
            style={{ width: '44px', height: '44px', maxWidth: '44px', maxHeight: '44px', flexShrink: 0 }}
          />
          <div>
            <h2 id="consent-title" style={{ margin: 0, fontSize: '1.35rem' }}>
              Welcome to SignBridge
            </h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Indian Sign Language (ISL) Assistive Translator
            </p>
          </div>
        </div>

        <div className="stack-sm" style={{ background: 'var(--bg-subtle)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
          <div className="flex-row">
            <Video size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} aria-hidden="true" />
            <span>
              <strong>Camera stays off until you accept:</strong> Webcam frames are processed locally in memory only.
            </span>
          </div>
          <div className="flex-row">
            <Lock size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} aria-hidden="true" />
            <span>
              <strong>100% Private &amp; Offline:</strong> No raw video or images are ever saved to disk or sent to any cloud server.
            </span>
          </div>
          <div className="flex-row">
            <ShieldCheck size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} aria-hidden="true" />
            <span>
              <strong>Confirm-Before-Speak Safety:</strong> Recognised words appear as pending for your confirmation before speaking.
            </span>
          </div>
        </div>

        <div className="chip chip-warning" style={{ borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem' }}>
          <AlertTriangle size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span style={{ fontWeight: 500 }}>
            <strong>Scope notice:</strong> SignBridge supports a 25-word ISL vocabulary. It is an assistive aid and not a replacement for qualified human ISL interpreters or emergency services.
          </span>
        </div>

        <div className="flex-between" style={{ marginTop: '0.4rem' }}>
          <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            You can export or delete all local data anytime in Settings.
          </span>
          <button type="button" className="btn btn-primary btn-lg" onClick={acceptConsent}>
            Accept &amp; Continue
          </button>
        </div>
      </div>
    </dialog>
  );
};
