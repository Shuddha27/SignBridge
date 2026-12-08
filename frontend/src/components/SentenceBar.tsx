import React, { useState } from 'react';
import { Check, Delete, RotateCcw, Trash2, X } from 'lucide-react';
import type { SentenceState } from '../lib/types';

interface SentenceBarProps {
  sentence: SentenceState;
  vocabularyWords: string[];
  onConfirm: () => void;
  onDismiss: () => void;
  onDeleteLast: () => void;
  onUndo: () => void;
  onClear: () => void;
  onReplace: (index: number, word: string) => void;
  labels: {
    confirm: string;
    dismiss: string;
    delete_last: string;
    undo: string;
    clear: string;
  };
}

export const SentenceBar: React.FC<SentenceBarProps> = ({
  sentence,
  vocabularyWords,
  onConfirm,
  onDismiss,
  onDeleteLast,
  onUndo,
  onClear,
  onReplace,
  labels,
}) => {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  return (
    <div className="sb-card p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--sb-muted)' }}>
          Sentence ({sentence.mode === 'confirm' ? 'Confirm mode' : 'Auto mode'})
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!sentence.can_undo}
            title={labels.undo}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 disabled:opacity-40 sb-transition"
            style={{ borderColor: 'var(--sb-border)', color: 'var(--sb-text)' }}
          >
            <RotateCcw size={14} /> {labels.undo}
          </button>
          <button
            type="button"
            onClick={onDeleteLast}
            disabled={!sentence.words.length}
            title={labels.delete_last}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 disabled:opacity-40 sb-transition"
            style={{ borderColor: 'var(--sb-border)', color: 'var(--sb-text)' }}
          >
            <Delete size={14} /> {labels.delete_last}
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={!sentence.words.length && !sentence.pending_word}
            title={labels.clear}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 disabled:opacity-40 sb-transition"
            style={{ borderColor: 'var(--sb-border)', color: 'var(--sb-danger)' }}
          >
            <Trash2 size={14} /> {labels.clear}
          </button>
        </div>
      </div>

      {/* Confirmed word chips (22px semibold) */}
      <div className="min-h-[56px] flex flex-wrap items-center gap-2">
        {sentence.words.length === 0 && !sentence.pending_word && (
          <span className="text-base" style={{ color: 'var(--sb-muted)' }}>
            Confirmed words will appear here...
          </span>
        )}

        {sentence.words.map((word, idx) => (
          <div key={`${word}-${idx}`} className="relative">
            <button
              type="button"
              onClick={() => setEditingIndex(editingIndex === idx ? null : idx)}
              title="Tap to replace word"
              className="px-3.5 py-1.5 rounded-xl text-[22px] font-semibold sb-transition border"
              style={{
                backgroundColor: 'var(--sb-success-soft)',
                color: 'var(--sb-success)',
                borderColor: 'var(--sb-border)',
              }}
            >
              {word}
            </button>

            {editingIndex === idx && (
              <div
                className="absolute left-0 top-full mt-1 z-30 p-2 rounded-xl border shadow-lg max-h-48 overflow-y-auto w-44 grid gap-1"
                style={{ backgroundColor: 'var(--sb-surface)', borderColor: 'var(--sb-border)' }}
              >
                {vocabularyWords.map((cand) => (
                  <button
                    key={cand}
                    type="button"
                    onClick={() => {
                      onReplace(idx, cand);
                      setEditingIndex(null);
                    }}
                    className="text-left px-2.5 py-1 rounded-lg text-sm hover:opacity-80"
                    style={{
                      backgroundColor: cand === word ? 'var(--sb-primary-soft)' : 'transparent',
                      color: 'var(--sb-text)',
                    }}
                  >
                    {cand}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {/* Pending unconfirmed word in Confirm mode */}
        {sentence.pending_word && (
          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border-2 border-dashed"
            style={{
              borderColor: 'var(--sb-accent)',
              backgroundColor: 'var(--sb-accent-soft)',
            }}
          >
            <span className="text-[22px] font-semibold" style={{ color: 'var(--sb-text)' }}>
              {sentence.pending_word}?
            </span>
            <button
              type="button"
              onClick={onConfirm}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold text-white flex items-center gap-1"
              style={{ backgroundColor: 'var(--sb-success)' }}
            >
              <Check size={14} /> {labels.confirm}
            </button>
            <button
              type="button"
              onClick={onDismiss}
              aria-label={labels.dismiss}
              className="p-1 rounded-lg"
              style={{ color: 'var(--sb-muted)' }}
            >
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
