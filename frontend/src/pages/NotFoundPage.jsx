import { EventFooter } from '../components/layout/EventFooter';
import React from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { GlobalPageBackground, BrandLogo } from '../components/common';

export default function NotFoundPage() {
  const navigateTo = (path) => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className="min-h-screen bg-bg-base text-text-primary selection:bg-accent-primary/30 selection:text-white flex flex-col justify-between relative overflow-x-hidden">
      <GlobalPageBackground />

      <header className="fixed top-0 left-0 right-0 z-50 bg-bg-base/90 backdrop-blur-xl border-b border-white/10 py-3">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <BrandLogo />
        </div>
      </header>

      <main className="w-full relative z-10 flex-1 flex items-center justify-center pt-28 pb-16 px-4">
        <div className="max-w-md w-full text-center space-y-6 bg-neutral-950/80 border border-white/10 p-8 rounded-3xl backdrop-blur-xl shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-8 h-8" />
          </div>

          <div>
            <h1 className="font-mono text-4xl font-bold text-white tracking-widest mb-2">404</h1>
            <h2 className="font-sans text-lg font-semibold text-neutral-200 uppercase tracking-wide">
              Route Not Found
            </h2>
            <p className="font-sans text-xs text-neutral-400 mt-2 leading-relaxed">
              The requested address does not exist or has been moved.
            </p>
          </div>

          <div className="pt-2">
            <button
              onClick={() => navigateTo('/')}
              className="w-full inline-flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl portal-primary text-white font-mono text-xs font-semibold uppercase tracking-wider transition-all duration-150 shadow-lg cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Home</span>
            </button>
          </div>
        </div>
      </main>

      <EventFooter />
    </div>
  );
}
