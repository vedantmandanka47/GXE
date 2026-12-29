import { Children, useEffect, useRef } from 'react';

export function PolicySection({ title, id, children }) {
  return (
    <section className="space-y-3">
      <h3 id={id} tabIndex={-1} className="scroll-mt-5 text-lg font-semibold leading-snug text-white">
        {title}
      </h3>
      {children}
    </section>
  );
}

export default function PolicyReader({ title, onClose, children }) {
  const body = useRef(null);
  const sections = Children.toArray(children).filter(child => child.type === PolicySection);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dismiss = event => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', dismiss);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', dismiss);
    };
  }, [onClose]);

  function jumpToSection(event) {
    const heading = body.current.querySelectorAll('h3')[Number(event.target.value)];
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
    event.target.value = '';
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/85 sm:p-6" onClick={onClose}>
      <article
        className="flex flex-col w-full h-full sm:h-[88dvh] max-w-3xl bg-neutral-950 sm:rounded-2xl sm:border border-white/15 text-neutral-300 overflow-hidden"
        onClick={event => event.stopPropagation()}
      >
        <header className="shrink-0 border-b border-white/15 px-5 sm:px-10 pt-3 sm:pt-5 pb-3">
          <div className="flex justify-between items-center gap-4">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight leading-tight text-white">{title}</h2>
            <button
              type="button"
              aria-label="Close modal"
              onClick={onClose}
              className="min-h-11 min-w-11 text-sm text-accent-secondary hover:underline cursor-pointer"
            >
              Close
            </button>
          </div>
          <select
            aria-label="Jump to section"
            defaultValue=""
            onChange={jumpToSection}
            className="min-h-11 w-full sm:w-auto max-w-full bg-neutral-950 text-sm text-neutral-200 cursor-pointer"
          >
            <option value="" disabled>Jump to section</option>
            {sections.map(({ props }, index) => (
              <option key={props.title} value={index}>{props.title}</option>
            ))}
          </select>
        </header>
        <div
          ref={body}
          tabIndex={0}
          aria-label={title}
          role="region"
          className="overflow-y-auto overscroll-contain px-5 sm:px-10 py-6 space-y-8 text-[15px] leading-7 [overflow-wrap:anywhere] focus-visible:outline-offset-[-3px]"
        >
          {children}
        </div>
      </article>
    </div>
  );
}
