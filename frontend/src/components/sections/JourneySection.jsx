import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SectionReveal } from '../common';
import {
  ChevronDown,
  Calendar
} from 'lucide-react';

export const JourneySection = () => {
  // All steps start in closed state
  const [activeStep, setActiveStep] = useState(null);

  const steps = [
    {
      id: '01',
      title: 'Registration',
      tagline: 'You can register solo and form or join a team later.',
      date: 'Oct 2, 2026 – Jan 15, 2027',
      details: 'Round 1 registration is 100% free. Sign up with your university credentials. Solo applicants can join the official team matchmaking lounge on Discord to find complementary teammates across frontend, backend, AI, and hardware.',
    },
    {
      id: '02',
      title: 'Team formation',
      tagline: 'Form a team of up to a maximum of 6 members by January 15. If your team is shortlisted for the finale, all members will travel to GCET Anand.',
      date: 'By Jan 15, 2027 (11:59 PM)',
      details: 'Assemble a balanced squad of up to a maximum of 6 engineers. We strongly encourage interdisciplinary collaboration across Computer Engineering, IT, AI, and Electronics branches. Inter-college teams across India are fully permitted.',
    },
    {
      id: '03',
      title: 'Build & submit',
      tagline: 'Build a working prototype & system architecture that addresses your chosen problem statement, and submit it before January 18.',
      date: 'Jan 15 – Jan 18, 2027',
      details: 'Submit your technical solution abstract (PDF), high-level architectural flowchart, database schema preview, proposed technology stack, and public GitHub repository link through the online portal before the deadline.',
    },
    {
      id: '04',
      title: 'Evaluation',
      tagline: 'Every submission is reviewed and scored against the judging criteria below by Exxat software architects and GCET faculty.',
      date: 'Jan 19 – Jan 21, 2027',
      details: 'A dual-panel committee of Exxat senior engineering directors and GCET senior faculty rigorously evaluates each submission against innovation (35%), engineering feasibility (35%), and code quality (30%) to shortlist the Top 30 finalist teams.',
    },
    {
      id: '05',
      title: 'Grand Finale',
      tagline: 'Shortlisted teams are announced on January 22 and invited to demo live at GCET Anand on January 30–31, in front of Exxat leaders and industry experts.',
      date: 'Jan 30 – 31, 2027 (24 Hours)',
      details: 'Finalist teams gather on-site at the historic GCET Campus in Vallabh Vidyanagar for an electric 24-hour sprint with midnight mentoring, code freeze, and live jury pitching for the ₹1,50,000+ prize pool and Exxat PPO interviews.',
    },
  ];

  const toggleStep = (idx) => {
    setActiveStep(prev => prev === idx ? null : idx);
  };

  return (
    <section id="journey" className="relative py-28 sm:py-36 px-4 sm:px-6 lg:px-8 border-t border-text-primary/10 bg-transparent overflow-hidden">

      {/* Background Brand Ambience (Violet & Cyan Palette) */}
      <div className="absolute top-1/4 left-0 w-96 h-96 bg-accent-secondary/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-0 w-96 h-96 bg-accent-primary/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto relative z-10">

        {/* Main Two-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">

          {/* LEFT COLUMN: Clean Title */}
          <div className="lg:col-span-4 flex flex-col justify-start h-full lg:sticky lg:top-32">
            <SectionReveal>
              <h2 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-text-primary leading-[1.08]">
                Your roadmap <br />
                <span className="bg-gradient-to-r from-accent-primary viaaccent-primary to-accent-secondary bg-clip-text text-transparent">
                  to GCET Anand
                </span>
              </h2>
            </SectionReveal>
          </div>

          {/* RIGHT COLUMN: The Vertical Progression Track */}
          <div className="lg:col-span-8">
            <SectionReveal delay={0.15}>
              <div className="relative rounded-3xl bg-bg-base/60 border border-text-primary/5 p-6 sm:p-9 backdrop-blur-xl">

                {/* Vertical Rail Line (Violet-to-Cyan Data Track) */}
                <div className="absolute top-10 sm:top-14 bottom-10 sm:bottom-14 left-10 sm:left-13 w-1 sm:w-1.5 rounded-full bg-gradient-to-b from-accent-primary/40 via-accent-secondary/30 to-accent-primary/40 border border-text-primary/5 z-0" />

                {/* Steps List */}
                <div className="space-y-6 sm:space-y-8 relative z-10">
                  {steps.map((step, idx) => {
                    const isSelected = activeStep === idx;

                    return (
                      <div
                        key={step.id}
                        onClick={() => toggleStep(idx)}
                        className={`group flex items-start space-x-5 sm:space-x-7 cursor-pointer p-3 sm:p-4 -mx-3 sm:-mx-4 rounded-2xl transition-all duration-200 ${isSelected ? 'bg-surface-1/90 border border-accent-primary/30' : 'hover:bg-surface-1/50 border border-transparent'
                          }`}
                      >
                        {/* Unique Diamond/Hex-Prism Node */}
                        <div className="shrink-0 relative pt-1">
                          <div className={`relative flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-lg transform rotate-45 transition-all duration-300 ${isSelected
                              ? 'bg-surface-2 border-2 border-accent-secondary shadow-[0_0_20px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)] scale-110'
                              : 'bg-surface-1 border border-accent-primary/40 group-hover:border-accent-secondary/60'
                            }`}>

                            {/* Inner Radiant Core in Brand Violet-Cyan */}
                            <div className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-sm bg-gradient-to-tr from-accent-primary viaaccent-primary to-accent-secondary transition-transform duration-300 ${isSelected ? 'scale-110 shadow-[0_0_12px_color-mix(in_srgb,var(--color-accent-secondary)_90%,transparent)]' : 'opacity-70 group-hover:opacity-100'
                              }`} />

                          </div>
                        </div>

                        {/* Step Content */}
                        <div className="flex-1 pb-1">

                          {/* Step Header: Title & Interactive Expand/Collapse Button */}
                          <div className="flex items-center justify-between gap-3">
                            <h3 className={`font-sans text-lg sm:text-xl font-bold tracking-tight transition-colors duration-200 ${isSelected ? 'text-text-primary' : 'text-text-primary group-hover:text-accent-secondary'
                              }`}>
                              {step.title}
                            </h3>

                            {/* UX Interactive Indicator: Button showing Clickability */}
                            <div className={`shrink-0 flex items-center space-x-1.5 px-2.5 py-1 rounded-md text-xs font-mono transition-all duration-300 ${isSelected
                                ? 'bg-accent-primary/20 text-accent-secondary border border-accent-primary/40'
                                : 'bg-surface-2 text-text-secondary border border-border-subtle group-hover:text-text-primary group-hover:border-accent-secondary/40'
                              }`}>
                              <span className="text-xs uppercase font-semibold hidden sm:inline">
                                {isSelected ? 'Close' : 'Details'}
                              </span>
                              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-300 ${isSelected ? 'rotate-180 text-accent-secondary' : ''}`} />
                            </div>
                          </div>

                          {/* Step Tagline / Description */}
                          <p className="font-sans text-sm sm:text-base text-text-secondary mt-1.5 leading-relaxed text-justify">
                            {step.tagline}
                          </p>

                          {/* Interactive Deep-Dive Accordion (Dates only show up after clicking) */}
                          <AnimatePresence>
                            {isSelected && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.22, ease: "easeOut" }}
                                className="overflow-hidden mt-3 pt-3 border-t border-border-subtle/60 space-y-3"
                              >
                                <p className="font-sans text-xs sm:text-sm text-text-secondary leading-relaxed text-justify">
                                  {step.details}
                                </p>

                                {/* Date displayed ONLY after clicking */}
                                <div className="flex items-center space-x-2 pt-1 text-xs sm:text-sm font-mono text-accent-secondary font-medium">
                                  <Calendar className="w-3.5 h-3.5 text-accent-secondary shrink-0 opacity-90" />
                                  <span>{step.date}</span>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>

                        </div>

                      </div>
                    );
                  })}
                </div>

              </div>
            </SectionReveal>
          </div>

        </div>

      </div>
    </section>
  );
};
