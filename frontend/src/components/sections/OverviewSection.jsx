import React from 'react';
import { SectionReveal } from '../common';

export const OverviewSection = () => {
  const cards = [
    {
      id: 'prize',
      label: 'Prize Pool',
      value: '₹1.50 Lakh',
    },
    {
      id: 'duration',
      label: 'Duration',
      value: '24 Hours',
    },
    {
      id: 'teamsize',
      label: 'Team Size',
      value: '1 to 6 Members',
    },
    {
      id: 'rounds',
      label: 'Rounds',
      value: '2 Rounds',
    },
  ];

  return (
    <section id="overview" className="relative py-24 sm:py-32 px-4 sm:px-6 lg:px-8 border-t border-text-primary/10 bg-transparent overflow-hidden">
      
      <div className="max-w-7xl mx-auto relative z-10">
        
        {/* Two-Column Overview Layout (Balanced Heights) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          
          {/* LEFT SIDE: 4 Clean Minimal Stat Cards (No Graphics/Icons) */}
          <div className="lg:col-span-6 order-2 lg:order-1">
            <SectionReveal delay={0.1}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                {cards.map((card) => (
                  <div
                    key={card.id}
                    className="rounded-2xl bg-bg-base/70 border border-text-primary/10 hover:border-accent-secondary/50 p-6 sm:p-7 backdrop-blur-xl transition-all duration-300 hover:shadow-[0_0_20px_color-mix(in_srgb,var(--color-accent-secondary)_12%,transparent)] flex flex-col justify-center"
                  >
                    <span className="font-mono text-xs sm:text-sm uppercase tracking-wider text-text-secondary font-medium block">
                      {card.label}
                    </span>
                    <span className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-text-primary tracking-tight mt-2 block">
                      {card.value}
                    </span>
                  </div>
                ))}
              </div>
            </SectionReveal>
          </div>

          {/* RIGHT SIDE: Highlighted Title & Concise Balanced Story */}
          <div className="lg:col-span-6 order-1 lg:order-2 flex flex-col justify-center">
            <SectionReveal delay={0.15}>
              
              {/* Overview Heading */}
              <div className="mb-6">
                <h2 className="font-sans text-3xl sm:text-5xl font-bold tracking-tight text-text-primary uppercase">
                  OVERVIEW
                </h2>
              </div>

              {/* Condensed Details — Sized to Match Card Grid Height */}
              <div className="space-y-4 text-text-secondary font-sans text-base sm:text-lg leading-relaxed text-justify">
                <p className="text-justify">
                  The EXXAT × GCET Hackathon 2027 brings together aspiring engineers, coders, and innovators from across India for a 24-hour innovation sprint. Jointly organized by EXXAT, a health sciences education technology leader, and G H Patel College of Engineering & Technology (GCET), a premier constituent college of The Charutar Vidya Mandal (CVM) University, it offers students a platform to turn ideas into impactful solutions.
                </p>

                <p className="text-justify">
                  Challenge yourself with real-world industry problems, collaborate with talented peers, and learn from industry professionals. Shortlisted teams will compete at the on-site Grand Finale at GCET, Vallabh Vidyanagar, for cash prizes, recognition, and internship opportunities.Bring your ideas, challenge your limits, and turn your innovation into impact!
                </p>
              </div>

            </SectionReveal>
          </div>

        </div>

      </div>
    </section>
  );
};
