import React, { useState } from 'react';
import { Send, Maximize2, Trash2, Bell, Minimize2, MessageSquareText } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ConversationPage: React.FC = () => {
  const { messages, addMessage, clearMessages, quickReplies, settings } = useApp();
  const [inputText, setInputText] = useState('');
  const [fullscreenMsg, setFullscreenMsg] = useState<string | null>(null);
  const [newAlert, setNewAlert] = useState(false);

  const latestPartnerMsg = [...messages].reverse().find((m) => m.sender === 'partner');

  const handleSend = (textToSend?: string) => {
    const value = (textToSend ?? inputText).trim();
    if (!value) return;
    addMessage('partner', value);
    if (!textToSend) setInputText('');
    setNewAlert(true);
    setTimeout(() => setNewAlert(false), 2800);
  };

  return (
    <div className="stack-md">
      {/* Visual New-Message Alert (FR-REV-06 — no audio required) */}
      {newAlert && (
        <div className="glass-card chip-success flex-row" style={{ padding: '0.75rem 1rem' }} role="status" aria-live="assertive">
          <Bell size={18} aria-hidden="true" />
          <strong>New message displayed for the signer</strong>
        </div>
      )}

      {/* Large High-Contrast Partner Reply Display (FR-REV-02) */}
      <section className="glass-card stack-sm" style={{ padding: '0.9rem 1rem' }} aria-label="Large reply display">
        <div className="flex-between">
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
            Latest Partner Message (Readable at 1 Metre)
          </span>
          {latestPartnerMsg && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setFullscreenMsg(latestPartnerMsg.text)}
            >
              <Maximize2 size={15} aria-hidden="true" />
              <span>Full-Screen Show Message</span>
            </button>
          )}
        </div>

        <div
          style={{
            minHeight: '96px',
            padding: '1.1rem',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-subtle)',
            border: '2px solid var(--accent-primary)',
            fontSize: `${settings.partnerFontSizePx}px`,
            fontWeight: 700,
            lineHeight: 1.3,
            wordBreak: 'break-word',
          }}
          aria-live="polite"
        >
          {latestPartnerMsg ? (
            latestPartnerMsg.text
          ) : (
            <span style={{ color: 'var(--text-muted)', fontSize: '1.1rem', fontWeight: 500 }}>
              Hearing partner’s typed reply (English or हिन्दी) will appear here in large text.
            </span>
          )}
        </div>
      </section>

      {/* Partner Input Box + Quick Replies (FR-REV-01, FR-REV-05, FR-REV-08) */}
      <section className="glass-card stack-md" style={{ padding: '0.9rem 1rem' }} aria-label="Hearing partner reply input">
        <form
          className="flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <input
            type="text"
            className="input"
            style={{ flex: 1, minWidth: '240px', fontSize: '1.05rem' }}
            placeholder="Type reply in English or हिन्दी (Devanagari)…"
            aria-label="Partner reply text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            maxLength={300}
          />
          <button type="submit" className="btn btn-primary btn-lg" disabled={!inputText.trim()}>
            <Send size={18} aria-hidden="true" />
            <span>Show Reply</span>
          </button>
        </form>

        <div className="flex-row">
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Quick Replies:</span>
          {quickReplies.map((qr) => (
            <button key={qr} type="button" className="btn btn-sm" onClick={() => handleSend(qr)}>
              {qr}
            </button>
          ))}
        </div>
      </section>

      {/* Two-Sided Conversation Log (FR-REV-04, FR-REV-07) */}
      <section className="glass-card stack-sm" style={{ padding: '0.9rem 1rem' }} aria-label="Conversation history">
        <div className="flex-between">
          <div className="flex-row">
            <MessageSquareText size={18} aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Two-Sided Conversation Log</h2>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            disabled={messages.length === 0}
            onClick={clearMessages}
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>Clear History</span>
          </button>
        </div>

        {messages.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: '0.5rem 0' }}>
            No messages yet. Spoken sentences from Translate and partner replies appear here.
          </p>
        ) : (
          <div className="stack-sm" style={{ maxHeight: '300px', overflowY: 'auto' }}>
            {messages.map((m) => (
              <div
                key={m.id}
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  background: m.sender === 'signer' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  border: '1px solid var(--glass-border)',
                  alignSelf: m.sender === 'signer' ? 'flex-start' : 'flex-end',
                  maxWidth: '85%',
                }}
              >
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  {m.sender === 'signer' ? 'Signer (ISL)' : 'Hearing Partner'} •{' '}
                  {new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
                <div style={{ fontSize: '1.05rem', fontWeight: 600 }}>{m.text}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Full-Screen Show Message Overlay (FR-REV-03) */}
      {fullscreenMsg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full screen message"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: 'var(--bg-page)',
            color: 'var(--text-primary)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            padding: '2rem',
            textAlign: 'center',
          }}
        >
          <p style={{ fontSize: 'clamp(2rem, 6vw, 4.5rem)', fontWeight: 800, maxWidth: '1000px', lineHeight: 1.25 }}>
            {fullscreenMsg}
          </p>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={() => setFullscreenMsg(null)}
          >
            <Minimize2 size={18} aria-hidden="true" />
            <span>Exit Full Screen</span>
          </button>
        </div>
      )}
    </div>
  );
};
