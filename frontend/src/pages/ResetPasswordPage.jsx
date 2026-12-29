import { EventFooter } from '../components/layout/EventFooter';
import React, { useState, useEffect } from 'react';
import { ArrowLeft, ArrowRight, KeyRound } from 'lucide-react';
import { AccountCard, AccountError, AccountForm, AccountInput, AccountSubmit, AccountSuccess, FieldError } from '../components/common/AccountControls';
import { GlobalPageBackground, BrandLogo } from '../components/common';
import { hasExpiredLink, isNetworkError, isResetSessionError } from '../lib/accountFeedback';
import { supabase } from '../lib/supabase';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'success' | 'error'
  const [errors, setErrors] = useState({});
  const [expiredLink] = useState(() => hasExpiredLink(window.location));
  const loading = status === 'loading';
  const [successMessage, setSuccessMessage] = useState('');
  const [hasValidSession, setHasValidSession] = useState(true);

  // Check if session or recovery access token is available
  useEffect(() => {
    async function checkRecoverySession() {
      const { data: { session } } = await supabase.auth.getSession();
      // Even if session is not yet loaded, onAuthStateChange might fire 'PASSWORD_RECOVERY'
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') {
          setHasValidSession(true);
        }
      });

      return () => {
        subscription?.unsubscribe();
      };
    }
    checkRecoverySession();
  }, []);

  const getPasswordStrength = (pass) => {
    if (!pass) return { score: 0, label: '', color: '' };
    let score = 0;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;

    if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-red-500 text-red-400' };
    if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-500 text-amber-400' };
    if (score === 3) return { score: 3, label: 'Good', color: 'bg-blue-500 text-cyan-400' };
    return { score: 4, label: 'Strong', color: 'bg-emerald-500 text-emerald-400' };
  };

  const strength = getPasswordStrength(password);

  const handleSubmit = async (form) => {
    function showError(field, message) {
      setErrors({ [field]: message });
      form.elements.namedItem(field).focus();
    }

    if (!password) {
      showError('password', 'Enter a new password.');
      return;
    }
    if (password.length < 8) {
      showError('password', 'Use at least 8 characters.');
      return;
    }
    const missing = [];
    if (!/[A-Z]/.test(password)) missing.push('an uppercase letter');
    if (!/[0-9]/.test(password)) missing.push('a number');
    if (missing.length) {
      showError('password', `Add ${missing.join(' and ')}.`);
      return;
    }
    if (password !== confirmPassword) {
      showError('confirmation', confirmPassword ? 'Passwords do not match. Re-enter your new password.' : 'Confirm your new password.');
      return;
    }

    setErrors({});
    setStatus('loading');
    try {
      const { error } = await supabase.auth.updateUser({
        password: password,
      });

      if (error) throw error;

      setStatus('success');
      setSuccessMessage('Your password has been updated. Returning to login…');
      setTimeout(() => {
        window.history.pushState({}, '', '/login');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }, 2500);
    } catch (err) {
      setStatus('error');
      if (isResetSessionError(err)) {
        setErrors({ expired: true });
      } else if (isNetworkError(err)) {
        setErrors({ submit: 'Could not connect. Check your internet connection and try again.' });
      } else if (err.code === 'same_password') {
        showError('password', 'Choose a password different from your current one.');
      } else {
        setErrors({ submit: err.message || 'Could not update your password. Please try again.' });
      }
    }
  };

  const navigateTo = (path) => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className="keyboard-focus-zone [&_:is(a,button,input)]:scroll-mt-24 min-h-screen bg-bg-base text-text-primary selection:bg-accent-primary/30 selection:text-white flex flex-col justify-between relative overflow-x-hidden">
      <GlobalPageBackground />

      {/* Top Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-bg-base/90 backdrop-blur-xl border-b border-white/10 py-2.5 sm:py-3">
        <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 flex items-center justify-between">
          <BrandLogo className="min-h-11" />

          <a
            href="/login"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('/login');
            }}
            className="inline-flex min-h-11 items-center space-x-2 px-2 sm:px-3.5 py-2 text-xs font-mono font-medium tracking-wider uppercase text-neutral-300 hover:text-white bg-surface-1 border border-white/10 hover:border-white/20 rounded-md transition-all duration-150 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-neutral-400" />
            <span><span className="max-[359px]:sr-only">Back to </span>Login</span>
          </a>
        </div>
      </header>

      {/* Main Container */}
      <div className="w-full relative z-10 flex-1 flex items-center justify-center pt-28 sm:pt-32 pb-16 px-4 sm:px-6 lg:px-8">
        <div className="w-full max-w-[460px] mx-auto">
          <AccountCard>
            {status === 'success' ? (
              <AccountSuccess title="Password Updated" message={successMessage}>
                <button
                  onClick={() => navigateTo('/login')}
                  className="inline-flex min-h-11 items-center space-x-2 px-6 py-3 rounded-xl portal-primary text-white font-mono text-xs font-semibold uppercase tracking-wider transition-colors shadow-lg cursor-pointer"
                >
                  <span>Proceed to Login</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </AccountSuccess>
            ) : expiredLink || errors.expired ? (
              <div className="space-y-5 text-center">
                <div className="mx-auto w-10 h-10 rounded-xl bg-accent-secondary/15 border border-accent-secondary/30 text-accent-secondary flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-white tracking-tight">Reset link expired</h1>
                  <p role="alert" className="mt-2 text-sm text-neutral-300">
                    This link is no longer valid. Request a new link to reset your password.
                  </p>
                </div>
                <a
                  href="/login#forgot-password"
                  className="flex items-center justify-center min-h-11 rounded-xl portal-primary text-white font-mono font-bold text-xs uppercase tracking-wider"
                >
                  Request a new reset link
                </a>
              </div>
            ) : (
              <div className="space-y-6">
                <h1 className="text-center text-2xl font-bold text-white tracking-tight">Set new password</h1>
                {errors.submit && <AccountError>{errors.submit}</AccountError>}

                <AccountForm onSubmit={handleSubmit}>
                  {/* New Password */}
                  <div className="space-y-1.5">
                    <AccountInput
                      id="new-password"
                      label="New password"
                      name="password"
                      autoComplete="new-password"
                      readOnly={loading}
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? 'password-rules password-error' : 'password-rules'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setErrors({});
                      }}
                      visible={showPassword}
                      onToggle={() => setShowPassword(!showPassword)}
                    />

                    <p id="password-rules" className="text-xs leading-relaxed text-neutral-300 mt-1 font-sans">
                      Use at least 8 characters, including an uppercase letter (A–Z) and a number (0–9).
                    </p>
                    {errors.password && <FieldError id="password-error">{errors.password}</FieldError>}

                    {/* Password Strength Meter */}
                    {password && (
                      <div className="space-y-1 pt-1">
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className="text-text-mono-label">Strength:</span>
                          <span className={`font-semibold ${strength.color.split(' ')[1]}`}>{strength.label}</span>
                        </div>
                        <div className="grid grid-cols-4 gap-1 h-1">
                          {[1, 2, 3, 4].map((step) => (
                            <div
                              key={step}
                              className={`h-full rounded-full transition-colors ${
                                step <= strength.score ? strength.color.split(' ')[0] : 'bg-surface-2'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Confirm Password */}
                  <div className="space-y-1.5">
                    <AccountInput
                      id="confirm-new-password"
                      label="Confirm new password"
                      name="confirmation"
                      autoComplete="new-password"
                      readOnly={loading}
                      aria-invalid={Boolean(errors.confirmation)}
                      aria-describedby={errors.confirmation ? 'confirmation-error' : undefined}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        setErrors(prev => ({ ...prev, confirmation: undefined, submit: undefined }));
                      }}
                      visible={showConfirmPassword}
                      onToggle={() => setShowConfirmPassword(!showConfirmPassword)}
                      passwordLabel="confirmation password"
                    />
                    {errors.confirmation && <FieldError id="confirmation-error">{errors.confirmation}</FieldError>}
                  </div>

                  {/* Submit Button */}
                  <div className="pt-3">
                    <AccountSubmit loading={loading} pendingLabel="UPDATING PASSWORD...">
                      <span>UPDATE PASSWORD</span>
                      <ArrowRight className="w-4 h-4" />
                    </AccountSubmit>
                  </div>
                </AccountForm>
              </div>
            )}
          </AccountCard>
        </div>
      </div>

      <EventFooter />
    </div>
  );
}
