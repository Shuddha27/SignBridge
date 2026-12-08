import React from 'react';
import { Award, Lock } from 'lucide-react';
import type { SignItem, SignProgress } from '../lib/types';

interface SignCardProps {
  sign: SignItem;
  progress?: SignProgress;
  trained: boolean;
  locked: boolean;
  onClick: () => void;
}

export const SignCard: React.FC<SignCardProps> = ({ sign, progress, trained, locked, onClick }) => {
  const status = progress?.status || 'not_started';

  const statusMeta = {
    not_started: { label: 'Not started', bg: 'var(--sb-border)', color: 'var(--sb-muted)' },
    practising: { label: 'Practising', bg: 'var(--sb-accent-soft)', color: 'var(--sb-accent)' },
    learned: { label: 'Learned', bg: 'var(--sb-success-soft)', color: 'var(--sb-success)' },
  }[status];

  return (
    <button
      type="button"
      disabled={locked}
      onClick={onClick}
      className="sb-card p-4 text-left flex flex-col gap-3 sb-transition hover:-translate-y-0.5 disabled:opacity-55 disabled:cursor-not-allowed"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span
          className="px-2.5 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1"
          style={{ backgroundColor: statusMeta.bg, color: statusMeta.color }}
        >
          {status === 'learned' && <Award size={12} />}
          {locked && <Lock size={12} />}
          <span>{locked ? 'Complete Phase 1' : statusMeta.label}</span>
        </span>
        <span
          className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
          style={{
            backgroundColor: trained ? 'var(--sb-primary-soft)' : 'var(--sb-border)',
            color: trained ? 'var(--sb-primary)' : 'var(--sb-muted)',
          }}
        >
          {trained ? 'Trained' : 'Not trained yet'}
        </span>
      </div>

      <div>
        <div className="text-xl font-bold">{sign.label}</div>
        <div className="text-sm" style={{ color: 'var(--sb-muted)' }}>
          {sign.label_hi} · {sign.type}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs pt-2 border-t" style={{ borderColor: 'var(--sb-border)', color: 'var(--sb-muted)' }}>
        <span>{progress ? `${progress.practice_passes}/3 practice · ${progress.quiz_passes}/1 quiz` : '0/3 practice · 0/1 quiz'}</span>
        {progress?.best_score ? <span>Best {progress.best_score}%</span> : null}
      </div>
    </button>
  );
};
