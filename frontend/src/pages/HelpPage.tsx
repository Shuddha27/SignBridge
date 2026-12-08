import React from 'react';
import { Camera, SunMedium, Hand, AlertTriangle, Cpu, BookCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { VOCABULARY } from '../data/vocabulary';

export const HelpPage: React.FC = () => {
  const { backend } = useApp();

  return (
    <div className="stack-md">
      <h1 style={{ margin: 0, fontSize: '1.5rem' }}>How to Use &amp; About SignBridge</h1>

      {/* How to use tutorial (FR-SET-03) */}
      <section className="glass-card stack-md" style={{ padding: '0.95rem 1.05rem' }}>
        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Quick-Start Guide</h2>
        <div className="grid-cards">
          <div style={{ padding: '0.9rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)' }}>
            <div className="flex-row" style={{ marginBottom: '0.4rem' }}>
              <Camera size={18} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
              <strong>1. Camera Framing</strong>
            </div>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Sit 0.5–1.0 m from the webcam so both hands and your upper torso/shoulders stay clearly inside the frame.
            </p>
          </div>

          <div style={{ padding: '0.9rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)' }}>
            <div className="flex-row" style={{ marginBottom: '0.4rem' }}>
              <SunMedium size={18} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
              <strong>2. Lighting &amp; Background</strong>
            </div>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Face a light source (avoid bright windows behind you) and use a plain background when possible.
            </p>
          </div>

          <div style={{ padding: '0.9rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)' }}>
            <div className="flex-row" style={{ marginBottom: '0.4rem' }}>
              <Hand size={18} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
              <strong>3. Confirm Before Speaking</strong>
            </div>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              In Confirm mode, press <strong>Confirm (Enter)</strong> to add a word, then press <strong>Speak (S)</strong>. Unconfirmed words are never spoken.
            </p>
          </div>
        </div>
      </section>

      {/* Model & System Status (FR-SET-04) */}
      <section className="glass-card stack-sm" style={{ padding: '0.95rem 1.05rem' }}>
        <div className="flex-row">
          <Cpu size={18} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>System &amp; Model Information</h2>
        </div>
        <ul style={{ margin: 0, paddingLeft: '1.25rem', color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
          <li><strong>Application Version:</strong> v0.1.0 (Local Web App on port 5174)</li>
          <li><strong>ML Backend Status:</strong> {backend.connected ? `Connected (${backend.modelVersion})` : 'Standalone UI (Python ML backend not started)'}</li>
          <li><strong>Supported Vocabulary:</strong> {VOCABULARY.length} ISL signs (12 Phase 1 core signs)</li>
          <li><strong>Privacy Guarantee:</strong> 100% local processing; raw video never leaves your device or touches disk.</li>
        </ul>
      </section>

      {/* Acknowledgements & Limitations */}
      <section className="glass-card stack-sm" style={{ padding: '0.95rem 1.05rem' }}>
        <div className="flex-row">
          <BookCheck size={18} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Known Limitations &amp; Acknowledgements</h2>
        </div>
        <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          SignBridge Release 1.0 recognises isolated signs from a fixed 25-word vocabulary. It does not perform continuous ISL grammar translation or facial non-manual marker recognition.
        </p>
        <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          <strong>ISLRTC Acknowledgement:</strong> Indian Sign Language vocabulary references the Indian Sign Language Research and Training Centre (ISLRTC), Department of Empowerment of Persons with Disabilities, Ministry of Social Justice &amp; Empowerment, Government of India.
        </p>

        <div className="chip chip-warning" style={{ borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem', marginTop: '0.4rem' }}>
          <AlertTriangle size={18} aria-hidden="true" />
          <span>
            SignBridge is an assistive aid and not a replacement for qualified human ISL interpreters. Do not rely on it as the sole means of communication in medical, legal, or emergency situations.
          </span>
        </div>
      </section>
    </div>
  );
};
