import React from 'react';
import { useReducedMotion } from 'framer-motion';

/* ==========================================================================
   HERO BACKDROP (Night shift hackathon coders with subtle cinematic drift)
   ========================================================================== */
export const VideoBackground = ({
  poster = "/assets/night-hackathon.jpg"
}) => {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none z-0">
      {/* High-Resolution Dedicated Night-Shift Developers Visual */}
      <img
        src={poster}
        alt="Developers working dedicatedly during night shift at hackathon"
        className={`absolute inset-0 w-full h-full object-cover object-center ${
          !shouldReduceMotion ? 'animate-subtle-zoom will-change-transform' : ''
        }`}
        loading="eager"
      />

      {/* High-Tech Scrim & Atmospheric Cyber Overlays */}
      <div className="absolute inset-0 bg-vertical-scrim z-10" />
      <div className="absolute inset-0 bg-radial-scrim z-10" />
      <div className="absolute inset-0 bg-scanlines opacity-35 z-10" />
      <div className="absolute inset-0 bg-tech-grid opacity-60 z-10" />
      <div className="absolute inset-0 shadow-[inset_0_0_140px_rgba(5,5,10,0.95)] z-10" />
      
      {/* Seamless, natural fade into page canvas without harsh line cut */}
      <div className="absolute bottom-0 inset-x-0 h-64 bg-gradient-to-b from-transparent via-[#05050A]/70 to-[#05050A] z-20 pointer-events-none" />
    </div>
  );
};

/* ==========================================================================
   GLOBAL CONTINUOUS BACKGROUND SYSTEM (Seamless, unified full-page depth)
   ========================================================================== */
export const GlobalPageBackground = () => {
  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
      {/* Deep Rich Cosmic Void Canvas */}
      <div className="absolute inset-0 bg-[#05050A]" />

      {/* Global Precision Cyber Matrix Grid */}
      <div className="absolute inset-0 bg-global-grid opacity-60 [mask-image:radial-gradient(ellipse_90%_90%_at_50%_45%,black_40%,transparent_100%)]" />

      {/* Micro-Dot Matrix Layer */}
      <div className="absolute inset-0 bg-dot-matrix opacity-15 [mask-image:radial-gradient(ellipse_80%_80%_at_50%_35%,black_30%,transparent_90%)]" />

      {/* Unified Brand Nebulas (Consistent Electric Violet & Cyber Cyan Theme Across Entire Scroll) */}
      
      {/* 1. Upper Violet Glow (Hero & Overview) */}
      <div className="absolute -top-32 -left-32 w-[600px] sm:w-[900px] h-[600px] sm:h-[900px] rounded-full bg-gradient-to-br from-accent-primary/20 via-violet-700/10 to-transparent blur-[160px] opacity-70 will-change-transform pointer-events-none" />

      {/* 2. Upper Right Cyan Radiance (Who Can Participate) */}
      <div className="absolute top-[20%] -right-36 w-[550px] sm:w-[800px] h-[550px] sm:h-[800px] rounded-full bg-gradient-to-bl from-accent-secondary/15 via-cyan-500/10 to-transparent blur-[160px] opacity-60 will-change-transform pointer-events-none" />

      {/* 3. Mid Stream Violet-Cyan Core (Prizes Podium) */}
      <div className="absolute top-[42%] left-1/2 -translate-x-1/2 w-[650px] sm:w-[950px] h-[500px] sm:h-[700px] rounded-full bg-gradient-to-r from-accent-primary/10 via-cyan-400/8 to-accent-secondary/10 blur-[170px] opacity-55 will-change-transform pointer-events-none" />

      {/* 4. Lower Left Violet Nebula (Timeline & Journey) */}
      <div className="absolute top-[64%] -left-36 w-[600px] sm:w-[850px] h-[600px] sm:h-[850px] rounded-full bg-gradient-to-tr from-accent-primary/15 via-violet-600/10 to-transparent blur-[160px] opacity-60 will-change-transform pointer-events-none" />

      {/* 5. Lower Right Cyan Stream (FAQs & About Organizers) */}
      <div className="absolute top-[82%] -right-32 w-[550px] sm:w-[800px] h-[550px] sm:h-[800px] rounded-full bg-gradient-to-tl from-accent-secondary/15 via-cyan-500/10 to-transparent blur-[160px] opacity-60 will-change-transform pointer-events-none" />

      {/* 6. Footer Base Dual Horizon */}
      <div className="absolute -bottom-36 left-1/2 -translate-x-1/2 w-[700px] sm:w-[1000px] h-[500px] sm:h-[700px] rounded-full bg-gradient-to-t from-accent-primary/10 via-accent-secondary/10 to-transparent blur-[180px] opacity-50 will-change-transform pointer-events-none" />

      {/* Full-Screen Radial Contrast Scrim */}
      <div className="absolute inset-0 bg-radial-scrim opacity-60" />
    </div>
  );
};

/* ==========================================================================
   AMBIENT GLOW BLOB (Slow, GPU-accelerated drift, no fast pulsing)
   ========================================================================== */
export const AmbientGlow = () => {
  const shouldReduceMotion = useReducedMotion();
  if (shouldReduceMotion) return null;

  return (
    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[340px] sm:w-[580px] lg:w-[720px] h-[340px] sm:h-[580px] lg:h-[720px] pointer-events-none z-10 opacity-75">
      <div className="w-full h-full rounded-full bg-gradient-to-tr from-accent-primary/30 via-violet-500/20 to-accent-secondary/25 blur-[100px] sm:blur-[140px] animate-glow-drift will-change-transform" />
    </div>
  );
};
