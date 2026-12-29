import React from 'react';
import AdminOverlay from './AdminOverlay';

export default function TaskDialog({
  title, description, confirm, danger, dismiss, submit, busy, disabled,
  error, children, noValidate = false,
}) {
  return (
    <AdminOverlay dashboard label={title} dismiss={() => !busy && dismiss()}>
      <div className="rounded-2xl border text-sm text-neutral-300 [overflow-wrap:anywhere]">
        <form noValidate={noValidate} onSubmit={event => {
          event.preventDefault();
          if (!busy && !disabled) submit(event);
        }}>
          <header className="px-5 sm:px-8 pt-6 sm:pt-8">
            <h2 data-dialog-title tabIndex={-1} className="outline-none text-white font-semibold text-2xl leading-tight tracking-tight text-balance">{title}</h2>
            <p className="leading-relaxed mt-3">{description}</p>
          </header>
          <fieldset disabled={busy} className="min-w-0 px-5 sm:px-8 space-y-4 mt-5 mb-6 empty:hidden">
            {children}
          </fieldset>
          {error && <p className="px-5 sm:px-8 mb-5 text-red-400" role="alert">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 px-5 sm:px-8 py-4 mt-6">
            <button type="button" className="text-neutral-300 hover:text-white hover:underline cursor-pointer" disabled={busy} onClick={dismiss}>Cancel</button>
            <button type="submit" disabled={disabled || busy}
              className={'admin-primary ' + (danger ? 'bg-red-700 hover:bg-red-800' : 'portal-primary')}>
              {busy ? 'Saving…' : confirm}
            </button>
          </div>
        </form>
      </div>
    </AdminOverlay>
  );
}
