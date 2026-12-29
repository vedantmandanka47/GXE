import React, { useEffect, useState } from 'react';

// Reuse this layout for personal, admin and super admin when those pages are approved.
// Supply only destinations available to the signed-in role. Keep the compact mobile navigation.
export function DashboardLayout({ links, current, compact = false, children }) {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const sync = () => setHash(window.location.hash);
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  const selected = links.some(([href]) => href === hash) ? hash : current;
  const destinations = links.map(([href, label]) => (
    <a key={href} href={href} aria-current={selected === href ? 'page' : undefined}
      className={'inline-flex min-h-11 items-center border-b-2 lg:border-b-0 lg:border-l-2 lg:pl-4 ' +
        (selected === href ? 'border-accent-secondary font-semibold text-white' : 'border-transparent text-neutral-300 hover:text-white hover:underline')}>
      {label}
    </a>
  ));
  return (
    <div className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-5 sm:px-8 lg:grid lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-10 xl:gap-14">
      <aside className="border-b lg:border-b-0 lg:border-r border-white/10 lg:pr-6">
        <nav aria-label="Dashboard" className="lg:sticky lg:top-6 flex flex-wrap gap-x-5 lg:flex-col py-2 lg:py-10 text-sm">
          {compact && <details className="lg:hidden w-full">
            <summary>Dashboard menu</summary>
            <div className="grid grid-cols-2 gap-x-4 pb-2">{destinations}</div>
          </details>}
          {compact ? <div className="hidden lg:flex flex-col">{destinations}</div> : destinations}
        </nav>
      </aside>
      <div className="min-w-0 py-5 sm:py-10 [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}
