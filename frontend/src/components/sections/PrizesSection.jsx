import React from 'react';
import { SectionReveal } from '../common';
import { Trophy, Medal, Award } from 'lucide-react';

export const PrizesSection = () => {
  return (
    <section id="prizes" className="relative py-24 sm:py-28 lg:py-32 px-4 sm:px-6 lg:px-8 border-t border-text-primary/10 bg-transparent overflow-hidden">

      {/* Ambient Glows */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 sm:w-[600px] h-96 bg-amber-400/5 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-6xl mx-auto relative z-10">

        {/* Section Header */}
        <SectionReveal>
          <div className="flex flex-col items-center text-center mb-16 sm:mb-20">
            <h2 className="font-sans text-3xl sm:text-5xl font-bold tracking-tight text-text-primary uppercase">
              PRIZES &amp; REWARDS
            </h2>
          </div>
        </SectionReveal>

        {/* Podium Layout:
            - 1st Place: Middle Top (Elevated)
            - 1st Runner Up: Left
            - 2nd Runner Up: Right
        */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 max-w-5xl mx-auto items-start">

          {/* 1st Runner Up (Left) */}
          <SectionReveal delay={0.1} className="order-2 md:order-1 md:mt-10">
            <div className="px-6 py-8 sm:px-7 sm:py-10 rounded-2xl bg-surface-1/90 border borderaccent-secondary/40 shadow-[0_0_35px_color-mix(in_srgb,var(--color-accent-secondary)_12%,transparent)] text-center relative group hover:borderaccent-secondary/70 transition-all duration-300 flex flex-col justify-between min-h-[280px]">
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent viaaccent-secondary to-transparent rounded-t-2xl" />

              <div>
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bgaccent-secondary/10 border borderaccent-secondary/30 textaccent-secondary mb-5 mx-auto group-hover:scale-110 transition-transform duration-300">
                  <Medal className="w-7 h-7 stroke-[2]" />
                </div>

                <h3 className="font-sans text-sm sm:text-base font-bold tracking-widest textaccent-secondary uppercase">
                  1st Runner Up
                </h3>
              </div>

              <div className="flex items-baseline justify-center font-sans font-bold text-text-primary tracking-tight mt-6 whitespace-nowrap">
                <span className="text-2xl sm:text-3xl font-extrabold text-text-secondary mr-1.5">₹</span>
                <span className="text-3xl sm:text-4xl lg:text-[42px] font-mono leading-none">45,000</span>
              </div>
            </div>
          </SectionReveal>

          {/* 1st Place (Middle - Elevated Podium Center) */}
          <SectionReveal delay={0.05} className="order-1 md:order-2 md:mt-0">
            <div className="px-6 py-10 sm:px-8 sm:py-12 rounded-2xl bg-gradient-to-b from-surface-2 to-surface-1 border-2 border-amber-400/70 shadow-[0_0_50px_rgba(251,191,36,0.25)] text-center relative group hover:border-amber-400 transition-all duration-300 md:-translate-y-4 flex flex-col justify-between min-h-[320px]">
              <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 rounded-t-2xl" />
              <div className="absolute -top-16 -right-16 w-36 h-36 bg-amber-400/15 rounded-full blur-2xl pointer-events-none" />

              <div>
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 mb-5 mx-auto shadow-[0_0_20px_rgba(251,191,36,0.3)] group-hover:scale-110 transition-transform duration-300">
                  <Trophy className="w-8 h-8 stroke-[2]" />
                </div>

                <h3 className="font-sans text-base sm:text-lg font-extrabold tracking-widest text-amber-300 uppercase">
                  1st Place Winner
                </h3>
              </div>

              <div className="flex items-baseline justify-center font-sans font-black tracking-tight mt-6 whitespace-nowrap">
                <span className="text-2xl sm:text-3xl font-extrabold text-amber-300 mr-1.5">₹</span>
                <span className="text-4xl sm:text-5xl lg:text-[52px] font-mono leading-none text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-400 drop-shadow-[0_0_15px_rgba(251,191,36,0.35)]">
                  75,000
                </span>
              </div>
            </div>
          </SectionReveal>

          {/* 2nd Runner Up (Right) */}
          <SectionReveal delay={0.15} className="order-3 md:order-3 md:mt-10">
            <div className="px-6 py-8 sm:px-7 sm:py-10 rounded-2xl bg-surface-1/90 border border-border-subtle shadow-[0_0_25px_color-mix(in_srgb,var(--color-bg-base)_40%,transparent)] text-center relative group hover:border-amber-600/50 transition-all duration-300 flex flex-col justify-between min-h-[280px]">
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-amber-600/60 to-transparent rounded-t-2xl" />

              <div>
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-amber-600/10 border border-amber-600/30 text-amber-500 mb-5 mx-auto group-hover:scale-110 transition-transform duration-300">
                  <Award className="w-7 h-7 stroke-[2]" />
                </div>

                <h3 className="font-sans text-sm sm:text-base font-bold tracking-widest text-amber-500 uppercase">
                  2nd Runner Up
                </h3>
              </div>

              <div className="flex items-baseline justify-center font-sans font-bold text-text-primary tracking-tight mt-6 whitespace-nowrap">
                <span className="text-2xl sm:text-3xl font-extrabold text-text-secondary mr-1.5">₹</span>
                <span className="text-3xl sm:text-4xl lg:text-[42px] font-mono leading-none">25,000</span>
              </div>
            </div>
          </SectionReveal>

        </div>

      </div>
    </section>
  );
};
