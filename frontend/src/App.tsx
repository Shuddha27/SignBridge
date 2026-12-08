import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { ConsentModal } from './components/ConsentModal';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { TranslatePage } from './pages/TranslatePage';
import { ConversationPage } from './pages/ConversationPage';
import { LearnPage } from './pages/LearnPage';
import { SettingsPage } from './pages/SettingsPage';
import { HelpPage } from './pages/HelpPage';
import { DashboardPage } from './pages/DashboardPage';

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter>
        <div className="ambient-bg" aria-hidden="true" />
        <ConsentModal />
        <div className="app-shell">
          <Navbar />
          <main className="main-content" id="main-content">
            <Routes>
              <Route path="/" element={<Navigate to="/translate" replace />} />
              <Route path="/translate" element={<TranslatePage />} />
              <Route path="/conversation" element={<ConversationPage />} />
              <Route path="/learn" element={<LearnPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="*" element={<Navigate to="/translate" replace />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
