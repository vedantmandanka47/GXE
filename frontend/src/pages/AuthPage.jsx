import React, { useRef, useState } from 'react';
import { TermsModal } from '../components/modals/TermsModal';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { AccountCard, AccountError, AccountForm, AccountInput, AccountSubmit, AccountSuccess, FieldError } from '../components/common/AccountControls';
import { GlobalPageBackground, BrandLogo } from '../components/common';
import { isNetworkError } from '../lib/accountFeedback';
import { signIn, supabase } from '../lib/supabase';

function LoginNotice() {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  const linkStyle = 'min-h-11 underline text-accent-secondary hover:text-white cursor-pointer';

  function showTerms(privacy = false) {
    setOpen(true);
    dialog.current.showModal();
    requestAnimationFrame(() => {
      const target = dialog.current?.querySelector(privacy ? '#data-usage-privacy' : 'button');
      target?.focus();
      if (privacy) target?.scrollIntoView({ block: 'start' });
    });
  }

  return (
    <div className="text-sm text-neutral-300 mt-2">
      By continuing, you acknowledge our
      <div className="flex flex-wrap items-center justify-center gap-x-1 text-xs sm:text-sm">
        <button type="button" className={linkStyle} onClick={() => showTerms()}>Terms &amp; Conditions</button>
        and
        <button type="button" className={linkStyle} onClick={() => showTerms(true)}>Data Usage &amp; Privacy</button>
      </div>
      <dialog
        ref={dialog}
        aria-label="Hackathon terms and conditions"
        onClose={() => setOpen(false)}
        className="m-0 h-dvh w-full max-h-none max-w-none bg-transparent backdrop:bg-transparent text-left [&_button]:min-w-11 [&_button]:min-h-11"
      >
        {open && <TermsModal isOpen onClose={() => dialog.current?.close()} />}
      </dialog>
    </div>
  );
}

export default function AuthPage({ initialMode = 'login' }) {
  const [mode, setMode] = useState(() =>
    initialMode === 'forgot' || window.location.hash === '#forgot-password' ? 'forgot' : 'login'
  );
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'success' | 'error'
  const [successMessage, setSuccessMessage] = useState('');

  // Login Form State
  const [loginData, setLoginData] = useState({
    identifier: '', // email
    password: '',
  });

  // Forgot Password State
  const [forgotEmail, setForgotEmail] = useState('');

  const [errors, setErrors] = useState({});

  const loading = status === 'loading';

  function switchMode(next) {
    setMode(next);
    setShowPassword(false);
    setErrors({});
    setStatus('idle');
    if (next === 'login' && window.location.hash === '#forgot-password') {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }

  const handleLoginChange = (e) => {
    const { name, value } = e.target;
    setLoginData((prev) => ({
      ...prev,
      [name]: value,
    }));
    if (errors[name] || errors.auth) {
      setErrors((prev) => ({ ...prev, [name]: undefined, auth: undefined }));
    }
  };

  const handleLoginSubmit = async (form) => {
    const emailInput = form.elements.namedItem('identifier');
    const passwordInput = form.elements.namedItem('password');
    const newErrors = {};
    if (!loginData.identifier.trim()) {
      newErrors.identifier = 'Email address is required';
    }
    if (!loginData.password) {
      newErrors.password = 'Password is required';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      (newErrors.identifier ? emailInput : passwordInput).focus();
      return;
    }

    setStatus('loading');
    setErrors({});
    try {
      await signIn({
        email: loginData.identifier.trim(),
        password: loginData.password,
      });

      // Prefetch UserDashboard JS chunk immediately after successful credentials verification
      import('./UserDashboard').catch(() => {});

      setStatus('success');
      setSuccessMessage('You can now open your dashboard.');
    } catch (err) {
      setStatus('error');
      setErrors({ auth: isNetworkError(err)
        ? 'Could not connect. Check your internet connection and try again.'
        : 'Invalid login credentials. Please try again.' });
    }
  };

  const handleForgotSubmit = async (form) => {
    if (!forgotEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forgotEmail.trim())) {
      setErrors({ forgotEmail: 'Enter an email address like name@example.com.' });
      form.elements.namedItem('forgotEmail').focus();
      return;
    }
    setStatus('loading');
    setErrors({});
    try {
      const resetRedirectUrl = `${window.location.origin}/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), {
        redirectTo: resetRedirectUrl,
      });
      if (error) throw error;
      setStatus('success');
      setSuccessMessage(`If an account exists for ${forgotEmail.trim()}, we will send a password reset link.`);
    } catch (err) {
      setStatus('error');
      setErrors({ auth: isNetworkError(err)
        ? 'Could not connect. Check your internet connection and try again.'
        : 'Could not send the reset link. Please try again.' });
    }
  };

  const navigateTo = (path) => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className="keyboard-focus-zone [&_:is(a,button,input)]:scroll-mt-24 min-h-screen bg-bg-base text-text-primary selection:bg-accent-primary/30 selection:text-white flex flex-col justify-between relative overflow-x-hidden">
      
      {/* Global Persistent Background */}
      <GlobalPageBackground />

      {/* Top Header Bar */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-bg-base/90 backdrop-blur-xl border-b border-white/10 py-2.5 sm:py-3">
        <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 flex items-center justify-between">
          
          {/* Top Left: Logo */}
          <BrandLogo className="min-h-11" />

          {/* Top Right: Home / Register */}
          <div className="flex items-center gap-2.5">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/');
              }}
              className="inline-flex min-h-11 items-center justify-center min-w-11 gap-2 px-2 sm:px-3.5 py-2 text-xs font-mono font-medium tracking-wider uppercase text-neutral-300 hover:text-white bg-surface-1 border border-white/10 hover:border-white/20 rounded-md transition-all duration-150 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-neutral-400" />
              <span className="max-[374px]:sr-only">Home</span>
            </a>
            <a
              href="/register"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/register');
              }}
              className="inline-flex min-h-11 items-center gap-1 px-2 sm:px-3.5 py-2 text-xs font-mono font-bold tracking-wider uppercase text-white portal-primary rounded-md transition-all duration-150 shadow-sm cursor-pointer"
            >
              <span>Register</span>
              <ArrowRight className="hidden min-[420px]:block w-3.5 h-3.5" />
            </a>
          </div>

        </div>
      </header>

      {/* Main Authentication Container */}
      <div className="w-full relative z-10 flex-1 flex items-center justify-center pt-28 sm:pt-32 pb-16 px-4 sm:px-6 lg:px-8">
        <div className="w-full min-w-0 max-w-[480px] mx-auto">

          {/* Card Container */}
          <AccountCard>
            {status === 'success' ? (
              <AccountSuccess title={mode === 'forgot' ? 'Check your email' : 'Signed in'} message={successMessage}>
                {mode === 'forgot' ? (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="inline-flex min-h-11 items-center gap-2 px-6 py-3 rounded-xl portal-primary text-white font-mono text-xs font-semibold uppercase tracking-wider transition-colors shadow-lg cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back to login
                  </button>
                ) : (
                  <a
                    href="/dashboard"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo('/dashboard');
                    }}
                    className="inline-flex min-h-11 items-center space-x-2 px-6 py-3 rounded-xl portal-primary text-white font-mono text-xs font-semibold uppercase tracking-wider transition-colors shadow-lg cursor-pointer"
                  >
                    <span>Proceed to Dashboard</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                )}
              </AccountSuccess>
            ) : mode === 'login' ? (
              /* LOGIN FORM */
              <motion.div
                key="login-form"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div className="text-center">
                  <h1 className="text-2xl font-bold text-white tracking-tight">Log in</h1>
                  <LoginNotice />
                </div>

                <AccountForm onSubmit={handleLoginSubmit}>
                  {/* Email */}
                  <div className="space-y-1.5">
                    <AccountInput
                      readOnly={loading}
                      id="identifier"
                      label="Email address"
                      name="identifier"
                      value={loginData.identifier}
                      onChange={handleLoginChange}
                      autoComplete="username"
                      aria-invalid={Boolean(errors.identifier)}
                      aria-describedby={errors.identifier ? 'identifier-error' : undefined}
                    />
                    {errors.identifier && (
                      <FieldError id="identifier-error">{errors.identifier}</FieldError>
                    )}
                  </div>

                  {/* Password */}
                  <div className="space-y-1.5">
                    <AccountInput
                      readOnly={loading}
                      id="login-password"
                      label="Password"
                      name="password"
                      value={loginData.password}
                      onChange={handleLoginChange}
                      autoComplete="current-password"
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? 'login-password-error' : undefined}
                      visible={showPassword}
                      onToggle={() => setShowPassword(!showPassword)}
                    />
                    {errors.password && (
                      <FieldError id="login-password-error">{errors.password}</FieldError>
                    )}
                  </div>

                  {errors.auth && <p role="alert" className="text-sm text-red-400">{errors.auth}</p>}

                  <div className="text-sm text-neutral-300">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => switchMode('forgot')}
                      className="block min-h-11 text-accent-secondary hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                    New here?{' '}
                    <button
                      type="button"
                      onClick={() => navigateTo('/register')}
                      className="min-h-11 text-accent-secondary hover:underline cursor-pointer"
                    >
                      Register for the hackathon
                    </button>
                  </div>

                  <AccountSubmit loading={loading} pendingLabel="SIGNING IN...">Log in</AccountSubmit>
                </AccountForm>
              </motion.div>
            ) : (
              /* FORGOT PASSWORD VIEW */
              <motion.div
                key="forgot-form"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-white font-sans tracking-tight uppercase">
                    Forgot password?
                  </h1>
                  <p className="text-xs text-neutral-300 mt-1 font-sans">
                    Enter your account email to receive a password reset link.
                  </p>
                </div>

                <AccountForm onSubmit={handleForgotSubmit}>
                  {errors.auth && <AccountError>{errors.auth}</AccountError>}
                  <div className="space-y-1.5">
                    <AccountInput
                      readOnly={loading}
                      id="forgotEmail"
                      label="Email address"
                      value={forgotEmail}
                      autoComplete="email"
                      aria-invalid={Boolean(errors.forgotEmail)}
                      aria-describedby={errors.forgotEmail ? 'forgot-email-error' : undefined}
                      onChange={(e) => {
                        setForgotEmail(e.target.value);
                        if (errors.forgotEmail || errors.auth) setErrors({});
                      }}
                    />
                    {errors.forgotEmail && (
                      <FieldError id="forgot-email-error">{errors.forgotEmail}</FieldError>
                    )}
                  </div>

                  <div className="pt-2">
                    <AccountSubmit loading={loading} pendingLabel="SENDING LINK..." hoverGlow={false}>
                      <span>SEND RESET LINK</span>
                    </AccountSubmit>
                  </div>
                </AccountForm>

                <div className="pt-3 border-t border-white/10 text-center">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => switchMode('login')}
                    className="min-h-11 text-xs font-mono text-neutral-400 hover:text-white underline cursor-pointer"
                  >
                    Return to Login
                  </button>
                </div>
              </motion.div>
            )}

          </AccountCard>
        </div>
      </div>

    </div>
  );
}
