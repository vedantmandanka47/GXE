import React from 'react';

/**
 * Shared Brand Logo Lockup
 * Displays: GCET logo × EXXAT logo × CVM University logo
 * Navigates to the main landing page ('/') on click.
 */
/**
 * Shared separator between partner logos.
 */
const LogoSeparator = () => (
  <span
    className="shrink-0 text-accent-secondary text-base sm:text-lg font-medium leading-none select-none"
    aria-hidden="true"
  >
    ×
  </span>
);

export const BrandLogo = ({ className = '', onClick }) => {
  const handleClick = (e) => {
    if (onClick) {
      onClick(e);
      return;
    }

    // Allow default browser behavior for modifier keys or non-primary clicks
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }

    e.preventDefault();

    const currentPath = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
    if (currentPath !== '/') {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <a
      href="/"
      onClick={handleClick}
      aria-label="GCET × EXXAT Hackathon 2027 - Return to Home"
      className={`shrink-0 inline-flex items-center group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-secondary focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base rounded-xl transition-all duration-200 ${className}`}
    >
      <div className="shrink-0 flex items-center space-x-1.5 sm:space-x-2">
        {/* GCET Logo */}
        <div className="shrink-0 flex items-center justify-center bg-white border border-border-subtle/80 rounded-lg p-1 group-hover:border-accent-primary/50 transition-colors duration-200 shadow-sm">
          <img
            src="/assets/logos/GCET-transparent.png"
            alt="GCET Logo"
            className="h-7 sm:h-8 w-auto object-contain shrink-0"
            loading="eager"
          />
        </div>

        {/* Separator 1 */}
        <LogoSeparator />

        {/* Exxat Logo */}
        <div className="shrink-0 flex items-center justify-center bg-white border border-border-subtle/80 rounded-lg p-1 group-hover:border-accent-primary/50 transition-colors duration-200 shadow-sm">
          <img
            src="/assets/logos/Exxat-transparent.png"
            alt="Exxat Logo"
            className="h-7 sm:h-8 w-auto object-contain shrink-0"
            loading="eager"
          />
        </div>

        {/* Separator 2 */}
        <LogoSeparator />

        {/* CVM University Logo */}
        <div className="shrink-0 flex items-center justify-center bg-white border border-border-subtle/80 rounded-lg p-1 group-hover:border-accent-primary/50 transition-colors duration-200 shadow-sm">
          <img
            src="/assets/logos/CVMU-transparent.png"
            alt="CVM University Logo"
            className="h-7 sm:h-8 w-auto object-contain shrink-0"
            loading="eager"
          />
        </div>
      </div>
    </a>
  );
};

export default BrandLogo;
