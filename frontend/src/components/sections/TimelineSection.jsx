import React from 'react';
import { SectionReveal } from '../common';

const stages = [
  {
    title: 'Registration',
    date: 'Oct 2, 2026 – Jan 15, 2027',
    description: 'Register, then create a team or join one with a team code.',
  },
  {
    title: 'Virtual round',
    date: 'Jan 18, 2027 · 9:00 AM – 5:00 PM',
    description: 'Choose a problem, build your solution and submit your GitHub repository and demo video.',
  },
  {
    title: 'Evaluation and results',
    date: 'Jan 19–21, 2027',
    description: 'Evaluators review the projects. The organizers announce the selected teams on January 22.',
  },
  {
    title: 'Final round',
    date: 'Jan 30–31, 2027 · 24 hours',
    description: 'Finalists meet at GCET to choose a problem, build a project and submit their code and demo.',
  },
];

export const TimelineSection = () => (
  <section id="timeline" aria-labelledby="timeline-title" className="relative py-20 sm:py-24 px-5 sm:px-8 border-t border-white/10">
    <div className="max-w-5xl mx-auto">
      <SectionReveal>
        <h2 id="timeline-title" className="text-3xl sm:text-5xl font-bold tracking-tight text-white mb-10">
          Key dates &amp; timeline
        </h2>
        <ol className="border-b border-white/15">
          {stages.map((stage, index) => (
            <li key={stage.title} className="grid grid-cols-[2rem_1fr] sm:grid-cols-[3rem_2fr_3fr] gap-x-3 sm:gap-x-6 gap-y-3 py-6 sm:py-8 border-t border-white/15">
              <span aria-hidden="true" className="font-mono text-sm text-neutral-400 mt-1">0{index + 1}</span>
              <div>
                <h3 className="font-semibold text-xl sm:text-2xl tracking-tight text-white">{stage.title}</h3>
                <p className="mt-1 text-sm text-accent-secondary">{stage.date}</p>
              </div>
              <p className="col-start-2 sm:col-start-3 text-neutral-300 leading-relaxed">{stage.description}</p>
            </li>
          ))}
        </ol>
      </SectionReveal>
    </div>
  </section>
);
