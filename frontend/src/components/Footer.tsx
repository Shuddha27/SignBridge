import React from 'react';

export const Footer: React.FC = () => {
  return (
    <footer className="app-footer" role="contentinfo">
      <strong>SignBridge</strong> — Offline Indian Sign Language (ISL) Translator &bull;{' '}
      <span>SignBridge is an assistive aid and not a replacement for qualified human ISL interpreters.</span>
    </footer>
  );
};
