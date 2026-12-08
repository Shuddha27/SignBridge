import React, { useState } from 'react';
import { BookOpen, Clock, Hand, Home, MessageSquareText, Moon, Settings, Sun } from 'lucide-react';

export type NavRoute = 'home' | 'translate' | 'speech' | 'learn' | 'history' | 'settings';

export function BrandLogo({ size = 32, showText = true }: { size?: number; showText?: boolean }) {
  const [srcIdx, setSrcIdx] = useState(0);
  const sources = ['/logo.png', '/logo.jpg'];
  const imgFailed = srcIdx >= sources.length;

  return (
    <div className="flex items-center gap-2.5">
      {!imgFailed ? (
        <img
          src={sources[srcIdx]}
          alt="SignBridge"
          width={size}
          height={size}
          onError={() => setSrcIdx((i) => i + 1)}
          className="rounded-xl object-cover shrink-0"
          style={{ width: size, height: size }}
        />
      ) : null}
      {(showText || imgFailed) && (
        <span
          className="font-bold tracking-tight"
          style={{
            color: 'var(--sb-primary)',
            fontSize: size >= 64 ? '2rem' : '1.15rem',
          }}
        >
          SignBridge
        </span>
      )}
    </div>
  );
}

interface NavProps {
  active: NavRoute;
  onNavigate: (route: NavRoute) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  labels: {
    home: string;
    translate: string;
    speech_to_sign: string;
    learn: string;
    history: string;
    settings: string;
  };
}

export const Nav: React.FC<NavProps> = ({ active, onNavigate, darkMode, onToggleDarkMode, labels }) => {
  const items: Array<{ id: NavRoute; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: labels.home, icon: <Home size={20} /> },
    { id: 'translate', label: labels.translate, icon: <Hand size={20} /> },
    { id: 'speech', label: labels.speech_to_sign, icon: <MessageSquareText size={20} /> },
    { id: 'learn', label: labels.learn, icon: <BookOpen size={20} /> },
    { id: 'history', label: labels.history, icon: <Clock size={20} /> },
    { id: 'settings', label: labels.settings, icon: <Settings size={20} /> },
  ];

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Primary navigation"
        className="hidden md:flex md:flex-col md:w-64 md:shrink-0 md:min-h-screen p-4 border-r"
        style={{
          backgroundColor: 'var(--sb-surface)',
          borderColor: 'var(--sb-border)',
        }}
      >
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center px-2 py-2 mb-6 text-left rounded-xl sb-transition hover:opacity-90"
        >
          <BrandLogo size={32} showText />
        </button>

        <nav className="flex flex-col gap-1.5 flex-1">
          {items.map((item) => {
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[15px] font-medium sb-transition text-left"
                style={{
                  backgroundColor: isActive ? 'var(--sb-primary-soft)' : 'transparent',
                  color: isActive ? 'var(--sb-primary)' : 'var(--sb-text)',
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t flex flex-col gap-2" style={{ borderColor: 'var(--sb-border)' }}>
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-semibold sb-transition hover:opacity-90"
            style={{
              borderColor: 'var(--sb-border)',
              backgroundColor: 'var(--sb-bg)',
              color: 'var(--sb-text)',
            }}
          >
            <span className="flex items-center gap-2">
              {darkMode ? <Sun size={15} /> : <Moon size={15} />}
              {darkMode ? 'Light theme' : 'Dark theme'}
            </span>
          </button>
          <p className="text-xs px-2" style={{ color: 'var(--sb-muted)' }}>
            Offline-first · 25 ISL signs
          </p>
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t px-1 py-1.5"
        style={{
          backgroundColor: 'var(--sb-surface)',
          borderColor: 'var(--sb-border)',
        }}
      >
        {items.map((item) => {
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className="flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[11px] font-medium sb-transition"
              style={{
                backgroundColor: isActive ? 'var(--sb-primary-soft)' : 'transparent',
                color: isActive ? 'var(--sb-primary)' : 'var(--sb-muted)',
              }}
            >
              {item.icon}
              <span className="truncate max-w-[56px]">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          className="flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[11px] font-medium sb-transition"
          style={{ color: 'var(--sb-muted)' }}
        >
          {darkMode ? <Sun size={20} /> : <Moon size={20} />}
          <span>{darkMode ? 'Light' : 'Dark'}</span>
        </button>
      </nav>
    </>
  );
};
