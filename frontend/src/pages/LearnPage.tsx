import React, { useState } from 'react';
import { Search, Award, RotateCcw, BookOpen, CheckCircle2, Info } from 'lucide-react';
import { VOCABULARY } from '../data/vocabulary';
import { useApp } from '../context/AppContext';
import type { SignCategory, SignEntry } from '../types';

const JPG_SIGNS = new Set([
  'hello', 'goodbye', 'thank_you', 'please', 'sorry',
  'yes', 'no', 'help', 'emergency', 'you', 'need', 'where', 'what',
]);

function getSignImageSrc(id: string): string {
  return JPG_SIGNS.has(id) ? `/signs/${id}.jpg` : `/signs/${id}.svg`;
}

const CATEGORIES: ('All' | SignCategory)[] = [
  'All',
  'Greetings & Courtesy',
  'Responses & Urgency',
  'Pronouns, Verbs & Questions',
  'Everyday Needs',
  'Health & Places',
  'People',
];

export const LearnPage: React.FC = () => {
  const { progress, recordPractice, resetProgress } = useApp();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | SignCategory>('All');
  const [phase1Only, setPhase1Only] = useState(false);
  const [selectedSign, setSelectedSign] = useState<SignEntry | null>(null);
  const [quizActive, setQuizActive] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizPool, setQuizPool] = useState<SignEntry[]>([]);
  const [quizDone, setQuizDone] = useState(false);

  const filtered = VOCABULARY.filter((s) => {
    if (category !== 'All' && s.category !== category) return false;
    if (phase1Only && !s.phase1) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return s.label.toLowerCase().includes(q) || s.hindi.includes(search) || s.description.toLowerCase().includes(q);
    }
    return true;
  });

  const startQuiz = () => {
    const shuffled = [...VOCABULARY].sort(() => Math.random() - 0.5).slice(0, 10);
    setQuizPool(shuffled);
    setQuizIndex(0);
    setQuizScore(0);
    setQuizDone(false);
    setQuizActive(true);
  };

  const totalPractised = Object.values(progress).filter((p) => p.attempts > 0).length;

  return (
    <div className="stack-md">
      {/* Supplementary-aid notice (FR-LRN-12) */}
      <div className="glass-card chip-info flex-between" style={{ padding: '0.85rem 1.15rem' }}>
        <div className="flex-row">
          <Info size={18} aria-hidden="true" />
          <span>
            <strong>Learn &amp; Practise ISL:</strong> Supplementary aid only — not a substitute for formal ISL instruction. Browsing works without a camera.
          </span>
        </div>
        <div className="flex-row">
          <span className="chip chip-success">
            <Award size={14} aria-hidden="true" />
            <span>{totalPractised} / {VOCABULARY.length} Practised</span>
          </span>
          <button type="button" className="btn btn-sm btn-primary" onClick={startQuiz}>
            Start 10-Sign Quiz
          </button>
          <button type="button" className="btn btn-sm" onClick={resetProgress} title="Reset learning progress">
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Quiz Mode (FR-LRN-06) */}
      {quizActive && (
        <section className="glass-card-strong stack-md" style={{ padding: '1.5rem' }}>
          {quizDone ? (
            <div className="stack-sm" style={{ textAlign: 'center' }}>
              <h2 style={{ margin: 0 }}>Quiz Complete!</h2>
              <p style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--accent-primary)', margin: 0 }}>
                Score: {quizScore} / {quizPool.length}
              </p>
              <div className="flex-row" style={{ justifyContent: 'center' }}>
                <button type="button" className="btn btn-primary" onClick={startQuiz}>Try Again</button>
                <button type="button" className="btn" onClick={() => setQuizActive(false)}>Back to Catalogue</button>
              </div>
            </div>
          ) : (
            (() => {
              const target = quizPool[quizIndex];
              const distractors = VOCABULARY.filter((v) => v.id !== target.id)
                .sort(() => Math.random() - 0.5)
                .slice(0, 3);
              const choices = [target, ...distractors].sort((a, b) => a.label.localeCompare(b.label));
              return (
                <div className="stack-md">
                  <div className="flex-between">
                    <span className="chip">Question {quizIndex + 1} of {quizPool.length}</span>
                    <button type="button" className="btn btn-sm" onClick={() => setQuizActive(false)}>Exit Quiz</button>
                  </div>
                  <p style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0 }}>
                    Which ISL sign matches this description?
                  </p>
                  <p style={{ padding: '1rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)', margin: 0 }}>
                    “{target.description}”
                  </p>
                  <div className="flex-row">
                    {choices.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="btn"
                        onClick={() => {
                          const ok = c.id === target.id;
                          recordPractice(target.id, ok);
                          if (ok) setQuizScore((s) => s + 1);
                          if (quizIndex + 1 >= quizPool.length) {
                            setQuizDone(true);
                          } else {
                            setQuizIndex((i) => i + 1);
                          }
                        }}
                      >
                        {c.label} ({c.hindi})
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()
          )}
        </section>
      )}

      {/* Search & Filter (FR-LRN-01) */}
      <div className="glass-card flex-between" style={{ padding: '0.85rem 1rem' }}>
        <div className="flex-row" style={{ flex: 1, minWidth: '220px' }}>
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            className="input"
            style={{ maxWidth: '300px' }}
            placeholder="Search 25 ISL signs (English or हिन्दी)…"
            aria-label="Search signs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select"
            style={{ width: 'auto' }}
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value as 'All' | SignCategory)}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <label className="flex-row" style={{ cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600 }}>
          <input
            type="checkbox"
            checked={phase1Only}
            onChange={(e) => setPhase1Only(e.target.checked)}
          />
          <span>Phase 1 Core (12 signs)</span>
        </label>
      </div>

      {/* Sign Cards Grid */}
      <div className="grid-cards">
        {filtered.map((sign) => {
          const p = progress[sign.id];
          return (
            <article key={sign.id} className="glass-card stack-sm" style={{ padding: '0.8rem' }}>
              <img
                src={getSignImageSrc(sign.id)}
                alt={`${sign.label} ISL hand gesture illustration`}
                className="sign-thumb"
                loading="lazy"
              />
              <div className="flex-between">
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem' }}>{sign.label}</h3>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{sign.hindi}</span>
                </div>
                {sign.phase1 && <span className="chip chip-success">Phase 1</span>}
              </div>

              <div className="flex-row" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                <span>{sign.category}</span> &bull;
                <span>{sign.signType}</span> &bull;
                <span>{sign.hands}-hand</span>
              </div>

              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                {sign.description}
              </p>

              <div className="flex-between" style={{ marginTop: 'auto', paddingTop: '0.4rem' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {p ? `${p.successes}/${p.attempts} practised` : 'Not practised'}
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setSelectedSign(sign)}
                >
                  <BookOpen size={14} aria-hidden="true" />
                  <span>View &amp; Practise</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Sign Detail & Practice Modal */}
      {selectedSign && (
        <dialog open className="glass-dialog" aria-labelledby="sign-detail-title">
          <div className="stack-md">
            <div className="flex-between">
              <div>
                <h2 id="sign-detail-title" style={{ margin: 0 }}>
                  {selectedSign.label} ({selectedSign.hindi})
                </h2>
                <span style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                  {selectedSign.category} &bull; {selectedSign.signType} &bull; {selectedSign.hands}-hand sign
                </span>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => setSelectedSign(null)}>
                Close
              </button>
            </div>

            <div style={{ padding: '0.85rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)' }} className="stack-sm">
              <img
                src={getSignImageSrc(selectedSign.id)}
                alt={`${selectedSign.label} ISL hand gesture demonstration`}
                className="sign-thumb"
                style={{ maxHeight: '220px', objectFit: 'contain' }}
              />
              <p style={{ margin: '0.25rem 0 0' }}>
                <strong>How to perform:</strong> {selectedSign.description}
              </p>
              <p style={{ margin: 0 }}>
                <strong>Example sentence:</strong> <code>{selectedSign.example}</code>
              </p>
            </div>

            <div className="flex-between">
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Reference form should be verified against ISLRTC Dictionary before training.
              </span>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  recordPractice(selectedSign.id, true);
                  setSelectedSign(null);
                }}
              >
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Mark Practised</span>
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
};
