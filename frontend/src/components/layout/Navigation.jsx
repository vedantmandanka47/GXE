import React, { useState, useEffect, useRef } from 'react';
import { Menu, X, ChevronRight, LayoutDashboard, Users, LogOut, LogIn, ShieldCheck, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../common';

export const Navigation = () => {
  const { user, role, signOut } = useAuth();
  const [isScrolled, setIsScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const menu = useRef(null);
  const trigger = useRef(null);
  const [activeSection, setActiveSection] = useState('');
  const item = 'flex items-center min-h-12 w-full font-medium text-base text-neutral-100 hover:text-accent-secondary aria-current:text-accent-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-secondary';

  function closeMenu() {
    menu.current?.close();
    setMobileMenuOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function cycleFocus(event) {
    if (event.key !== 'Tab') return;
    const controls = event.currentTarget.querySelectorAll('a, button');
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey ? event.target === first : event.target === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const dialog = menu.current;
    const desktop = window.matchMedia('(min-width: 64rem)');
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    dialog.showModal();
    const resize = new ResizeObserver(() => {
      if (dialog.contains(document.activeElement)) {
        document.activeElement.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
    });
    resize.observe(dialog);
    desktop.addEventListener('change', closeMenu);
    window.addEventListener('popstate', closeMenu);
    return () => {
      resize.disconnect();
      dialog.close();
      document.documentElement.style.overflow = overflow;
      desktop.removeEventListener('change', closeMenu);
      window.removeEventListener('popstate', closeMenu);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    let rAF = null;

    const handleScroll = () => {
      if (rAF) return;
      rAF = requestAnimationFrame(() => {
        rAF = null;
        const currentY = window.scrollY;
        setIsScrolled(currentY > 80);

        const docEl = document.documentElement;
        const totalHeight = docEl.scrollHeight - docEl.clientHeight;
        if (totalHeight > 0) {
          setScrollProgress(currentY / totalHeight);
        } else {
          setScrollProgress(0);
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rAF) cancelAnimationFrame(rAF);
    };
  }, []);

  const navLinks = [
    { label: 'OVERVIEW', href: '#overview' },
    { label: 'WHO CAN PARTICIPATE', href: '#eligibility' },
    { label: 'PRIZES', href: '#prizes' },
    { label: 'TIMELINE', href: '#timeline' },
    { label: 'JOURNEY', href: '#journey' },
    { label: 'FAQS', href: '#faqs' },
    { label: 'ABOUT', href: '#about' },
    { label: 'ORGANIZING TEAM', href: '#organizing-team-section' },
  ];

  const navigateTo = (path) => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleNavLinkClick = (e, href) => {
    // Allow default browser behavior for modifier keys or non-primary clicks
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }

    if (href.startsWith('#')) {
      e.preventDefault();
      const targetId = href.slice(1);
      const currentPath = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';

      if (currentPath === '/') {
        const element = document.getElementById(targetId);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth' });
          window.history.pushState(null, '', href);
        }
      } else {
        // Cross-route navigation to landing page section
        window.history.pushState(null, '', `/${href}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigateTo('/');
  };

  const currentPath = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const isPublicRoot = currentPath === '/';

  return (
    <header className="fixed top-0 left-0 right-0 z-50">
      {/* Scroll Progress Bar */}
      <div
        className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-accent-primary via-violet-400 to-accent-secondary origin-left z-50 transition-transform duration-75 ease-out"
        style={{ transform: `scaleX(${scrollProgress})` }}
      />

      {/* Main Nav Bar (150-200ms snappy transition) */}
      <nav
        className={`w-full transition-all duration-200 ease-out ${
          isScrolled
            ? 'bg-bg-base/90 backdrop-blur-xl border-b border-border-subtle shadow-[0_8px_32px_rgba(0,0,0,0.7)] py-3'
            : 'bg-transparent border-b border-transparent py-5'
        }`}
      >
        <div className="w-full px-3 sm:px-6 lg:px-8 xl:px-10 flex items-center justify-between">
          
          {/* Logo Lockup: GCET, Exxat and CVM University Logos */}
          <div className="flex items-center space-x-3 sm:space-x-4 shrink-0">
            <BrandLogo />
          </div>

          {/* Center Navigation Links (Desktop) */}
          <div className="hidden lg:flex items-center space-x-2 xl:space-x-5 2xl:space-x-6">
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={isPublicRoot ? link.href : `/${link.href}`}
                onClick={(e) => handleNavLinkClick(e, link.href)}
                className="font-mono text-xs xl:text-sm text-text-secondary hover:text-white transition-colors duration-150 tracking-normal xl:tracking-wide relative py-1 group whitespace-nowrap font-medium cursor-pointer"
              >
                <span>{link.label}</span>
                <span className="absolute bottom-0 left-0 w-0 h-[2px] bg-accent-secondary group-hover:w-full transition-all duration-200 ease-out" />
              </a>
            ))}
          </div>

          {/* Right Actions */}
          <div className="flex items-center space-x-2 sm:space-x-3 shrink-0 max-lg:[&>a[href='/superadmin']]:hidden max-lg:[&>a[href='/admin']]:hidden max-sm:[&>a[href='/dashboard']]:hidden">
            {!isPublicRoot && user ? (
              <>
                {role === 'SUPER_ADMIN' && (
                  <a
                    href="/superadmin"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo('/superadmin');
                    }}
                    className="hidden sm:inline-flex items-center justify-center space-x-1.5 px-3 py-2 text-xs font-mono font-medium tracking-wider uppercase text-purple-300 bg-purple-500/10 border border-purple-500/30 hover:border-purple-400 hover:text-white rounded-md transition-all duration-150 cursor-pointer shadow-sm"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-purple-400" />
                    <span>SUPER ADMIN</span>
                  </a>
                )}

                {(role === 'ADMIN' || role === 'SUPER_ADMIN') && (
                  <a
                    href="/admin"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo('/admin');
                    }}
                    className="hidden sm:inline-flex items-center justify-center space-x-1.5 px-3 py-2 text-xs font-mono font-medium tracking-wider uppercase text-accent-secondary bg-accent-secondary/10 border border-accent-secondary/30 hover:border-accent-secondary hover:text-white rounded-md transition-all duration-150 cursor-pointer shadow-sm"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-accent-secondary" />
                    <span>ADMIN</span>
                  </a>
                )}

                <a
                  href="/dashboard"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo('/dashboard');
                  }}
                  className="hidden sm:inline-flex items-center justify-center space-x-1.5 px-3 py-2 text-xs font-mono font-medium tracking-wider uppercase text-neutral-200 bg-surface-2 border border-accent-secondary/40 hover:border-accent-secondary hover:text-white rounded-md transition-all duration-150 cursor-pointer shadow-sm"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 text-accent-secondary" />
                  <span>DASHBOARD</span>
                </a>

                <a
                  href="/team"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo('/team');
                  }}
                  className="hidden sm:inline-flex items-center justify-center space-x-1.5 px-3 py-2 text-xs font-mono font-medium tracking-wider uppercase text-neutral-200 bg-surface-2 border border-white/15 hover:border-accent-primary/60 hover:text-white rounded-md transition-all duration-150 cursor-pointer shadow-sm"
                >
                  <Users className="w-3.5 h-3.5 text-accent-primary" />
                  <span>TEAM</span>
                </a>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center justify-center space-x-1 px-2.5 py-2 text-xs font-mono font-medium tracking-wider uppercase text-neutral-400 hover:text-red-400 bg-surface-1 hover:bg-surface-2 border border-white/10 hover:border-red-500/30 rounded-md transition-all duration-150 cursor-pointer"
                  title="Logout"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">LOGOUT</span>
                </button>
              </>
            ) : (
              <>
                {isPublicRoot && user ? (
                  <a
                    href="/dashboard"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo('/dashboard');
                    }}
                    className="inline-flex items-center justify-center space-x-1.5 px-2.5 py-1.5 sm:px-4 sm:py-2.5 text-xs font-mono font-medium tracking-wider uppercase text-neutral-200 bg-surface-2 border border-accent-secondary/40 hover:border-accent-secondary hover:text-white rounded-md transition-all duration-150 cursor-pointer shadow-sm"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-accent-secondary" />
                    <span>PERSONAL DASHBOARD</span>
                  </a>
                ) : (
                  <a
                    href="/login"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo('/login');
                    }}
                    className="inline-flex items-center justify-center space-x-1.5 px-2.5 py-1.5 sm:px-4 sm:py-2.5 text-xs font-mono font-medium tracking-wider uppercase text-neutral-200 bg-surface-2 border border-white/15 hover:border-accent-secondary/60 hover:text-white rounded-md transition-all duration-150 cursor-pointer shadow-sm"
                  >
                    <LogIn className="w-3.5 h-3.5 text-accent-secondary" />
                    <span>LOGIN</span>
                  </a>
                )}

                {!user && (
                  <a
                    href="/register"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo('/register');
                    }}
                    className="relative hidden sm:inline-flex items-center justify-center px-4 py-2 sm:px-5 sm:py-2.5 text-xs font-mono font-medium tracking-wider uppercase text-white bg-accent-primary rounded-md shadow-[0_0_20px_rgba(139,92,246,0.35)] hover:bg-violet-600 hover:shadow-[0_0_25px_rgba(139,92,246,0.55)] active:scale-[0.98] transition-all duration-150 cursor-pointer"
                  >
                    <span>REGISTER</span>
                    <ChevronRight className="w-3.5 h-3.5 ml-1 stroke-[2.5]" />
                  </a>
                )}
              </>
            )}

            {/* Mobile Hamburger Toggle (<1024px) */}
            <button
              ref={trigger}
              aria-haspopup="dialog"
              onClick={() => {
                const current = navLinks.find(({ href }) => {
                  const rect = document.getElementById(href.slice(1))?.getBoundingClientRect();
                  return rect && rect.top <= 100 && rect.bottom > 100;
                });
                setActiveSection(current?.href || '');
                setMobileMenuOpen(true);
              }}
              className="lg:hidden size-11 grid place-items-center rounded-lg text-white bg-surface-1 border border-border-subtle focus-visible:outline-accent-secondary"
              aria-label="Toggle Navigation Menu"
              aria-expanded={mobileMenuOpen}
            >
              <Menu aria-hidden="true" className="size-5" />
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <dialog ref={menu} aria-label="Site navigation" id="mobile-navigation" onKeyDown={cycleFocus}
            onCancel={event => { event.preventDefault(); closeMenu(); }}
            onClick={event => { if (event.target === event.currentTarget) closeMenu(); }}
            className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-md bg-bg-base text-white backdrop:bg-black/70">
            <div className="h-full flex flex-col px-6 sm:px-8 pt-[env(safe-area-inset-top)]">
              <div className="flex justify-between items-center gap-3 py-4 border-b border-white/15">
                <span aria-current="page" className="text-2xl font-semibold tracking-tight">
                  {isPublicRoot ? 'Home' : 'Organizing team'}
                </span>
                <button type="button" onClick={closeMenu}
                  className="inline-flex items-center gap-2 min-h-11 text-sm text-neutral-200 hover:text-white">
                  Close <X aria-hidden="true" className="size-5" />
                </button>
              </div>
              <div onFocus={e => e.target.scrollIntoView({ block: 'nearest', behavior: 'instant' })}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[calc(1rem+env(safe-area-inset-bottom))]">
                <section aria-labelledby="event-links" className="py-4">
                  <h2 id="event-links" className="text-neutral-400 text-sm mb-1">Hackathon</h2>
                  {!isPublicRoot && <a className={item} href="/">Home</a>}
                  {navLinks.map(link => (
                    <a key={link.href} className={item} href={isPublicRoot ? link.href : `/${link.href}`}
                      aria-current={activeSection === link.href ? 'location' : undefined}
                      onClick={event => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                        closeMenu();
                        if (!isPublicRoot) {
                          handleNavLinkClick(event, link.href);
                          return;
                        }
                        event.preventDefault();
                        const target = document.getElementById(link.href.slice(1));
                        if (!target) return;
                        target.tabIndex = -1;
                        target.focus({ preventScroll: true });
                        target.scrollIntoView({ behavior: 'auto' });
                        window.history.pushState(null, '', link.href);
                      }}>
                      {!isPublicRoot && link.href === '#organizing-team-section' ? 'Organizing team overview' :
                        link.label === 'FAQS' ? 'FAQs' : link.label.charAt(0) + link.label.slice(1).toLowerCase()}
                    </a>
                  ))}
                </section>
                <section aria-labelledby="account-links" className="border-t border-white/15 pt-4">
                  <h2 id="account-links" className="text-neutral-400 text-sm mb-1">Account</h2>
                  {!isPublicRoot && user ? (
                    <>
                      {role === 'SUPER_ADMIN' && <a className={item} href="/superadmin">Super admin</a>}
                      {(role === 'ADMIN' || role === 'SUPER_ADMIN') && <a className={item} href="/admin">Admin</a>}
                      <a className={item} href="/dashboard"><span className="lowercase first-letter:uppercase block">DASHBOARD</span></a>
                      <a className={item} href="/team"><span className="lowercase first-letter:uppercase block">TEAM</span></a>
                      <button className={item} type="button" onClick={() => { closeMenu(); handleLogout(); }}>Log out</button>
                    </>
                  ) : isPublicRoot && user ? (
                    <a className={item} href="/dashboard">Personal dashboard</a>
                  ) : (
                    <>
                      <a className={item} href="/register">Register</a>
                      <a className={item} href="/login">Log in</a>
                    </>
                  )}
                </section>
              </div>
            </div>
          </dialog>
        )}
      </nav>
    </header>
  );
};
