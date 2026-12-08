import React from 'react';
import { ArrowRight, BookOpen, Flame, Hand, MessageSquareText, Sparkles } from 'lucide-react';
import { BrandLogo } from '../components/Nav';
import { ScoreRing } from '../components/ScoreRing';
import type { NavRoute } from '../components/Nav';
import type en from '../i18n/en.json';
import type { LearnProgress, SignItem } from '../lib/types';

interface HomeProps {
  signs: SignItem[];
  progress: LearnProgress | null;
  health: {
    online: boolean;
    model_version: string | null;
    trained_signs: string[];
    overall_accuracy: number | null;
  };
  onNavigate: (route: NavRoute) => void;
  onOpenLesson: (signId: string) => void;
  t: typeof en;
}

export const Home: React.FC<HomeProps> = ({ signs, progress, health, onNavigate, onOpenLesson, t }) => {
  const todayStr = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const xp = progress?.xp ?? 0;
  const streak = progress?.streak ?? 0;
  const dailyGoal = progress?.daily_goal ?? 3;
  const todayCount = progress?.today_signs?.length ?? 0;
  const goalPct = Math.min(100, Math.round((todayCount / Math.max(1, dailyGoal)) * 100));

  const nextSign =
    signs.find((s) => s.phase === 1 && progress?.signs?.[s.id]?.status !== 'learned') ||
    signs.find((s) => progress?.signs?.[s.id]?.status !== 'learned') ||
    signs[0];

  const learnedCount = signs.filter((s) => progress?.signs?.[s.id]?.status === 'learned').length;

  return (
    <div className="max-w-5xl mx-auto flex flex-col gap-6">
      {/* Header & Greeting */}
      <div className="sb-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <BrandLogo size={96} showText={false} />
          <div>
            <p className="text-sm font-medium" style={{ color: 'var(--sb-muted)' }}>
              {todayStr}
            </p>
            <h1 className="text-3xl font-bold tracking-tight mt-0.5">{t.home.greeting}</h1>
            <p className="text-base mt-1 max-w-xl" style={{ color: 'var(--sb-muted)' }}>
              {t.home.subtitle}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-start sm:items-end gap-1 text-xs" style={{ color: 'var(--sb-muted)' }}>
          <span
            className="px-2.5 py-1 rounded-full font-semibold"
            style={{
              backgroundColor: health.online ? 'var(--sb-success-soft)' : 'var(--sb-danger-soft)',
              color: health.online ? 'var(--sb-success)' : 'var(--sb-danger)',
            }}
          >
            Backend {health.online ? 'Online' : 'Offline'}
          </span>
          <span>
            Model: <strong>{health.model_version || 'Not loaded'}</strong> · Trained:{' '}
            <strong>{health.trained_signs.length}/25</strong>
          </span>
          {health.overall_accuracy !== null && (
            <span>
              Test accuracy: <strong>{Math.round(health.overall_accuracy * 100)}%</strong>
            </span>
          )}
        </div>
      </div>

      {/* Three Mode Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('translate')}
          className="sb-card p-5 text-left flex flex-col justify-between gap-4 sb-transition hover:-translate-y-0.5"
        >
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--sb-primary-soft)', color: 'var(--sb-primary)' }}
          >
            <Hand size={22} />
          </div>
          <div>
            <h2 className="text-lg font-bold">{t.home.translate_title}</h2>
            <p className="text-sm mt-1" style={{ color: 'var(--sb-muted)' }}>
              {t.home.translate_desc}
            </p>
          </div>
          <span className="text-sm font-semibold flex items-center gap-1" style={{ color: 'var(--sb-primary)' }}>
            Open Translate <ArrowRight size={16} />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('speech')}
          className="sb-card p-5 text-left flex flex-col justify-between gap-4 sb-transition hover:-translate-y-0.5"
        >
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--sb-primary-soft)', color: 'var(--sb-primary)' }}
          >
            <MessageSquareText size={22} />
          </div>
          <div>
            <h2 className="text-lg font-bold">{t.home.speech_title}</h2>
            <p className="text-sm mt-1" style={{ color: 'var(--sb-muted)' }}>
              {t.home.speech_desc}
            </p>
          </div>
          <span className="text-sm font-semibold flex items-center gap-1" style={{ color: 'var(--sb-primary)' }}>
            Open Speech-to-Sign <ArrowRight size={16} />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('learn')}
          className="sb-card p-5 text-left flex flex-col justify-between gap-4 sb-transition hover:-translate-y-0.5"
        >
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--sb-primary-soft)', color: 'var(--sb-primary)' }}
          >
            <BookOpen size={22} />
          </div>
          <div>
            <h2 className="text-lg font-bold">{t.home.learn_title}</h2>
            <p className="text-sm mt-1" style={{ color: 'var(--sb-muted)' }}>
              {t.home.learn_desc}
            </p>
          </div>
          <span className="text-sm font-semibold flex items-center gap-1" style={{ color: 'var(--sb-primary)' }}>
            Open Learn ({learnedCount}/25) <ArrowRight size={16} />
          </span>
        </button>
      </div>

      {/* Today's Progress + Continue Learning */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="sb-card p-5 flex items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <h3 className="text-base font-bold">{t.home.today_progress}</h3>
            <div className="flex items-center gap-4 text-sm">
              <span className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--sb-accent)' }}>
                <Flame size={18} /> {streak} day streak
              </span>
              <span className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--sb-primary)' }}>
                <Sparkles size={16} /> {xp} XP
              </span>
            </div>
            <p className="text-sm" style={{ color: 'var(--sb-muted)' }}>
              {todayCount} of {dailyGoal} signs practised today
            </p>
          </div>
          <ScoreRing
            score={goalPct}
            size={92}
            strokeWidth={9}
            label={`${todayCount}/${dailyGoal}`}
            sublabel="Daily goal"
            color="var(--sb-accent)"
          />
        </div>

        <div className="sb-card p-5 flex flex-col justify-between gap-3">
          <div>
            <h3 className="text-base font-bold">{t.home.continue_learning}</h3>
            {nextSign ? (
              <p className="text-sm mt-1" style={{ color: 'var(--sb-muted)' }}>
                Next sign: <strong style={{ color: 'var(--sb-text)' }}>{nextSign.label}</strong> ({nextSign.label_hi}) —{' '}
                {nextSign.category}
              </p>
            ) : (
              <p className="text-sm mt-1" style={{ color: 'var(--sb-muted)' }}>
                {t.home.all_learned}
              </p>
            )}
          </div>
          {nextSign && (
            <button
              type="button"
              onClick={() => onOpenLesson(nextSign.id)}
              className="self-start px-4 py-2.5 rounded-xl text-sm font-semibold text-white sb-transition hover:opacity-90"
              style={{ backgroundColor: 'var(--sb-primary)' }}
            >
              Practise “{nextSign.label}”
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
