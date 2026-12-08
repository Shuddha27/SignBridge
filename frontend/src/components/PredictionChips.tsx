import React from 'react';
import type { TopCandidate } from '../lib/types';

interface PredictionChipsProps {
  candidates: TopCandidate[];
  onPick: (word: string) => void;
}

export const PredictionChips: React.FC<PredictionChipsProps> = ({ candidates, onPick }) => {
  if (!candidates.length) {
    return (
      <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--sb-muted)' }}>
        Top-3 candidates will appear here when signing.
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {candidates.map((c, idx) => (
        <button
          key={c.id}
          type="button"
          onClick={() => onPick(c.label)}
          className="px-3.5 py-2 rounded-xl border text-sm font-semibold flex items-center gap-2 sb-transition hover:opacity-90"
          style={{
            backgroundColor: idx === 0 ? 'var(--sb-primary-soft)' : 'var(--sb-surface)',
            borderColor: idx === 0 ? 'var(--sb-primary)' : 'var(--sb-border)',
            color: idx === 0 ? 'var(--sb-primary)' : 'var(--sb-text)',
          }}
        >
          <span>{c.label}</span>
          <span className="text-xs opacity-80">{Math.round(c.confidence * 100)}%</span>
        </button>
      ))}
    </div>
  );
};
