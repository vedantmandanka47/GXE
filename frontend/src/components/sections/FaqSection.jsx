import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SectionReveal } from '../common';
import { Plus, Minus, HelpCircle, Mail } from 'lucide-react';

export const FaqSection = () => {
  const [openIndex, setOpenIndex] = useState(0);

  const faqs = [
    {
      q: 'Is there any registration fee for participating in Exxat X GCET Hackathon?',
      a: 'No, registration is completely free for all eligible student participants.',
    },
    {
      q: 'Who is eligible to participate?',
      a: 'Only 3rd-year students, 4th-year students, and recent graduates who passed out within 1 year are eligible to apply.',
    },
    {
      q: 'What opportunities are available with Exxat?',
      a: 'Outstanding participants and top-performing teams will be considered for internship and placement opportunities with Exxat.',
    },
    {
      q: 'How are participants selected for the final round?',
      a: 'Selection in the Virtual Round is jointly evaluated by our organizing committee and Exxat based on abstract quality, innovation, and technical approach.',
    },
    {
      q: 'Is this an offline or online hackathon?',
      a: 'The Virtual Round is held online via our custom portal, while the final round is an offline (in-person) 24-hour event hosted at GCET campus.',
    },
    {
      q: 'Can I participate as an individual (solo)?',
      a: 'Yes, individual entries are fully permitted. You can participate on your own or in a collaborative team of up to 6 members (1 to 6 members).',
    },
    {
      q: 'What should I bring to the venue for the final round?',
      a: 'Bring your laptop, chargers, Aadhar Card (for identification), student/graduate ID proof, and personal essentials.',
    },
  ];

  return (
    <section id="faqs" className="relative py-24 sm:py-28 lg:py-32 px-4 sm:px-6 lg:px-8 border-t border-text-primary/10 bg-transparent overflow-hidden">
      
      {/* Brand Ambient Glow Background */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-5xl h-64 bg-gradient-to-r from-accent-primary/10 via-accent-secondary/10 to-accent-primary/10 rounded-full blur-[130px] pointer-events-none" />

      <div className="max-w-4xl mx-auto relative z-10">
        
        {/* Section Header */}
        <SectionReveal>
          <div className="flex flex-col items-center text-center mb-16 sm:mb-20">
            <h2 className="font-sans text-3xl sm:text-5xl font-bold tracking-tight text-text-primary uppercase">
              FREQUENTLY ASKED QUESTIONS
            </h2>
          </div>
        </SectionReveal>

        {/* Accordion List */}
        <div className="space-y-3.5">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <SectionReveal key={faq.q} delay={idx * 0.04}>
                <div
                  className={`rounded-2xl transition-all duration-200 border overflow-hidden ${
                    isOpen
                      ? 'bg-surface-1/80 border-accent-secondary/40 shadow-[0_4px_25px_color-mix(in_srgb,var(--color-accent-secondary)_8%,transparent)]'
                      : 'bg-bg-base/50 border-text-primary/10 hover:border-text-primary/20 hover:bg-surface-1/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="w-full px-6 py-5 sm:py-6 flex items-center justify-between text-left focus:outline-none group"
                    aria-expanded={isOpen}
                  >
                    <span className="font-sans text-sm sm:text-base md:text-lg font-semibold text-text-primary pr-4 flex items-center">
                      <span className="font-mono text-xs sm:text-sm text-accent-secondary mr-3 shrink-0 font-bold">
                        0{idx + 1}.
                      </span>
                      <span className="group-hover:text-accent-secondary transition-colors duration-150">
                        {faq.q}
                      </span>
                    </span>
                    <div
                      className={`p-2 rounded-xl shrink-0 transition-all duration-200 ${
                        isOpen
                          ? 'bg-accent-secondary/20 text-accent-secondary rotate-180'
                          : 'bg-surface-2 text-text-secondary group-hover:text-text-primary group-hover:bg-surface-3'
                      }`}
                    >
                      {isOpen ? (
                        <Minus className="w-4 h-4" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key="content"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: 'easeInOut' }}
                      >
                        <div className="px-6 pb-6 pt-2 text-sm sm:text-base font-sans text-text-secondary leading-relaxed border-t border-text-primary/5 text-justify">
                          <div className="pl-7 text-justify">
                            {faq.a}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </SectionReveal>
            );
          })}
        </div>

        {/* Secretariat Support Callout */}
        <SectionReveal delay={0.25}>
          <div className="mt-14 p-6 sm:p-8 rounded-2xl bg-bg-base/60 border border-text-primary/10 backdrop-blur-xl flex flex-col sm:flex-row items-center justify-between gap-6 shadow-[0_10px_30px_color-mix(in_srgb,var(--color-bg-base)_50%,transparent)]">
            <div className="flex items-center space-x-4 text-left">
              <div className="w-12 h-12 rounded-xl bg-accent-primary/15 border border-accent-primary/30 flex items-center justify-center text-accent-primary shrink-0">
                <HelpCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-sans text-sm sm:text-base font-bold text-text-primary tracking-wide">
                  Still have questions?
                </h3>
              </div>
            </div>

            <a
              href="#footer"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('footer')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-3 rounded-xl bg-surface-1 border border-text-primary/15 hover:border-accent-secondary hover:bg-surface-2 text-xs font-mono text-text-primary transition-all duration-150 shrink-0 group cursor-pointer"
            >
              <Mail className="w-4 h-4 mr-2 text-accent-secondary group-hover:scale-110 transition-transform" />
              <span>Contact Secretariat</span>
            </a>
          </div>
        </SectionReveal>

      </div>
    </section>
  );
};
