import { eventName } from './EventFooter';
import React from 'react';
import { Mail } from 'lucide-react';

const connectLink = 'inline-flex size-12 items-center justify-center rounded-xl bg-surface-2 text-white hover:bg-accent-secondary hover:text-bg-base focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-secondary motion-safe:transition-colors';

export const Footer = () => {
  return (
    <footer id="footer" className="relative border-t border-white/10 bg-surface-1/30 backdrop-blur-md text-text-primary pt-16 pb-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">

        {/* Main 3-Column Footer Grid with Vertically Balanced Height */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-8 items-center pb-14 border-b border-border-subtle">

          <nav aria-labelledby="connect-title" className="md:col-span-3 text-center md:text-left">
            <h2 id="connect-title" className="text-xl font-semibold tracking-tight text-white">Connect with us</h2>
            <div className="mt-4 flex justify-center gap-3 md:justify-start md:gap-2 lg:gap-3">
              <a className={connectLink} aria-label="GCET on LinkedIn" title="LinkedIn"
                href="https://www.linkedin.com/school/g-h-patel-college-of-engineering-&-technology/"
                target="_blank" rel="noopener noreferrer">
                <svg aria-hidden="true" className="size-6" viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="4.5" cy="4.5" r="2.3" />
                  <path d="M2.5 9h4v13h-4zM9.5 9h3.9v1.8a4.5 4.5 0 0 1 4.1-2.1c3.6 0 4.7 2.3 4.7 6V22h-4v-6.7c0-1.6-.1-3.2-2.2-3.2s-2.5 1.6-2.5 3.2V22h-4z" />
                </svg>
              </a>
              <a className={connectLink} aria-label="GCET on Instagram" title="Instagram"
                href="https://www.instagram.com/gcet_official/" target="_blank" rel="noopener noreferrer">
                <svg aria-hidden="true" className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="2" y="2" width="20" height="20" rx="6" />
                  <circle cx="12" cy="12" r="4.5" />
                  <circle cx="18" cy="6" r="1.25" fill="currentColor" stroke="none" />
                </svg>
              </a>
              <a className={connectLink} aria-label="Email the hackathon organizers" title="Email"
                href="mailto:hackathon2027@gcet.ac.in">
                <Mail aria-hidden="true" className="size-6" />
              </a>
            </div>
          </nav>

          {/* MIDDLE CENTER: Functional EXXAT x GCET Center */}
          <div className="md:col-span-5 flex flex-col justify-center items-center text-center px-4 py-2 space-y-3">

            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white uppercase leading-tight">
              <span className="block">
                EXXAT <span className="text-accent-secondary">×</span> GCET
              </span>
              <span className="block">
                HACKATHON 2027
              </span>
            </h2>

          </div>

          <section aria-labelledby="contact-title" className="md:col-span-4 w-full md:max-w-sm md:justify-self-end">
            <h2 id="contact-title" className="text-3xl font-semibold tracking-tight text-white">Contact us</h2>
            <address className="not-italic">
              <a className="inline-flex items-center min-h-11 text-accent-secondary underline underline-offset-4 hover:text-white"
                href="mailto:hackathon2027@gcet.ac.in">hackathon2027@gcet.ac.in</a>
              {[
                ['Vedant Mandanka', '+91 9099904030'],
                ['Meet Desai', '+91 8160711609'],
              ].map(([name, phone]) => (
                <div key={phone} className="flex flex-wrap items-center justify-between gap-x-3 border-t border-white/15 py-3">
                  <div>
                    <h3 className="font-semibold text-white">{name}</h3>
                    <p className="text-sm text-neutral-400">Student Coordinator</p>
                  </div>
                  <a className="inline-flex items-center min-h-11 font-medium tabular-nums text-accent-secondary hover:underline underline-offset-4"
                    href={'tel:' + phone.replaceAll(' ', '')} aria-label={'Call ' + name + ' ' + phone}>{phone}</a>
                </div>
              ))}
            </address>
          </section>

        </div>

        {/* Bottom Tier: Centered Copyright */}
        <div className="pt-8 text-center text-xs sm:text-sm font-mono text-neutral-400">
          {window.location.pathname.toLowerCase().replace(/\/+$/, '') === '/organizing-team'
            ? <>&copy; 2026–2027 Exxat × GCET Hackathon. All rights reserved.</>
            : eventName}
        </div>

      </div>
    </footer>
  );
};
