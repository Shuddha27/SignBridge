import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import type { HistorySession } from '../lib/types';

export const History: React.FC = () => {
  const [sessions, setSessions] = useState<HistorySession[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const load = () => {
    api.listHistory().then((res) => setSessions(res.sessions)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (id: string) => {
    await api.deleteHistory(id);
    setSessions((prev) => prev.filter((s) => s.id !== id));
  };

  const handleClearAll = async () => {
    await api.clearHistory();
    setSessions([]);
    setConfirmClear(false);
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">History</h1>
          <p className="text-sm" style={{ color: 'var(--sb-muted)' }}>
            Past Translate sessions stored locally on this device.
          </p>
        </div>

        {sessions.length > 0 && (
          confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClearAll}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--sb-danger)' }}
              >
                Confirm Clear All
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3.5 py-2 rounded-xl border text-xs font-medium"
                style={{ borderColor: 'var(--sb-border)' }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5"
              style={{ borderColor: 'var(--sb-border)', color: 'var(--sb-danger)' }}
            >
              <Trash2 size={14} /> Clear All
            </button>
          )
        )}
      </div>

      {sessions.length === 0 ? (
        <div className="sb-card p-8 text-center">
          <p className="text-base font-medium">No saved sessions yet.</p>
          <p className="text-sm mt-1" style={{ color: 'var(--sb-muted)' }}>
            Use “Save session” in Translate mode to keep a local record of your conversation.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {sessions.map((s) => {
            const open = expandedId === s.id;
            return (
              <div key={s.id} className="sb-card p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(open ? null : s.id)}
                    className="flex-1 text-left flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-base">
                        {s.sentences[0] || 'Conversation session'}
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: 'var(--sb-muted)' }}>
                        {new Date(s.created_at).toLocaleString()} · {s.entries.length} messages
                      </div>
                    </div>
                    {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(s.id)}
                    aria-label="Delete session"
                    className="p-2 rounded-lg border"
                    style={{ borderColor: 'var(--sb-border)', color: 'var(--sb-danger)' }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                {open && (
                  <div className="pt-3 border-t flex flex-col gap-2" style={{ borderColor: 'var(--sb-border)' }}>
                    {s.entries.map((e) => (
                      <div key={e.id} className="text-sm flex justify-between gap-3">
                        <span>
                          <strong style={{ color: e.speaker === 'signer' ? 'var(--sb-primary)' : 'var(--sb-accent)' }}>
                            {e.speaker === 'signer' ? 'Signer' : 'Partner'}:
                          </strong>{' '}
                          {e.text}
                        </span>
                        <span className="text-xs shrink-0" style={{ color: 'var(--sb-muted)' }}>
                          {e.timestamp}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
