import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Camera,
  MessageSquareText,
  BookOpen,
  HelpCircle,
  Settings,
  LayoutDashboard,
  Sun,
  Moon,
  Monitor,
  User,
  Download,
  ChevronDown,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ThemeMode } from '../types';

export const Navbar: React.FC = () => {
  const { settings, updateSettings, exportAllData } = useApp();
  const [profileOpen, setProfileOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Close profile popover on outside click or Escape (not an exit modal)
  useEffect(() => {
    if (!profileOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [profileOpen]);

  const setTheme = (theme: ThemeMode) => {
    updateSettings({ theme });
  };

  return (
    <header className="site-header" role="banner">
      {/* Row 1: Separate SignBridge line + Top-Right Profile */}
      <div className="brand-row">
        <NavLink to="/translate" className="brand" title="SignBridge Home">
          <img
            src="/logo.jpg"
            alt="SignBridge logo"
            className="brand-logo"
            width={36}
            height={36}
            style={{ width: '36px', height: '36px', maxWidth: '36px', maxHeight: '36px', flexShrink: 0 }}
          />
          <span>SignBridge</span>
        </NavLink>

        <div className="profile-anchor" ref={popoverRef}>
          <button
            type="button"
            className="profile-btn"
            aria-expanded={profileOpen}
            aria-haspopup="menu"
            onClick={() => setProfileOpen((v) => !v)}
          >
            <span className="profile-avatar" aria-hidden="true">
              <User size={14} />
            </span>
            <span>Profile</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>

          {profileOpen && (
            <div className="profile-popover" role="menu" aria-label="Profile menu">
              <div style={{ padding: '0.25rem 0.5rem 0.45rem', borderBottom: '1px solid var(--glass-border)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Signer &amp; Learner</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Local Offline Workspace</div>
              </div>

              <button
                type="button"
                className="popover-item"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/dashboard');
                }}
              >
                <LayoutDashboard size={15} aria-hidden="true" />
                <span>Dashboard</span>
              </button>

              <button
                type="button"
                className="popover-item"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/settings');
                }}
              >
                <Settings size={15} aria-hidden="true" />
                <span>Settings</span>
              </button>

              <div style={{ padding: '0.35rem 0.5rem', borderTop: '1px solid var(--glass-border)', borderBottom: '1px solid var(--glass-border)' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                  THEME
                </div>
                <div className="flex-row" style={{ gap: '0.3rem' }}>
                  {(
                    [
                      { id: 'system', label: 'Auto', Icon: Monitor },
                      { id: 'light', label: 'Light', Icon: Sun },
                      { id: 'dark', label: 'Dark', Icon: Moon },
                    ] as { id: ThemeMode; label: string; Icon: typeof Sun }[]
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      className={`btn btn-sm ${settings.theme === id ? 'btn-primary' : ''}`}
                      style={{ flex: 1, padding: '0.3rem 0.4rem', fontSize: '0.76rem' }}
                      onClick={() => setTheme(id)}
                    >
                      <Icon size={13} aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="popover-item"
                role="menuitem"
                onClick={() => {
                  exportAllData();
                  setProfileOpen(false);
                }}
              >
                <Download size={15} aria-hidden="true" />
                <span>Export Local Data</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Floating & Centered Navigation Bar */}
      <div className="nav-center-row">
        <nav className="floating-pill nav-links" aria-label="Main navigation">
          <NavLink to="/translate" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} title="Translate">
            <Camera size={15} aria-hidden="true" />
            <span>Translate</span>
          </NavLink>
          <NavLink to="/conversation" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} title="Conversation">
            <MessageSquareText size={15} aria-hidden="true" />
            <span>Conversation</span>
          </NavLink>
          <NavLink to="/learn" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} title="Learn">
            <BookOpen size={15} aria-hidden="true" />
            <span>Learn</span>
          </NavLink>
          <NavLink to="/help" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} title="Help">
            <HelpCircle size={15} aria-hidden="true" />
            <span>Help</span>
          </NavLink>
        </nav>
      </div>
    </header>
  );
};
