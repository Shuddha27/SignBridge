import { useEffect, useState } from 'react';
import { Nav, type NavRoute } from './components/Nav';
import en from './i18n/en.json';
import hi from './i18n/hi.json';
import { api } from './lib/api';
import vocabFallback from './lib/vocabulary.json';
import type { AppSettings, LearnProgress, SignItem } from './lib/types';
import { History } from './pages/History';
import { Home } from './pages/Home';
import { Learn } from './pages/Learn';
import { Lesson } from './pages/Lesson';
import { Settings } from './pages/Settings';
import { SpeechToSign } from './pages/SpeechToSign';
import { Translate } from './pages/Translate';

const DEFAULT_SETTINGS: AppSettings = {
  language: 'en',
  voice_id: '',
  speech_rate: 175,
  input_mode: 'confirm',
  confidence_threshold: 0.8,
  landmark_overlay: true,
  dark_mode: false,
  text_size: 'normal',
  camera_id: '',
};

export function App() {
  const [route, setRoute] = useState<NavRoute>('home');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [signs, setSigns] = useState<SignItem[]>(vocabFallback.signs as SignItem[]);
  const [categories, setCategories] = useState<string[]>(vocabFallback.categories);
  const [progress, setProgress] = useState<LearnProgress | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const cached = localStorage.getItem('signbridge_settings');
      return cached ? { ...DEFAULT_SETTINGS, ...JSON.parse(cached) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.dark_mode);
    localStorage.setItem('signbridge_settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    api.vocabulary().then((v) => {
      setSigns(v.signs);
      setCategories(v.categories);
    }).catch(() => {});
    api.learnProgress().then(setProgress).catch(() => {});
    api.getSettings().then((s) => setSettings((prev) => ({ ...prev, ...s }))).catch(() => {});
  }, []);

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    try {
      const updated = await api.updateSettings(patch);
      setSettings(updated);
    } catch {
      // Keep local state if backend offline
    }
  };

  const handleResetAll = async () => {
    localStorage.removeItem('signbridge_settings');
    try {
      await api.resetData();
      const fresh = await api.learnProgress();
      setProgress(fresh);
      setSettings(DEFAULT_SETTINGS);
    } catch {
      setSettings(DEFAULT_SETTINGS);
    }
  };

  const t = settings.language === 'hi' ? hi : en;
  const activeLessonSign = signs.find((s) => s.id === activeLessonId) || null;

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <Nav
        active={route}
        onNavigate={(next) => {
          setActiveLessonId(null);
          setRoute(next);
        }}
        darkMode={settings.dark_mode}
        onToggleDarkMode={() => handleUpdateSettings({ dark_mode: !settings.dark_mode })}
        labels={t.nav}
      />

      <main className="flex-1 p-4 sm:p-6 md:p-8 pb-24 md:pb-8 overflow-x-hidden">
        {route === 'home' && (
          <Home
            signs={signs}
            progress={progress}
            onNavigate={(r) => setRoute(r)}
            onOpenLesson={(id) => {
              setRoute('learn');
              setActiveLessonId(id);
            }}
            t={t}
          />
        )}

        {route === 'translate' && <Translate signs={signs} settings={settings} t={t} />}

        {route === 'speech' && <SpeechToSign signs={signs} />}

        {route === 'learn' &&
          (activeLessonSign ? (
            <Lesson
              sign={activeLessonSign}
              allSigns={signs}
              progress={progress}
              settings={settings}
              onProgressUpdate={setProgress}
              onBack={() => setActiveLessonId(null)}
            />
          ) : (
            <Learn
              signs={signs}
              categories={categories}
              progress={progress}
              settings={settings}
              onOpenLesson={(id) => setActiveLessonId(id)}
            />
          ))}

        {route === 'history' && <History />}

        {route === 'settings' && (
          <Settings
            settings={settings}
            onUpdate={handleUpdateSettings}
            onResetAll={handleResetAll}
          />
        )}
      </main>
    </div>
  );
}

export default App;
