import { useEffect, useRef } from 'react';
import './BackToTop.css';
import { ArrowUp } from 'lucide-react';

// Keep the button in the right gutter. Where the gutter is narrow, lift it
// just enough to clear the actual lines of text, images and controls.
function clearance(button) {
  const { left, width } = button.getBoundingClientRect();
  const bottom = window.innerHeight - parseFloat(getComputedStyle(button).bottom);
  const occupied = [];
  const range = document.createRange();

  function collect(node) {
    if (node === button || node.hidden) return;
    const rect = node.getBoundingClientRect();
    if (rect.right <= left || rect.bottom < 0 || rect.top > bottom) return;
    if (node.matches('a, button, input, select, textarea, summary, img, [role="button"], [contenteditable="true"]')) {
      occupied.push(rect);
      return;
    }
    for (const child of node.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) collect(child);
      else if (child.nodeType === Node.TEXT_NODE && child.textContent.trim()) {
        range.selectNodeContents(child);
        for (const line of range.getClientRects()) {
          if (line.right > left) occupied.push(line);
        }
      }
    }
  }

  collect(document.body);
  let edge = bottom;
  for (const rect of occupied.sort((a, b) => b.bottom - a.bottom)) {
    if (rect.top < edge + 4 && rect.bottom > edge - width - 4) edge = rect.top - 4;
  }
  return bottom - edge;
}

export default function BackToTop() {
  const ref = useRef(null);
  useEffect(() => {
    const button = ref.current;
    const hero = document.getElementById('hero');
    let frame;
    let settled;
    function update() {
      frame = null;
      const pastStart = hero ? hero.getBoundingClientRect().bottom <= 0 : window.scrollY >= window.innerHeight;
      button.hidden = !pastStart;
      if (pastStart) button.style.transform = 'translateY(-' + clearance(button) + 'px)';
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
      // Section reveals can finish after the last scroll event.
      clearTimeout(settled);
      settled = setTimeout(update, 950);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    if (hero) observer.observe(hero);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();
    return () => {
      observer.disconnect();
      clearTimeout(settled);
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  function returnToTop() {
    const first = document.querySelector('header a[href="/"], header a, main h1');
    if (first) {
      if (first.matches('h1')) first.tabIndex = -1;
      first.focus({ preventScroll: true });
    }
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  return (
    <button ref={ref} hidden type="button" aria-label="Back to top" title="Back to top" onClick={returnToTop}
      className="fixed z-40 right-[calc(0.5rem+env(safe-area-inset-right))] sm:right-[calc(1rem+env(safe-area-inset-right))] size-11 sm:size-12 rounded-full border border-neutral-500 bg-surface-1 text-accent-secondary cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-secondary"
      style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
      <ArrowUp className="mx-auto size-5" aria-hidden="true" />
    </button>
  );
}
