import { useRef } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';

export function AccountCard({ children }) {
  return (
    <div className="rounded-3xl bg-neutral-950/80 border border-white/10 shadow-[0_10px_40px_rgba(0,0,0,0.6)] backdrop-blur-xl p-6 sm:p-9 relative overflow-hidden">
      <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-accent-primary via-accent-secondary to-accent-primary" />
      {children}
    </div>
  );
}

// A second submit event can arrive before React disables the button.
export function AccountForm({ onSubmit, children }) {
  const pending = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    try {
      await onSubmit(event.currentTarget);
    } finally {
      pending.current = false;
    }
  }

  return <form onSubmit={submit} className="space-y-4" noValidate>{children}</form>;
}

export function FieldError({ id, children }) {
  return (
    <span id={id} role="alert" className="block text-xs font-medium text-red-400">
      {children}
    </span>
  );
}

export function AccountInput({ label, type = 'email', multiline = false, visible, onToggle, passwordLabel = 'password', ...props }) {
  const invalid = props['aria-invalid'];
  const Control = multiline ? 'textarea' : 'input';
  const showRequired = props.required !== false || props['aria-required'] === 'true';
  return (
    <div className="relative">
      <Control
        placeholder=" "
        required
        {...props}
        type={multiline ? undefined : onToggle ? (visible ? 'text' : 'password') : type}
        className={`peer w-full ${multiline ? 'min-h-28' : 'h-16'} pl-4 pt-6 pb-1 rounded-xl border text-white font-normal text-base focus:outline-none transition-all duration-150 ${onToggle ? 'pr-11' : 'pr-4'} ${
          invalid ? 'border-red-500/80 bg-red-500/5' : 'bg-surface-1 border-neutral-500 focus:border-accent-secondary/60 focus:bg-surface-2'
        }`}
      />
      <label
        htmlFor={props.id}
        className="absolute left-4 top-2 text-xs text-neutral-300 peer-focus:text-accent-secondary peer-[:placeholder-shown:not(:focus):not(:autofill)]:top-1/2 peer-[:placeholder-shown:not(:focus):not(:autofill)]:-translate-y-1/2 peer-[:placeholder-shown:not(:focus):not(:autofill)]:text-base"
      >
        {label} {showRequired && <span aria-hidden="true" className="text-red-400">*</span>}
      </label>
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={`${visible ? 'Hide' : 'Show'} ${passwordLabel}`}
          aria-pressed={visible}
          className="absolute right-0 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center text-neutral-400 hover:text-white focus-visible:outline-accent-secondary cursor-pointer"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      )}
    </div>
  );
}

export function AccountSelect({ label, children, ...props }) {
  return (
    <div className="relative min-w-0">
      <select {...props} className="peer h-16 w-full rounded-xl border border-neutral-500 bg-surface-1 pl-3 pt-5 text-base text-white focus:bg-surface-2">
        {children}
      </select>
      <label htmlFor={props.id} className="pointer-events-none absolute left-4 top-2 text-xs text-neutral-300 peer-focus:text-accent-secondary">
        {label} {props.required && <span aria-hidden="true" className="text-red-400">*</span>}
      </label>
    </div>
  );
}

export function AccountSubmit({ loading, pendingLabel, children, hoverGlow = true }) {
  return (
    <button
      type="submit"
      disabled={loading}
      aria-busy={loading}
      className={`group min-h-11 w-full inline-flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl portal-primary text-white font-mono font-bold text-xs uppercase tracking-wider transition-all duration-150 shadow-[0_0_25px_rgba(139,92,246,0.45)] cursor-pointer disabled:cursor-wait ${
        hoverGlow ? 'hover:shadow-[0_0_35px_rgba(139,92,246,0.7)]' : ''
      }`}
    >
      {loading ? (
        <>
          <span aria-hidden="true" className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          <span role="status">{pendingLabel}</span>
        </>
      ) : children}
    </button>
  );
}

export function AccountError({ children, ...props }) {
  return (
    <div role="alert" {...props} className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 font-mono text-xs flex items-center space-x-2">
      <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
      <span>{children}</span>
    </div>
  );
}

export function AccountSuccess({ title, message, children }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="text-center py-6 space-y-4"
    >
      <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/40 shadow-[0_0_25px_rgba(52,211,153,0.3)]">
        <CheckCircle2 className="w-7 h-7 stroke-[2.5]" />
      </div>
      <h3 className="font-sans text-xl font-bold text-white uppercase">{title}</h3>
      <p role="status" className="break-words font-sans text-xs text-neutral-300 leading-relaxed max-w-sm mx-auto">{message}</p>
      <div className="pt-4 flex justify-center">{children}</div>
    </motion.div>
  );
}
