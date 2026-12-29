import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Calendar } from 'lucide-react';

import { Navigation, Footer } from '../components/layout';
import { GlobalPageBackground, VideoBackground, AmbientGlow } from '../components/common';
import {
  OverviewSection,
  EligibilitySection,
  PrizesSection,
  TimelineSection,
  JourneySection,
  FaqSection,
  AboutSection,
  OrganizingTeamSection,
} from '../components/sections';

// Re-export background components for backwards compatibility
export { GlobalPageBackground, VideoBackground, AmbientGlow };

/* ==========================================================================
   MASTER HERO DASHBOARD COMPONENT
   ========================================================================== */
export default function HeroDashboard() {
  const [showBelowFold, setShowBelowFold] = React.useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setShowBelowFold(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Smooth scroll to target section when landing on or navigating to /#hash
  React.useEffect(() => {
    if (!showBelowFold) return;

    const scrollToHash = () => {
      const hash = window.location.hash;
      if (!hash) return;
      const targetId = hash.slice(1);
      const element = document.getElementById(targetId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
        return true;
      }
      return false;
    };

    // Attempt immediately when below-fold content mounts
    if (!scrollToHash()) {
      // If not yet in DOM, observe DOM mutations until it appears
      const observer = new MutationObserver(() => {
        if (scrollToHash()) {
          observer.disconnect();
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      return () => observer.disconnect();
    }
  }, [showBelowFold]);

  // Handle in-page hash changes (e.g. browser history back/forward)
  React.useEffect(() => {
    const handleHashNavigation = () => {
      if (window.location.hash) {
        const targetId = window.location.hash.slice(1);
        const element = document.getElementById(targetId);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth' });
        }
      }
    };

    window.addEventListener('hashchange', handleHashNavigation);
    window.addEventListener('popstate', handleHashNavigation);
    return () => {
      window.removeEventListener('hashchange', handleHashNavigation);
      window.removeEventListener('popstate', handleHashNavigation);
    };
  }, []);

  return (
    <div className="relative min-h-screen bg-bg-base text-text-primary selection:bg-accent-primary/30 selection:text-text-primary flex flex-col justify-between overflow-x-hidden">

      {/* Persistent Full-Page Background System */}
      <GlobalPageBackground />

      {/* 1. Sticky Navigation & Scroll Progress Indicator */}
      <Navigation />

      {/* 2. Hero Section */}
      <section id="hero" className="relative min-h-screen flex items-center justify-center pt-24 pb-16 px-4 sm:px-6 lg:px-8">

        {/* Looping Drone Video Background & Scrim */}
        <VideoBackground />

        {/* Soft Violet-to-Cyan Background Glow Blob */}
        <AmbientGlow />

        {/* Typography-Led Headline & Controls */}
        <div className="relative z-20 max-w-4xl mx-auto text-center flex flex-col items-center">

          {/* Oversized Display Heading */}
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.25, ease: [0.21, 0.47, 0.32, 0.98] }}
            className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight text-text-primary leading-[1.1] sm:leading-[1.08] uppercase mb-6"
          >
            EXXAT <span className="text-accent-secondary">×</span> GCET
            <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-text-primary via-text-primary to-accent-secondary/90">
              HACKATHON 2027
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.35, ease: "easeOut" }}
            className="font-sans text-sm sm:text-base md:text-lg text-text-secondary max-w-3xl font-normal leading-relaxed mb-10 tracking-tight"
          >
            PARTICIPATE, COLLABORATE, AND INNOVATE WITH TECHNOLOGY ENTHUSIASTS FROM ACROSS THE NATION TO ADDRESS REAL-WORLD CHALLENGES THROUGH AI, ADVANCED COMPUTING, AND EMERGING TECHNOLOGIES
          </motion.p>

          {/* Dual Action CTA: Primary Register + Secondary Timeline */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.45, ease: "easeOut" }}
            className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto"
          >
            <a
              href="/register"
              className="w-full sm:w-auto inline-flex items-center justify-center px-8 py-3.5 text-sm sm:text-base font-mono font-semibold tracking-wider uppercase text-text-primary bg-accent-primary rounded-xl shadow-[0_0_30px_color-mix(in_srgb,var(--color-accent-primary)_45%,transparent)] hover:bgaccent-primary hover:shadow-[0_0_40px_color-mix(in_srgb,var(--color-accent-primary)_70%,transparent)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-150 group cursor-pointer"
            >
              <span>Register Now</span>
              <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform duration-150" />
            </a>

            <a
              href="#timeline"
              className="w-full sm:w-auto inline-flex items-center justify-center px-7 py-3.5 text-sm sm:text-base font-mono font-medium tracking-wider uppercase text-text-secondary bg-surface-1/90 border border-text-primary/15 rounded-xl hover:border-accent-secondary hover:text-text-primary hover:bg-surface-2 transition-all duration-150 shadow-sm cursor-pointer group"
            >
              <Calendar className="w-4 h-4 mr-2 text-accent-secondary" />
              <span>Explore Timeline</span>
            </a>
          </motion.div>

        </div>
      </section>

      {/* Non-critical below-fold sections rendered after initial paint */}
      {showBelowFold && (
        <>
          {/* 2. Overview */}
          <OverviewSection />

          {/* 3. Who Can Participate */}
          <EligibilitySection />

          {/* 4. Prize and Rewards */}
          <PrizesSection />

          {/* 5. Timeline */}
          <TimelineSection />

          {/* 6. Journey */}
          <JourneySection />

          {/* 7. FAQs */}
          <FaqSection />

          {/* 8. About Organizers & Partners */}
          <AboutSection />

          {/* 9. Organizing Team */}
          <OrganizingTeamSection />

          {/* Footer */}
          <Footer />
        </>
      )}

    </div>
  );
}
