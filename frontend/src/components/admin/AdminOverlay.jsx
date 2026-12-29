import React, { useEffect, useRef } from 'react';

export default function AdminOverlay({ dashboard, label, dismiss, className, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!dashboard) return;
    const dialog = ref.current;
    const trigger = document.activeElement;
    const heading = dialog.querySelector('[data-dialog-title]');
    dialog.showModal();
    heading?.focus();
    return () => {
      dialog.close();
      if (heading && trigger?.isConnected) trigger.focus();
    };
  }, [dashboard]);

  if (!dashboard) return <div className={className}>{children}</div>;
  return (
    <dialog className="admin-modal" aria-label={label} ref={ref}
      onCancel={event => { event.preventDefault(); dismiss(); }}>
      {children}
    </dialog>
  );
}
