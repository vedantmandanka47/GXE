import React from 'react';
import { SectionReveal } from '../common';
import { ArrowRight } from 'lucide-react';

export const OrganizingTeamSection = () => {
  const handleNavigateToTeam = (e) => {
    // Allow default browser behavior for modifier keys or non-primary clicks
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    window.history.pushState({}, '', '/organizing-team');
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const committees = [
    'Leadership & Patrons',
    'Advisory Committee',
    'Faculty Coordinators',
    'Student Core Team',
  ];

  return (
    <section
      id="organizing-team-section"
      className="relative py-24 sm:py-28 lg:py-32 px-4 sm:px-6 lg:px-8 border-t border-text-primary/10 bg-transparent overflow-hidden scroll-mt-20 sm:scroll-mt-24"
    >
      {/* Brand Ambient Glow Blob */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-5xl h-56 bg-gradient-to-r from-accent-primary/10 via-accent-secondary/10 to-accent-primary/10 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-7xl mx-auto relative z-10">
        {/* Section Header */}
        <SectionReveal>
          <div className="flex flex-col items-center text-center mb-10 sm:mb-12">
            <h2 className="font-sans text-3xl sm:text-5xl font-bold tracking-tight text-text-primary uppercase">
              ORGANIZING TEAM
            </h2>
            <div className="w-24 h-[2px] rounded-full bg-gradient-to-r from-accent-primary via-accent-secondary to-accent-primary mx-auto mt-4" />
          </div>
        </SectionReveal>

        {/* Featured Card */}
        <SectionReveal delay={0.1}>
          <div className="relative rounded-3xl p-8 sm:p-12 lg:p-14 bg-bg-base/70 border border-text-primary/10 backdrop-blur-xl transition-all duration-300 hover:border-text-primary/20 hover:shadow-[0_8px_32px_color-mix(in_srgb,var(--color-bg-base)_60%,transparent)] group overflow-hidden max-w-4xl mx-auto text-center">
            {/* Subtle Corner Sheen on Hover */}
            <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-accent-primary/15 via-accent-secondary/10 to-transparent rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

            <div className="relative z-10 flex flex-col items-center space-y-6">
              <p className="font-sans text-base sm:text-lg md:text-xl text-text-secondary leading-relaxed max-w-2xl font-normal">
The EXXAT × GCET Hackathon 2027 brings together visionary university leadership, esteemed industry partners, dedicated faculty coordinators, and passionate student leaders, united to foster innovation, strengthen academia–industry collaboration, and empower the next generation of technology innovators.
              </p>

              {/* Call to Action Button */}
              <div className="pt-4">
                <a
                  href="/organizing-team"
                  onClick={handleNavigateToTeam}
                  className="inline-flex items-center justify-center space-x-2.5 px-8 py-4 text-sm sm:text-base font-mono font-semibold tracking-wider uppercase text-text-primary bg-accent-primary rounded-xl shadow-[0_0_30px_color-mix(in_srgb,var(--color-accent-primary)_35%,transparent)] hover:bgaccent-primary hover:shadow-[0_0_40px_color-mix(in_srgb,var(--color-accent-primary)_65%,transparent)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-150 group/btn cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-secondary focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base"
                >
                  <span>Meet the Organizing Team</span>
                  <ArrowRight className="w-4 h-4 text-accent-secondary group-hover/btn:text-text-primary group-hover/btn:translate-x-1.5 transition-all duration-150" />
                </a>
              </div>
            </div>
          </div>
        </SectionReveal>
      </div>
    </section>
  );
};
