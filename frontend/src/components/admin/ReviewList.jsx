import { useState } from 'react';

export function Loading({ children }) {
  return <div role="status" className="py-6 text-neutral-300">{children}
    <div aria-hidden="true" className="team-loading-track mt-4 h-0.5 overflow-hidden bg-white/10"><div className="w-1/3 h-full bg-accent-secondary" /></div>
  </div>;
}

export function usePage(rows, filters, enabled = true) {
  const key = JSON.stringify(filters);
  const [position, setPosition] = useState({ key, page: 1 });
  if (!enabled || rows.length <= 10) return [rows, null];
  const pages = Math.ceil(rows.length / 10);
  const page = position.key === key ? Math.min(position.page, pages) : 1;
  function change(event, next) {
    event.currentTarget.parentElement.previousElementSibling?.scrollIntoView({ block: 'start' });
    setPosition({ key, page: next });
  }
  return [rows.slice((page - 1) * 10, page * 10), (
    <div className="flex justify-between items-center py-2">
      <button type="button" className="admin-link" disabled={page === 1} onClick={e => change(e, page - 1)}>Previous</button>
      <span role="status">Page {page} of {pages}</span>
      <button type="button" className="admin-link" disabled={page === pages} onClick={e => change(e, page + 1)}>Next</button>
    </div>
  )];
}
