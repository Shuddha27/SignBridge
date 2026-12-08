import React from 'react';
import { Link } from 'react-router-dom';
import { Award, MessageSquare, Activity, Settings, Camera, BookOpen } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { VOCABULARY } from '../data/vocabulary';

export const DashboardPage: React.FC = () => {
  const { progress, sentenceHistory, messages, feedbackLog, backend } = useApp();

  const practisedCount = Object.values(progress).filter((p) => p.attempts > 0).length;
  const totalSuccesses = Object.values(progress).reduce((acc, p) => acc + p.successes, 0);

  return (
    <div className="stack-md">
      <div className="flex-between">
        <div>
          <h1 style={{ margin: 0, fontSize: '1.45rem' }}>Profile Dashboard</h1>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            Your local activity, learning progress, and quick controls
          </p>
        </div>
        <Link to="/settings" className="btn btn-sm">
          <Settings size={15} aria-hidden="true" />
          <span>Open Settings</span>
        </Link>
      </div>

      {/* Stats Grid */}
      <div className="grid-cards">
        <div className="glass-card stack-sm" style={{ padding: '0.95rem' }}>
          <div className="flex-row" style={{ color: 'var(--accent-primary)' }}>
            <Award size={18} aria-hidden="true" />
            <strong>Signs Practised</strong>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800 }}>
            {practisedCount} / {VOCABULARY.length}
          </div>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {totalSuccesses} total successful practice checks
          </span>
        </div>

        <div className="glass-card stack-sm" style={{ padding: '0.95rem' }}>
          <div className="flex-row" style={{ color: 'var(--teal-text)' }}>
            <MessageSquare size={18} aria-hidden="true" />
            <strong>Sentences Spoken</strong>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800 }}>{sentenceHistory.length}</div>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {messages.length} conversation log entries
          </span>
        </div>

        <div className="glass-card stack-sm" style={{ padding: '0.95rem' }}>
          <div className="flex-row" style={{ color: 'var(--accent-primary)' }}>
            <Activity size={18} aria-hidden="true" />
            <strong>Local ML Engine</strong>
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>
            {backend.modelLoaded ? `Active (${backend.modelVersion})` : 'Standalone UI Mode'}
          </div>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {feedbackLog.length} correction logs saved locally
          </span>
        </div>
      </div>

      {/* Recent Sentences */}
      <section className="glass-card stack-sm" style={{ padding: '1rem' }}>
        <div className="flex-between">
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Recent Sentences</h2>
          <div className="flex-row">
            <Link to="/translate" className="btn btn-sm btn-primary">
              <Camera size={14} aria-hidden="true" />
              <span>Translate</span>
            </Link>
            <Link to="/learn" className="btn btn-sm">
              <BookOpen size={14} aria-hidden="true" />
              <span>Learn Signs</span>
            </Link>
          </div>
        </div>

        {sentenceHistory.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            No sentences spoken yet. Go to Translate to build and speak your first sentence.
          </p>
        ) : (
          <div className="stack-sm">
            {sentenceHistory.slice(0, 6).map((s) => (
              <div
                key={s.id}
                className="flex-between"
                style={{
                  padding: '0.5rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-subtle)',
                }}
              >
                <strong>{s.displayText}</strong>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {new Date(s.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
