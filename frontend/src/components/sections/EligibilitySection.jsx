import React from 'react';
import { SectionReveal } from '../common';
import { GraduationCap, Globe, Users } from 'lucide-react';

export const EligibilitySection = () => {
  return (
    <section id="eligibility" className="relative py-24 sm:py-28 lg:py-32 px-4 sm:px-6 lg:px-8 border-t border-text-primary/10 bg-transparent overflow-hidden">
      
      {/* Background Brand Ambience (Violet & Cyan Palette) */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-accent-primary/5 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-accent-secondary/5 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-7xl mx-auto relative z-10">
        
        {/* Section Header */}
        <SectionReveal>
          <div className="flex flex-col items-center text-center mb-16 sm:mb-20">
            <h2 className="font-sans text-3xl sm:text-5xl font-bold tracking-tight text-text-primary uppercase">
              WHO CAN PARTICIPATE
            </h2>
          </div>
        </SectionReveal>

        {/* 3-Card Grid Matching Website Design System */}
        <SectionReveal delay={0.15}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 items-stretch">
            
            {/* CARD 1 — Eligible Profiles */}
            <div className="group relative rounded-3xl bg-bg-base/70 border border-text-primary/10 hover:border-accent-secondary/50 p-7 sm:p-9 backdrop-blur-xl transition-all duration-300 hover:shadow-[0_0_30px_color-mix(in_srgb,var(--color-accent-secondary)_12%,transparent)] flex flex-col justify-between overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-accent-secondary/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

              <div>
                {/* Icon Badge */}
                <div className="w-12 h-12 rounded-2xl bg-surface-2 border border-text-primary/10 flex items-center justify-center text-accent-secondary group-hover:border-accent-secondary/50 group-hover:shadow-[0_0_18px_color-mix(in_srgb,var(--color-accent-secondary)_30%,transparent)] transition-all duration-300 mb-6">
                  <GraduationCap className="w-6 h-6 stroke-[1.8]" />
                </div>

                {/* Heading */}
                <h3 className="font-sans text-xl sm:text-2xl font-bold text-text-primary tracking-tight mb-5">
                  Eligible Profiles
                </h3>

                {/* Bullet List */}
                <ul className="space-y-4">
                  <li className="flex items-start text-sm sm:text-base text-text-secondary leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-secondary mt-2.5 mr-3 shrink-0 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)]" />
                    <span>Undergraduate and postgraduate students pursuing engineering and technology programs.</span>
                  </li>
                  <li className="flex items-start text-sm sm:text-base text-text-secondary leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-secondary mt-2.5 mr-3 shrink-0 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)]" />
                    <span>Students pursuing BCA, B.Sc. IT, MCA, and other relevant undergraduate or postgraduate programs are also eligible.</span>
                  </li>
                  <li className="flex items-start text-sm sm:text-base text-text-secondary leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-secondary mt-2.5 mr-3 shrink-0 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)]" />
                    <span>Recent graduates with an interest in software development, emerging technologies, and innovation, subject to the hackathon&apos;s eligibility rules.</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* CARD 2 — Eligibility Requirements */}
            <div className="group relative rounded-3xl bg-bg-base/70 border border-text-primary/10 hover:border-accent-secondary/50 p-7 sm:p-9 backdrop-blur-xl transition-all duration-300 hover:shadow-[0_0_30px_color-mix(in_srgb,var(--color-accent-secondary)_12%,transparent)] flex flex-col justify-between overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-accent-secondary/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

              <div>
                {/* Icon Badge */}
                <div className="w-12 h-12 rounded-2xl bg-surface-2 border border-text-primary/10 flex items-center justify-center text-accent-secondary group-hover:border-accent-secondary/50 group-hover:shadow-[0_0_18px_color-mix(in_srgb,var(--color-accent-secondary)_30%,transparent)] transition-all duration-300 mb-6">
                  <Globe className="w-6 h-6 stroke-[1.8]" />
                </div>

                {/* Heading */}
                <h3 className="font-sans text-xl sm:text-2xl font-bold text-text-primary tracking-tight mb-5">
                  Eligibility Requirements
                </h3>

                {/* Bullet List */}
                <ul className="space-y-4">
                  <li className="flex items-start text-sm sm:text-base text-text-secondary leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-secondary mt-2.5 mr-3 shrink-0 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)]" />
                    <span>Open to eligible students and recent graduates/postgraduates from colleges and universities across India.</span>
                  </li>
                  <li className="flex items-start text-sm sm:text-base text-text-secondary leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-secondary mt-2.5 mr-3 shrink-0 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)]" />
                    <span>Participants must possess a valid college ID or graduation/postgraduation certificate for verification.</span>
                  </li>
                  <li className="flex items-start text-sm sm:text-base text-text-secondary leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-secondary mt-2.5 mr-3 shrink-0 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)]" />
                    <span>Participants should have an interest in coding, technology, innovation, and solving real-world problems.</span>
                  </li>
                  <li className="flex items-start text-sm sm:text-base text-text-secondary leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-secondary mt-2.5 mr-3 shrink-0 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)]" />
                    <span>All participants must adhere to the hackathon guidelines, code of conduct, and submission deadlines.</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* CARD 3 — Team Participation */}
            <div className="group relative rounded-3xl bg-bg-base/70 border border-text-primary/10 hover:border-accent-secondary/50 p-7 sm:p-9 backdrop-blur-xl transition-all duration-300 hover:shadow-[0_0_30px_color-mix(in_srgb,var(--color-accent-secondary)_12%,transparent)] flex flex-col justify-between overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-accent-secondary/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

              <div>
                {/* Icon Badge */}
                <div className="w-12 h-12 rounded-2xl bg-surface-2 border border-text-primary/10 flex items-center justify-center text-accent-secondary group-hover:border-accent-secondary/50 group-hover:shadow-[0_0_18px_color-mix(in_srgb,var(--color-accent-secondary)_30%,transparent)] transition-all duration-300 mb-6">
                  <Users className="w-6 h-6 stroke-[1.8]" />
                </div>

                {/* Heading */}
                <h3 className="font-sans text-xl sm:text-2xl font-bold text-text-primary tracking-tight mb-5">
                  Team Participation
                </h3>

                {/* Bullet List with Site Brand Highlights */}
                <ul className="space-y-4">
                  <li className="flex items-start text-sm sm:text-base text-text-secondary leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-secondary mt-2.5 mr-3 shrink-0 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)]" />
                    <span>Students may participate individually or form a team of <strong className="font-bold text-accent-secondary">1–6 members</strong>.</span>
                  </li>
                  <li className="flex items-start text-sm sm:text-base text-text-secondary leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-secondary mt-2.5 mr-3 shrink-0 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)]" />
                    <span>Inter-college and interdisciplinary teams are welcome.</span>
                  </li>
                  <li className="flex items-start text-sm sm:text-base text-text-secondary leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-secondary mt-2.5 mr-3 shrink-0 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)]" />
                    <span>Each participant may register with only one team.</span>
                  </li>
                  <li className="flex items-start text-sm sm:text-base text-text-secondary leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-secondary mt-2.5 mr-3 shrink-0 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)]" />
                    <span>Every team must designate a team leader to manage registration, official communication, and project submissions.</span>
                  </li>
                  <li className="flex items-start text-sm sm:text-base text-text-secondary leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-secondary mt-2.5 mr-3 shrink-0 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent-secondary)_70%,transparent)]" />
                    <span>Participation is <strong className="font-bold text-accent-secondary">free of charge</strong>, subject to the official registration terms.</span>
                  </li>
                </ul>
              </div>
            </div>

          </div>
        </SectionReveal>

      </div>
    </section>
  );
};
