import React from 'react';
import { SectionReveal } from '../common';
import { ArrowUpRight, ShieldCheck, Building2, Terminal, GraduationCap } from 'lucide-react';

export const AboutSection = () => {
  const organizations = [
    {
      id: 'exxat',
      name: 'Exxat',
      subtitle: 'Premier Health Sciences Education Technology Leader',
      logo: '/assets/logos/Exxat-transparent.png',
      logoAlt: 'Exxat Logo',
      description:
        'Exxat is a health sciences education technology company founded in 2011, providing comprehensive education management solutions for health sciences programs. From a single-client product, it has grown into an integrated platform supporting over 1,000 educational programs.\n\nExxat streamlines clinical placements, accreditation, compliance, student management, and experiential learning, helping institutions simplify workflows, enhance collaboration, and make data-driven decisions. Through innovative, user-focused technology, Exxat empowers institutions to improve operational efficiency, enrich student experiences, and advance health sciences education.',
      link: 'https://www.exxat.com',
      linkText: 'Learn more about Exxat',
      glow: 'fromsuccess/10 to-transparent',
      icon: ShieldCheck,
    },
    {
      id: 'cvmu',
      name: 'The Charutar Vidya Mandal (CVM) University',
      subtitle: 'Leading State Private University in Vallabh Vidyanagar',
      logo: '/assets/logos/CVMU-transparent.png',
      logoAlt: 'CVM University Logo',
      description:
        'The Charutar Vidya Mandal (CVM) University, Vallabh Vidyanagar, Gujarat, is a leading university with a rich legacy dating back to 1945, managed and sponsored by one of Gujarat’s oldest trusts, Charutar Vidya Mandal, inspired by Sardar Vallabhbhai Patel’s vision. Established under Gujarat Act No. 8 of 2009, the university is authorized by the University Grants Commission (UGC) to award degrees under Section 22 of the UGC Act, 1956.\n\nSpread across 650+ acres, CVM University offers modern infrastructure, global collaborations, and an innovation-driven environment. Recognized with top ratings by GSIRF, it promotes interdisciplinary learning, community engagement, and student-centric growth, nurturing future leaders, innovators, and global citizens.',
      link: 'https://www.cvmu.edu.in',
      linkText: 'Learn more about CVM University',
      glow: 'fromaccent-secondary/10 to-transparent',
      icon: GraduationCap,
    },
    {
      id: 'gcet',
      name: 'G H Patel College of Engineering & Technology (GCET)',
      subtitle: 'Premier Self-Financed Engineering Institute Established in 1996',
      logo: '/assets/logos/GCET-transparent.png',
      logoAlt: 'GCET Logo',
      description:
        'G H Patel College of Engineering & Technology (GCET) is one of Gujarat’s premier self-financed engineering institutes, established by Charutar Vidya Mandal Trust in 1996 to provide quality technical education and holistic development. Initially affiliated with Sardar Patel University and later Gujarat Technological University, GCET is now a constituent college of The Charutar Vidya Mandal (CVM) University.\n\nStarting with two undergraduate programs, Chemical Engineering and Information Technology, GCET now offers eleven undergraduate and six postgraduate programs. It pioneered undergraduate engineering programs in Information Technology and Mechatronics in India. Five undergraduate programs are NBA-accredited until June 2028. With experienced faculty, modern infrastructure, quality education, strong industry connections, and excellent placement opportunities, GCET remains a preferred destination for engineering education in Gujarat.',
      link: 'https://www.gcet.ac.in',
      linkText: 'Learn more about GCET',
      glow: 'from-accent-secondary/10 to-transparent',
      icon: Building2,
    },
  ];

  return (
    <section id="about" className="relative py-24 sm:py-28 lg:py-32 px-4 sm:px-6 lg:px-8 border-t border-text-primary/10 bg-transparent overflow-hidden">

      {/* Brand Ambient Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-6xl h-56 bg-gradient-to-r from-accent-primary/10 via-accent-secondary/10 to-accent-primary/10 rounded-full blur-[130px] pointer-events-none" />

      <div className="max-w-7xl mx-auto relative z-10">

        {/* Section Header */}
        <SectionReveal>
          <div className="flex flex-col items-center text-center mb-16 sm:mb-20">
            <h2 className="font-sans text-3xl sm:text-5xl font-bold tracking-tight text-text-primary uppercase">
              ABOUT THE ORGANIZERS & PARTNERS
            </h2>
          </div>
        </SectionReveal>

        {/* Three Vertical Stacked Bands */}
        <div className="space-y-6 sm:space-y-8">
          {organizations.map((org, idx) => {
            const IconComponent = org.icon;

            return (
              <SectionReveal key={org.id} delay={idx * 0.08}>
                <div
                  className={`relative rounded-3xl p-6 sm:p-8 lg:p-10 bg-bg-base/70 border border-text-primary/10 backdrop-blur-xl transition-all duration-300 hover:border-text-primary/20 hover:shadow-[0_8px_32px_color-mix(in_srgb,var(--color-bg-base)_60%,transparent)] group overflow-hidden`}
                >
                  {/* Subtle Corner Ambient Sheen on Hover */}
                  <div
                    className={`absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl ${org.glow} rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none`}
                  />

                  <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8 lg:gap-12">

                    {/* Left: Prominent Official Logo Lockup */}
                    <div className="shrink-0 flex items-center justify-center">
                      <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-2xl bg-text-primary flex items-center justify-center shadow-lg group-hover:scale-105 transition-all duration-300">
                        <img
                          src={org.logo}
                          alt={org.logoAlt}
                          className="max-h-full max-w-full object-contain"
                          loading="lazy"
                        />
                      </div>
                    </div>

                    {/* Middle: Name, Subtitle & Full Description */}
                    <div className="flex-1 space-y-3">
                      <div>
                        <h3 className="font-sans text-xl sm:text-2xl font-bold text-text-primary tracking-tight group-hover:text-accent-secondary transition-colors duration-200">
                          {org.name}
                        </h3>
                        {org.subtitle && (
                          <p className="font-mono text-xs sm:text-sm text-accent-secondary/90 font-medium mt-1">
                            {org.subtitle}
                          </p>
                        )}
                      </div>

                      <p className="font-sans text-sm sm:text-base text-text-secondary leading-relaxed font-normal whitespace-pre-line text-justify">
                        {org.description}
                      </p>
                    </div>

                    {/* Right: Learn More Button */}
                    <div className="pt-2 lg:pt-0 shrink-0">
                      <a
                        href={org.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-2 px-6 py-3.5 rounded-xl bg-surface-1/90 border border-text-primary/15 hover:border-accent-secondary hover:bg-surface-2 text-xs sm:text-sm font-mono font-medium text-text-primary transition-all duration-200 group/btn shadow-md hover:shadow-[0_0_20px_color-mix(in_srgb,var(--color-accent-secondary)_25%,transparent)]"
                      >
                        <span>Learn more</span>
                        <ArrowUpRight className="w-4 h-4 text-accent-secondary group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5 transition-transform duration-150" />
                      </a>
                    </div>

                  </div>
                </div>
              </SectionReveal>
            );
          })}
        </div>

      </div>
    </section>
  );
};
