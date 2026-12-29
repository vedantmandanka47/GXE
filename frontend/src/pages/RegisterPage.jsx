import React, { useState, useEffect, useRef } from 'react';
import { registrationDraft } from '../lib/registrationDraft';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Check,
  ShieldCheck,
  ChevronLeft,
  Mail,
} from 'lucide-react';
import { GlobalPageBackground, BrandLogo } from '../components/common';
import { TermsModal, RulesModal } from '../components/modals';
import { useAuth } from '../context/AuthContext';
import { supabase, authConfigured } from '../lib/supabase';
import { requestRegistrationCode, EMAIL_CODE_LENGTH, emailCodeDigits } from '../lib/registrationCode';
import { getApiBaseUrl } from '../lib/api';
import { shouldShowDashboardExit } from '../lib/routeAccess';

import { AccountInput, FieldError } from '../components/common/AccountControls';

function RegistrationField({ name, id = name, error, hint, children, ...props }) {
  const description = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className="space-y-1.5 min-w-0">
      <AccountInput
        type="text"
        name={name}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={description || undefined}
        {...props}
      />
      {hint && <p className="text-xs leading-relaxed text-neutral-300" id={`${id}-hint`}>{hint}</p>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
      {children}
    </div>
  );
}

function RegistrationPolicies({ active, close }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const Policy = active === 'terms' ? TermsModal : RulesModal;
  return (
    <dialog
      ref={dialog}
      aria-label={active === 'terms' ? 'Terms and conditions' : 'Official rules and regulations'}
      className="m-0 h-dvh w-full max-h-none max-w-none bg-transparent backdrop:bg-transparent [&_button]:min-h-11 [&_button]:min-w-11 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center"
    >
      <Policy isOpen onClose={() => { dialog.current.close(); close(); }} />
    </dialog>
  );
}

export default function RegisterPage() {
  const { user, loading: authLoading, refreshRegistration, isRegistered } = useAuth();

  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = 5;

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    mobileNumber: '',
    collegeName: '',
    universityName: '',
    branchName: '',
    enrollmentNumber: '',
    state: '',
    city: '',
    teamRole: '', // 'LEADER' | 'MEMBER'
    teamName: '',
    teamCode: '',
    acceptTerms: false,
    consentUpdates: false,
  });

  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'success' | 'error'
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [activeModal, setActiveModal] = useState(null); // 'terms' | 'rules' | null
  const [createdTeam, setCreatedTeam] = useState(null);
  const [copyMessage, setCopyMessage] = useState('');
  const [apiError, setApiError] = useState('');

  // Account Passwords (ISOLATED - NEVER PERSISTED TO SESSIONSTORAGE OR SENT TO BACKEND)
  const [accountPasswords, setAccountPasswords] = useState({
    password: '',
    confirmPassword: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Email confirmation & OTP state
  const [emailSent, setEmailSent] = useState(false);


  const [emailVerified, setEmailVerified] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const autoVerificationEmails = useRef(new Set());
  const submitting = useRef(false);
  const [needsPassword, setNeedsPassword] = useState(false);
  const verificationSendInFlight = useRef(false);

  // Password strength calculation helper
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

  // Hydrate the wizard from the server when it mounts.
  //
  // Two calls, both authenticated:
  //   GET /registration/me     - a completed registration redirects to /dashboard
  //   GET /registration/draft  - otherwise restore in-progress state, including
  //                              whether an ID card was already uploaded
  //
  // The draft is the source of truth for the ID card, so navigating away and back
  // does not force the candidate to re-upload the document.
  useEffect(() => {
    let cancelled = false;

    const hydrateFromServer = async () => {
      if (authLoading || !user) return;

      try {
        const baseUrl = getApiBaseUrl();
        let { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) {
          const { data: refreshed } = await supabase.auth.refreshSession();
          session = refreshed?.session;
        }
        const token = session?.access_token;
        if (!token) return;

        const authHeaders = { Authorization: `Bearer ${token}` };

        const regRes = await fetch(`${baseUrl}/registration/me`, { headers: authHeaders });
        const regJson = await regRes.json();

        if (cancelled) return;

        if (regRes.ok && regJson.success && regJson.data) {
          window.history.replaceState(null, '', '/dashboard');
          window.dispatchEvent(new PopStateEvent('popstate'));
          return;
        }

        const draftRes = await fetch(`${baseUrl}/registration/draft`, { headers: authHeaders });
        const draftJson = await draftRes.json();

        if (cancelled) return;

        if (draftRes.ok && draftJson.success && draftJson.data) {
          const d = draftJson.data;

          // Only fill fields the candidate has not already typed into this
          // session, so a fast re-mount cannot clobber live input.
          setFormData((prev) => ({
            ...prev,
            name: prev.name || d.name || '',
            email: prev.email || d.email || '',
            mobileNumber: prev.mobileNumber || d.mobileNumber || '',
            collegeName: prev.collegeName || d.college || '',
            universityName: prev.universityName || d.university || '',
            branchName: prev.branchName || d.branch || '',
            enrollmentNumber: prev.enrollmentNumber || d.enrollmentNumber || '',
            state: prev.state || d.state || '',
            city: prev.city || d.city || '',
            teamRole: prev.teamRole || d.teamRole || '',
            teamName: prev.teamName || d.teamName || '',
            teamCode: prev.teamCode || d.teamCode || ''
          }));
        }
      } catch (e) {
        // Network failure must not block the wizard; the candidate can still
        // complete every step manually.
        console.warn('Could not hydrate registration draft from server:', e);
      }
    };

    hydrateFromServer();
    return () => { cancelled = true; };
  }, [user, authLoading]);

  // Resend cooldown timer effect
  useEffect(() => {
    let timer;
    if (resendCooldown > 0) {
      timer = setInterval(() => {
        setResendCooldown((prev) => Math.max(0, prev - 1));
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [resendCooldown]);

  // Draft persistence: Restore non-sensitive draft and check URL hash tokens on mount
  useEffect(() => {
    // 1. Restore non-sensitive draft from localStorage
    try {
      const savedDraft = localStorage.getItem('gcx_reg_draft');
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        if (parsed && typeof parsed === 'object') {
          // Explicitly extract non-sensitive draft fields
          const {
            name,
            email,
            mobileNumber,
            collegeName,
            universityName,
            branchName,
            enrollmentNumber,
            state,
            city,
            teamRole,
            teamName,
            teamCode,
            currentStep: savedStep
          } = parsed;

          setFormData((prev) => ({
            ...prev,
            name: typeof name === 'string' ? name : prev.name,
            email: typeof email === 'string' ? email : prev.email,
            mobileNumber: typeof mobileNumber === 'string' ? mobileNumber : prev.mobileNumber,
            collegeName: typeof collegeName === 'string' ? collegeName : prev.collegeName,
            universityName: typeof universityName === 'string' ? universityName : prev.universityName,
            branchName: typeof branchName === 'string' ? branchName : prev.branchName,
            enrollmentNumber: typeof enrollmentNumber === 'string' ? enrollmentNumber : prev.enrollmentNumber,
            state: typeof state === 'string' ? state : prev.state,
            city: typeof city === 'string' ? city : prev.city,
            teamRole: typeof teamRole === 'string' ? teamRole : prev.teamRole,
            teamName: typeof teamName === 'string' ? teamName : prev.teamName,
            teamCode: typeof teamCode === 'string' ? teamCode : prev.teamCode,
          }));

          if (typeof savedStep === 'number' && savedStep >= 1 && savedStep <= 5) {
            setCurrentStep(savedStep);
            // A restored step was previously completed, so it and everything
            // before it is reachable via the step indicator.
            setMaxStepReached(savedStep);
          }
        }
      }
    } catch (e) {
      console.warn('Could not restore registration draft:', e);
    }
  }, []);


  // Mirror wizard text fields to the server so state survives a full reload or a
  // different device. Debounced to avoid a request per keystroke.
  useEffect(() => {
    if (authLoading || !user) return;

    const payload = registrationDraft(formData);
    const hasAnyValue = Object.values(payload).some((v) => typeof v === 'string' && v.trim());
    if (!hasAnyValue) return;

    const timer = setTimeout(async () => {
      try {
        const baseUrl = getApiBaseUrl();
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        if (!token) return;

        await fetch(`${baseUrl}/registration/draft`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });
      } catch (e) {
        // Draft mirroring is best-effort; the wizard must remain usable offline.
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [
    formData.name,
    formData.email,
    formData.mobileNumber,
    formData.collegeName,
    formData.universityName,
    formData.branchName,
    formData.enrollmentNumber,
    formData.state,
    formData.city,
    formData.teamRole,
    formData.teamName,
    formData.teamCode,
    user,
    authLoading
  ]);

  // Save form draft to localStorage whenever fields change
  useEffect(() => {
    try {
      const {
        name,
        email,
        mobileNumber,
        collegeName,
        universityName,
        branchName,
        enrollmentNumber,
        state,
        city,
        teamRole,
        teamName,
        teamCode,
      } = formData;

      // Consent stays in memory for retries, never in a saved draft.
      const safeDraft = {
        name: typeof name === 'string' ? name : '',
        email: typeof email === 'string' ? email : '',
        mobileNumber: typeof mobileNumber === 'string' ? mobileNumber : '',
        collegeName: typeof collegeName === 'string' ? collegeName : '',
        universityName: typeof universityName === 'string' ? universityName : '',
        branchName: typeof branchName === 'string' ? branchName : '',
        enrollmentNumber: typeof enrollmentNumber === 'string' ? enrollmentNumber : '',
        state: typeof state === 'string' ? state : '',
        city: typeof city === 'string' ? city : '',
        teamRole: typeof teamRole === 'string' ? teamRole : '',
        teamName: typeof teamName === 'string' ? teamName : '',
        teamCode: typeof teamCode === 'string' ? teamCode : '',
        currentStep: typeof currentStep === 'number' && currentStep >= 1 && currentStep <= 5 ? currentStep : 1
      };

      localStorage.setItem('gcx_reg_draft', JSON.stringify(safeDraft));
    } catch (e) {
      // Ignore localStorage quota or access errors
    }
  }, [formData, currentStep]);

  // Pre-fill email and name from active Supabase session
  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        email: prev.email || user.email || '',
        name: prev.name || user.user_metadata?.full_name || ''
      }));
      if (user.email && (user.email_confirmed_at || user.confirmed_at || user.aud === 'authenticated')) {
        setEmailVerified(true);
        setVerifiedEmail(user.email.toLowerCase());
      }
    }
  }, [user]);

  const resetVerificationState = () => {
    setEmailSent(false);
    setEmailVerified(false);
    setVerifiedEmail('');
    setOtpInput('');
    setOtpVerifying(false);
    setVerificationError('');
    setResendCooldown(0);
  };

  const handleSendVerificationEmail = async () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const targetEmail = (formData.email || '').trim().toLowerCase();

    if (!targetEmail || !emailRegex.test(targetEmail)) {
      setVerificationError('Please provide a valid email address in Step 1 (Personal).');
      return;
    }

    if (!user && !isEmailAuthed()) {
      if (!accountPasswords.password || accountPasswords.password.length < 8) {
        setVerificationError('Password must be at least 8 characters. Please enter it in Step 1 or below.');
        return;
      }
      if (accountPasswords.password !== accountPasswords.confirmPassword) {
        setVerificationError('Password and Confirm Password do not match.');
        return;
      }
    }

    if (!authConfigured) {
      setVerificationError('Email verification is unavailable. Please contact the organizers.');
      return;
    }
    if (verificationSendInFlight.current) return;
    verificationSendInFlight.current = true;
    setVerificationLoading(true);
    setErrors(prev => ({ ...prev, emailVerification: undefined }));
    setVerificationError('');

    try {
      const baseUrl = getApiBaseUrl();

      // Check if email has been permanently blocked by SuperAdmin
      try {
        const checkRes = await fetch(`${baseUrl}/registration/check-email`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: targetEmail })
        });
        if (checkRes.status === 403) {
          setVerificationError('Registration with this email address is not permitted.');
          setVerificationLoading(false);
          return;
        }
      } catch (checkErr) {
        // If pre-check fails due to network, proceed and let server-side registration handle it
      }

      const { error, verified } = await requestRegistrationCode(supabase.auth, {
        email: targetEmail,
        password: accountPasswords.password,
        resend: emailSent,
        metadata: {
          full_name: formData.name?.trim() || '',
          mobile_number: formData.mobileNumber?.trim() || ''
        }
      });
      if (verified) {
        setEmailVerified(true);
        setVerifiedEmail(targetEmail);
        return;
      }

      if (error) {
        if (
          error.status === 429 ||
          error.message?.toLowerCase().includes('rate limit') ||
          error.message?.toLowerCase().includes('too many')
        ) {
          setVerificationError('Verification code rate limit reached. Please wait before requesting another code.');
        } else {
          setVerificationError(error.message || 'Failed to send verification code. Please check your email address.');
        }
      } else {
        setEmailSent(true);
        setOtpInput('');
        setResendCooldown(60);
      }
    } catch (err) {
      setVerificationError('Error sending verification code. Please try again.');
    } finally {
      verificationSendInFlight.current = false;
      setVerificationLoading(false);
    }
  };

  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    if (currentStep === 3) setVerificationError('');
    setAccountPasswords((prev) => ({
      ...prev,
      [name]: value
    }));
    if (touched[name]) {
      const err = validateField(name, value);
      setErrors((prev) => ({ ...prev, [name]: err || undefined }));
    }
    if (name === 'password' && touched.confirmPassword) {
      if (accountPasswords.confirmPassword && accountPasswords.confirmPassword !== value) {
        setErrors((prev) => ({ ...prev, confirmPassword: 'Passwords do not match' }));
      } else if (accountPasswords.confirmPassword === value) {
        setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
      }
    }
  };

  const handlePasswordBlur = (e) => {
    const { name, value } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    const err = validateField(name, value);
    setErrors((prev) => ({ ...prev, [name]: err || undefined }));
  };

  const handleVerifyOtp = async () => {
    const targetEmail = (formData.email || '').trim().toLowerCase();
    const code = (otpInput || '').trim();

    if (!targetEmail) {
      setVerificationError('Please provide a valid email address in Step 1.');
      return;
    }

    if (!code) {
      setVerificationError(`Please enter the ${EMAIL_CODE_LENGTH}-digit verification code.`);
      return;
    }

    if (code.length !== EMAIL_CODE_LENGTH) {
      setVerificationError(`Verification code must be exactly ${EMAIL_CODE_LENGTH} digits.`);
      return;
    }

    setOtpVerifying(true);
    setVerificationError('');

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: targetEmail,
        token: code,
        type: 'email'
      });

      if (error) {
        const msg = error.message?.toLowerCase() || '';
        if (msg.includes('invalid') || msg.includes('token') || msg.includes('otp') || msg.includes('code')) {
          setVerificationError(`Invalid verification code. Please double-check the ${EMAIL_CODE_LENGTH}-digit code and try again.`);
        } else if (msg.includes('expired')) {
          setVerificationError('Verification code has expired. Please click Resend Code to receive a new code.');
        } else if (msg.includes('rate limit') || msg.includes('too many')) {
          setVerificationError('Too many failed attempts. Please wait before requesting a new code.');
        } else {
          setVerificationError(error.message || 'Verification failed. Please check the code and try again.');
        }
      } else if (data?.session || data?.user) {
        setEmailVerified(true);
        setVerifiedEmail(targetEmail);
        setVerificationError('');
      } else {
        const { data: { user: currentUser } } = await supabase.auth.getUser();
        if (currentUser) {
          setEmailVerified(true);
          setVerifiedEmail(targetEmail);
          setVerificationError('');
        } else {
          setVerificationError('Verification incomplete. Please try again.');
        }
      }
    } catch (err) {
      setVerificationError('Error verifying code. Please try again.');
    } finally {
      setOtpVerifying(false);
    }
  };



  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyMessage('Copied');
    } catch {
      setCopyMessage('Select the code to copy it manually.');
    }
  };

  // Field validation rules
  const validateField = (name, value, allData = formData) => {
    switch (name) {
      case 'name':
        if (!value?.trim()) return 'Full name is required';
        if (value.trim().length < 2) return 'Please enter your real full name';
        return '';

      case 'email': {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!value?.trim()) return 'Email address is required';
        if (!emailRegex.test(value.trim())) return 'Please enter a valid email address';
        return '';
      }

      case 'mobileNumber': {
        const cleanMobile = (value || '').replace(/\D/g, '');
        if (!value?.trim()) return 'Mobile number is required';
        if (cleanMobile.length !== 10) return 'Enter a valid 10-digit mobile number';
        if (!/^[6-9]/.test(cleanMobile)) return 'Enter a valid Indian mobile number starting with 6-9';
        return '';
      }

      case 'password':
        if (!user && !isEmailAuthed()) {
          if (!value) return 'Password is required';
          if (value.length < 8) return 'Password must be at least 8 characters';
          if (!/[A-Z]/.test(value) || !/[0-9]/.test(value)) {
            return 'Include at least one uppercase letter and one number';
          }
        }
        return '';

      case 'confirmPassword':
        if (!user && !isEmailAuthed()) {
          if (!value) return 'Please confirm your password';
          if (value !== accountPasswords.password) return 'Passwords do not match';
        }
        return '';

      case 'collegeName':
        if (!value?.trim()) return 'College name is required';
        if (value.trim().length < 2) return 'College name must be at least 2 characters';
        return '';

      case 'universityName':
        if (!value?.trim()) return 'University name is required';
        if (value.trim().length < 2) return 'University name must be at least 2 characters';
        return '';

      case 'branchName':
        if (!value?.trim()) return 'Branch / specialization is required';
        if (value.trim().length < 2) return 'Branch name must be at least 2 characters';
        return '';

      case 'enrollmentNumber':
        if (!value?.trim()) return 'Enrollment number is required';
        if (value.trim().length < 3) return 'Enrollment number must be at least 3 characters';
        if (value.trim().length > 50) return 'Enrollment number must not exceed 50 characters';
        if (!/^[A-Za-z0-9_\-\/]+$/.test(value.trim())) {
          return 'Only alphanumeric, hyphen, underscore, and slash allowed';
        }
        return '';

      case 'state':
        if (!value?.trim()) return 'State is required';
        if (value.trim().length < 2) return 'State must be at least 2 characters';
        return '';

      case 'city':
        if (!value?.trim()) return 'City is required';
        if (value.trim().length < 2) return 'City must be at least 2 characters';
        return '';

      case 'teamRole':
        if (!value) return 'Please choose whether you are a Team Leader or a Team Member';
        return '';

      case 'teamName':
        if (allData.teamRole === 'LEADER') {
          if (!value?.trim()) return 'Team name is required for team leader';
          if (value.trim().length < 2) return 'Team name must be at least 2 characters';
          if (value.trim().length > 50) return 'Team name must not exceed 50 characters';
        }
        return '';

      case 'teamCode':
        if (allData.teamRole === 'MEMBER') {
          const codeRegex = /^GCX-[A-Za-z0-9]{6}$/i;
          if (!value?.trim()) return 'Team code is required to join a team';
          if (!codeRegex.test(value.trim())) return 'Invalid team code format. Expected: GCX-XXXXXX';
        }
        return '';

      case 'acceptTerms':
        if (!allData.acceptTerms) return 'You must accept the Terms and Official Rules to register';
        return '';

      case 'consentUpdates':
        if (!allData.consentUpdates) return 'You must consent to receive hackathon communication';
        return '';

      default:
        return '';
    }
  };

  const handleBlur = (e) => {
    const { name, value, type, checked } = e.target;
    const val = type === 'checkbox' ? checked : value;
    setTouched((prev) => ({ ...prev, [name]: true }));
    const errorMsg = validateField(name, val, { ...formData, [name]: val });
    setErrors((prev) => ({ ...prev, [name]: errorMsg || undefined }));
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    const val = type === 'checkbox' ? checked : value;

    if (name === 'email') {
      // If user edits email, reset verified state if it differs from verified email
      if (emailVerified && verifiedEmail && val.trim().toLowerCase() !== verifiedEmail) {
        resetVerificationState();
      }
    }

    setFormData((prev) => ({
      ...prev,
      [name]: val,
    }));

    if (touched[name]) {
      const errorMsg = validateField(name, val, { ...formData, [name]: val });
      setErrors((prev) => ({ ...prev, [name]: errorMsg || undefined }));
    }
  };

  const handleRoleSelect = (role) => {
    setFormData((prev) => ({
      ...prev,
      teamRole: role,
      // Clear opposing field to prevent submitting conflicting data
      teamCode: role === 'LEADER' ? '' : prev.teamCode,
      teamName: role === 'MEMBER' ? '' : prev.teamName,
    }));
    setTouched((prev) => ({ ...prev, teamRole: true, teamName: false, teamCode: false }));
    setErrors((prev) => ({ ...prev, teamRole: undefined, teamName: undefined, teamCode: undefined }));
  };

  const handleTeamCodeChange = (e) => {
    const val = e.target.value.toUpperCase();
    setFormData((prev) => ({
      ...prev,
      teamCode: val
    }));
    if (touched.teamCode) {
      const codeRegex = /^GCX-[A-Za-z0-9]{6}$/i;
      if (!val.trim()) {
        setErrors((prev) => ({ ...prev, teamCode: 'Team code is required' }));
      } else if (!codeRegex.test(val.trim())) {
        setErrors((prev) => ({ ...prev, teamCode: 'Invalid team code format. Expected: GCX-XXXXXX' }));
      } else {
        setErrors((prev) => ({ ...prev, teamCode: undefined }));
      }
    }
  };

  // Helper to check if current email is authenticated
  const isEmailAuthed = () => {
    const normalizedInput = (formData.email || '').trim().toLowerCase();
    if (!normalizedInput) return false;
    if (emailVerified && verifiedEmail === normalizedInput) return true;
    if (user?.email && user.email.toLowerCase() === normalizedInput) return true;
    return false;
  };

  useEffect(() => {
    const targetEmail = (formData.email || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (currentStep !== 3 || !emailRegex.test(targetEmail) || isEmailAuthed()) return;
    if (autoVerificationEmails.current.has(targetEmail)) return;

    setNeedsPassword(!user && !accountPasswords.password);
    autoVerificationEmails.current.add(targetEmail);
    void handleSendVerificationEmail();
  }, [currentStep, formData.email, emailVerified, verifiedEmail, user]);

  // Validate entire step before proceeding
  const validateStep = (stepNumber) => {
    const newErrors = {};
    let stepFields = [];

    if (stepNumber === 1) {
      stepFields = ['name', 'email', 'mobileNumber'];
      if (!user && !isEmailAuthed()) {
        const passErr = validateField('password', accountPasswords.password);
        if (passErr) newErrors.password = passErr;
        const confirmErr = validateField('confirmPassword', accountPasswords.confirmPassword);
        if (confirmErr) newErrors.confirmPassword = confirmErr;
        setTouched((prev) => ({ ...prev, password: true, confirmPassword: true }));
      }
    } else if (stepNumber === 2) {
      stepFields = ['collegeName', 'universityName', 'branchName', 'enrollmentNumber', 'state', 'city'];
    } else if (stepNumber === 3) {
      // Step 3: Verification (Email OTP)
      if (!isEmailAuthed()) {
        newErrors.emailVerification = `Please enter and verify the ${EMAIL_CODE_LENGTH}-digit verification code sent to your email before continuing.`;
      }
      stepFields = [];
    } else if (stepNumber === 4) {
      // Step 4: Team
      if (!formData.teamRole) {
        newErrors.teamRole = 'Please choose whether you are a Team Leader or a Team Member';
      } else if (formData.teamRole === 'LEADER') {
        stepFields = ['teamName'];
      } else if (formData.teamRole === 'MEMBER') {
        stepFields = ['teamCode'];
      }
    } else if (stepNumber === 5) {
      // Step 5: Review & Submit
      stepFields = ['acceptTerms', 'consentUpdates'];
    }

    stepFields.forEach((field) => {
      const err = validateField(field, formData[field], formData);
      if (err) {
        newErrors[field] = err;
      }
      setTouched((prev) => ({ ...prev, [field]: true }));
    });

    if (Object.keys(newErrors).length) {
      requestAnimationFrame(() => {
        const first = document.querySelector('form [aria-invalid="true"]');
        first?.focus();
        first?.scrollIntoView({ block: 'center' });
      });
    }
    setErrors((prev) => ({ ...prev, ...newErrors }));
    return Object.keys(newErrors).length === 0;
  };

  // Highest step the candidate has legitimately reached. Steps at or below this
  // are completed and therefore clickable; steps above it stay locked so the
  // indicator can never be used to skip validation.
  const [maxStepReached, setMaxStepReached] = useState(1);

  const goToStep = (stepIndex) => {
    setApiError('');
    setCurrentStep(stepIndex);
    setMaxStepReached((prev) => Math.max(prev, stepIndex));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNextStep = (e) => {
    e?.preventDefault();
    if (validateStep(currentStep)) {
      const next = Math.min(currentStep + 1, totalSteps);
      setApiError('');
      setCurrentStep(next);
      setMaxStepReached((prev) => Math.max(prev, next));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevStep = () => {
    setApiError('');
    // Moving back never lowers maxStepReached: the candidate keeps access to
    // every step they already completed.
    setCurrentStep((prev) => Math.max(prev - 1, 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStepClick = (stepIndex) => {
    if (stepIndex === currentStep) return;

    // Backward to a completed step is always allowed.
    if (stepIndex < currentStep) {
      goToStep(stepIndex);
      return;
    }

    // Forward: only to a step already reached, and only when the current step
    // passes validation. Never to an unreached future step.
    if (stepIndex <= maxStepReached && validateStep(currentStep)) {
      goToStep(stepIndex);
    }
  };

  function showFieldErrors(fieldErrors) {
    const steps = [
      ['name', 'email', 'mobileNumber'],
      ['collegeName', 'universityName', 'branchName', 'enrollmentNumber', 'state', 'city'],
      [],
      ['teamCode', 'teamName']
    ];
    const step = steps.findIndex(fields => fields.some(name => fieldErrors[name]));
    if (step < 0) return false;
    setErrors(prev => ({ ...prev, ...fieldErrors }));
    setTouched(prev => ({ ...prev, ...Object.fromEntries(Object.keys(fieldErrors).map(name => [name, true])) }));
    goToStep(step + 1);
    requestAnimationFrame(() => document.querySelector('form [aria-invalid="true"]')?.focus());
    return true;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (submitting.current) return;
    if (currentStep !== 5) {
      if (currentStep === 3 && !isEmailAuthed()) {
        if (emailSent && !otpVerifying) await handleVerifyOtp();
        return;
      }
      handleNextStep(e);
      return;
    }

    if (!validateStep(5)) {
      return;
    }

    if (!isEmailAuthed()) {
      setStatus('error');
      setApiError(`Please verify your email address using the ${EMAIL_CODE_LENGTH}-digit code before submitting.`);
      return;
    }

    submitting.current = true;
    setStatus('loading');
    setApiError('');

    try {
      // Retrieve authenticated session directly from Supabase client, refreshing if expired
      let { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        session = refreshed?.session;
      }
      const token = session?.access_token;

      if (!token) {
        setStatus('error');
        setApiError(`Please verify your email address using the ${EMAIL_CODE_LENGTH}-digit code before submitting.`);
        return;
      }

      const baseUrl = getApiBaseUrl();

      // Submit atomic registration payload with team details
      const cleanMobile = formData.mobileNumber.replace(/\D/g, '');
      const formattedMobile = cleanMobile.length === 10 ? `+91${cleanMobile}` : formData.mobileNumber.trim();

      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        mobileNumber: formattedMobile,
        college: formData.collegeName.trim(),
        university: formData.universityName.trim(),
        branch: formData.branchName.trim(),
        enrollmentNumber: formData.enrollmentNumber.trim(),
        state: formData.state.trim(),
        city: formData.city.trim()
      };

      if (formData.teamRole === 'LEADER') {
        // A LEADER never sends a team code: the backend generates it during
        // registration and returns it. Sending one would be rejected by the schema.
        payload.teamRole = 'LEADER';
        payload.teamName = formData.teamName.trim();
      } else if (formData.teamRole === 'MEMBER') {
        payload.teamRole = 'MEMBER';
        payload.teamCode = formData.teamCode.trim().toUpperCase();
      }

      const response = await fetch(`${baseUrl}/registration`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (response.ok && data.success) {
        try {
          localStorage.removeItem('gcx_reg_draft');
        } catch (e) {
          // ignore
        }

        // Registration is complete; the server-side draft is obsolete.
        try {
          await fetch(`${baseUrl}/registration/draft`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` }
          });
        } catch (e) {
          // Non-blocking; a stale draft is harmless once registration exists.
        }

        setCreatedTeam(data.data.team || null);
        // Authoritative code from the backend, never client input.
        if (data.data.teamCode) {
          setCreatedTeam((prev) => ({ ...(prev || {}), code: data.data.teamCode }));
        }
        setStatus('success');

        // Only now - after the backend confirmed persistence - is this user
        // registered. Refresh the shared status so the /dashboard gate opens
        // without a full reload.
        await refreshRegistration();

        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setStatus('error');
        const message = data.message || '';

        if (response.status === 409 && (message.toLowerCase().includes('capacity') || message.toLowerCase().includes('maximum') || message.toLowerCase().includes('6 members') || message.toLowerCase().includes('full'))) {
          const message = 'This team already has 6 members. Check the code or join another team.';
          if (formData.teamRole === 'MEMBER') showFieldErrors({ teamCode: message });
          else setApiError(message);
        } else if (response.status === 409 && message.toLowerCase().includes('already exists')) {
          setApiError('An application has already been registered for this account. Redirecting to dashboard...');
          await refreshRegistration();
          setTimeout(() => {
            window.history.replaceState(null, '', '/dashboard');
            window.dispatchEvent(new PopStateEvent('popstate'));
          }, 1500);
        } else if (response.status === 404 && message.toLowerCase().startsWith('route not found')) {
          // The endpoint does not exist (wrong base URL / not deployed). No team
          // code is involved, so never blame the code the candidate typed.
          setApiError('Could not reach the registration service. Please try again in a moment.');
        } else if (response.status === 404 && formData.teamRole === 'MEMBER' && (message.toLowerCase().includes('team') || message.toLowerCase().includes('code'))) {
          // Genuine team lookup failure, and only reachable by a MEMBER.
          showFieldErrors({ teamCode: 'Team code not found. Check the code and try again.' });
        } else if (response.status >= 500) {
          setApiError('The server could not process your registration. Please try again shortly.');
        } else if (data.errors && Array.isArray(data.errors) && data.errors.length > 0) {
          const fieldErrors = {};
          data.errors.forEach((err) => {
            let fieldName = err.field;
            if (fieldName === 'college') fieldName = 'collegeName';
            if (fieldName === 'university') fieldName = 'universityName';
            if (fieldName === 'branch') fieldName = 'branchName';

            if (fieldName) fieldErrors[fieldName] = err.message;
          });
          if (showFieldErrors(fieldErrors)) return;
          const firstErr = data.errors[0];
          setApiError(firstErr?.message || data.message || 'Validation failed');
        } else {
          setApiError(data.message || 'Registration failed. Please try again.');
        }
      }
    } catch (err) {
      console.error('Registration API error:', err);
      setStatus('error');
      setApiError('Could not connect. Please try again.');
    } finally {
      submitting.current = false;
    }
  };

  const navigateToDashboard = (e) => {
    e?.preventDefault();
    window.history.pushState({}, '', '/dashboard');
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (apiError) document.getElementById('registration-error')?.scrollIntoView({ block: 'center' });
  }, [apiError]);

  const stepLabels = [
    { num: 1, label: 'Personal' },
    { num: 2, label: 'Academic' },
    { num: 3, label: 'Verify email' },
    { num: 4, label: 'Team' },
    { num: 5, label: 'Review' },
  ];

  const field = (name, label, options = {}) => (
    <RegistrationField
      name={name}
      label={label}
      value={formData[name]}
      onChange={handleChange}
      onBlur={handleBlur}
      error={touched[name] && errors[name]}
      {...options}
    />
  );

  const strength = getPasswordStrength(accountPasswords.password);
  const passwordFields = (fallback = false) => (
    <>
      <RegistrationField
        name="password"
        id={fallback ? 'fallback-password' : 'password'}
        label="Password"
        value={accountPasswords.password}
        onChange={handlePasswordChange}
        onBlur={handlePasswordBlur}
        visible={showPassword}
        onToggle={() => setShowPassword(!showPassword)}
        autoComplete="new-password"
        error={touched.password && errors.password}
        hint="Use at least 8 characters, including an uppercase letter (A–Z) and a number (0–9)."
      >
        {accountPasswords.password && (
          <div className="space-y-1 pt-1">
            <div className="flex justify-between text-xs font-mono text-neutral-300">
              Strength <span className={strength.color.split(' ')[1]}>{strength.label}</span>
            </div>
            <div className="grid grid-cols-4 gap-1 h-1">
              {[1, 2, 3, 4].map(n => (
                <div key={n} className={`rounded-full ${strength.score >= n ? strength.color.split(' ')[0] : 'bg-white/10'}`} />
              ))}
            </div>
          </div>
        )}
      </RegistrationField>
      <RegistrationField
        name="confirmPassword"
        id={fallback ? 'fallback-confirm-password' : 'confirmPassword'}
        label="Confirm password"
        value={accountPasswords.confirmPassword}
        onChange={handlePasswordChange}
        onBlur={handlePasswordBlur}
        visible={showConfirmPassword}
        onToggle={() => setShowConfirmPassword(!showConfirmPassword)}
        passwordLabel="confirmation password"
        autoComplete="new-password"
        error={touched.confirmPassword && errors.confirmPassword}
      />
    </>
  );

  const isLeader = formData.teamRole === 'LEADER';
  const teamName = createdTeam?.name || (isLeader ? formData.teamName : '');
  const teamCode = createdTeam?.code || (!isLeader && formData.teamCode);
  const codeError = verificationError || errors.emailVerification;

  return (
    <div className="keyboard-focus-zone [&_button]:min-h-11 min-h-screen bg-bg-base text-text-primary selection:bg-accent-primary/30 selection:text-white flex flex-col justify-between relative overflow-x-hidden">

      {/* Global Persistent Atmospheric Background */}
      <GlobalPageBackground />

      {/* Top Header Bar */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-bg-base/90 backdrop-blur-xl border-b border-white/10 py-2.5 sm:py-3">
        <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 flex items-center justify-between">

          {/* Top Left: Logo Lockup */}
          <BrandLogo className="min-h-11" />

          {/* Top Right: Authenticated header.
              Rendered only once registration is complete. While the wizard is
              still in progress the header stays empty so the candidate sees a
              clean, focused form.

              This is presentation only. The Supabase session is untouched, and
              /dashboard stays gated in App.jsx regardless of what this header
              renders. */}
          {shouldShowDashboardExit({ isRegistered }) ? (
            <div className="flex items-center space-x-2.5">
              {user?.email ? (
                <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-md bg-surface-2 border border-white/10 font-mono text-[11px] text-neutral-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 mr-2 animate-pulse" />
                  {user.email}
                </span>
              ) : null}

              <a
                href="/dashboard"
                onClick={navigateToDashboard}
                className="inline-flex items-center space-x-2 px-3.5 py-2 sm:px-4 sm:py-2 text-xs font-mono font-medium tracking-wider uppercase text-white bg-surface-1 border border-white/15 hover:border-accent-secondary hover:bg-surface-2 rounded-md transition-all duration-150 shadow-sm group cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-accent-secondary group-hover:-translate-x-1 transition-transform duration-150" />
                <span>Back to Dashboard</span>
              </a>
            </div>
          ) : null}

        </div>
      </header>

      {/* Main Registration Wizard Content */}
      <main className="w-full relative z-10 flex-1 pt-22 sm:pt-26 pb-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mx-auto">
          {status === 'success' ? (
            <section className="rounded-3xl bg-neutral-950/90 border border-white/10 p-6 sm:p-10 text-white [overflow-wrap:anywhere]">
              <p role="status" className="text-sm font-medium text-accent-secondary">Registration confirmed</p>
              <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight">
                {teamName || 'Your team'}
              </h1>
              <p className="mt-2 text-neutral-300">
                {isLeader ? 'You’re registered as team leader.' : 'You’ve joined this team as a member.'}
              </p>

              {teamCode && (
                <div className="border-y border-white/15 my-6 py-5">
                  <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <div>
                      <p className="text-sm text-neutral-300">Team code</p>
                      <p className="font-mono text-2xl sm:text-3xl tracking-wider select-all">{teamCode}</p>
                    </div>
                    {isLeader && (
                      <button
                        type="button"
                        onClick={() => handleCopyCode(teamCode)}
                        className="min-h-11 text-sm text-accent-secondary hover:underline cursor-pointer"
                      >
                        Copy code
                      </button>
                    )}
                  </div>
                  {copyMessage && <p role="status" className="text-sm text-accent-secondary">{copyMessage}</p>}
                  {isLeader && (
                    <p className="mt-3 text-sm text-neutral-300">
                      Invite up to five teammates. Ask them to choose “Join a team” and enter this code.
                    </p>
                  )}
                </div>
              )}

              <div className="my-6 text-sm text-neutral-300 leading-relaxed">
                <p className="font-semibold text-base text-white">{formData.name}</p>
                <p>{formData.branchName}, {formData.collegeName}</p>
                <p className="mt-3">Check <strong className="text-white font-medium">{formData.email}</strong> for your confirmation.</p>
                <p>See your dashboard for submission details.</p>
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-6">
                <a
                  href="/dashboard"
                  onClick={navigateToDashboard}
                  className="w-full sm:w-auto px-7 py-3.5 rounded-xl portal-primary text-white font-mono text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer text-center"
                >
                  Go to dashboard
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setStatus('idle');
                    setApiError('');
                    setCurrentStep(1);
                    setCreatedTeam(null);
                    setCopyMessage('');
                    setMaxStepReached(1);
                    setNeedsPassword(false);
                    setAccountPasswords({ password: '', confirmPassword: '' });
                    setShowPassword(false);
                    setShowConfirmPassword(false);
                    resetVerificationState();
                    autoVerificationEmails.current.clear();
                    setFormData({
                      name: '',
                      email: '',
                      mobileNumber: '',
                      collegeName: '',
                      universityName: '',
                      branchName: '',
                      enrollmentNumber: '',
                      state: '',
                      city: '',
                      teamRole: '',
                      teamName: '',
                      teamCode: '',
                      acceptTerms: false,
                      consentUpdates: false,
                    });
                    setErrors({});
                    setTouched({});
                  }}
                  className="min-h-11 text-sm text-neutral-200 underline hover:text-white cursor-pointer"
                >
                  Register another member
                </button>
              </div>
            </section>
          ) : (
            /* ==========================================================================
               MULTI-STEP WIZARD FORM (5 STEPS)
               ========================================================================== */
            <div className="rounded-3xl bg-neutral-950/80 border border-white/10 shadow-[0_10px_40px_rgba(0,0,0,0.6)] backdrop-blur-xl p-6 sm:p-9 relative overflow-clip">
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-accent-primary via-accent-secondary to-accent-primary" />
              <div className="text-center mb-6">
                <h1 className="text-2xl font-bold text-white tracking-tight">Hackathon registration</h1>
                <p className="text-xs text-neutral-300 mt-2">
                  Fields marked <span className="text-red-400">*</span> are required.
                </p>
              </div>
              <nav aria-label="Registration steps" className="mb-6">
                {/* Step Indicator Top Text */}
                <div aria-live="polite" className="flex items-center justify-between text-xs font-mono mb-2">
                  <span className="text-accent-secondary font-semibold">
                    STEP {currentStep} OF {totalSteps}
                  </span>
                  <span className="text-text-mono-label">
                    {stepLabels[currentStep - 1].label}
                  </span>
                </div>

                {/* Visual Progress Bar */}
                <div className="w-full h-1.5 bg-surface-2 rounded-full overflow-hidden mb-3">
                  <div
                    className="h-full bg-gradient-to-r from-accent-primary to-accent-secondary transition-all duration-300 ease-out"
                    style={{ width: `${(currentStep / totalSteps) * 100}%` }}
                  />
                </div>

                {/* Step Pills Navigation
                    Completed steps (num < currentStep, or any step at or below
                    maxStepReached) are clickable buttons so the candidate can go
                    back without scrolling to the footer. Unreached steps render
                    as inert, non-interactive elements. */}
                <div className="grid grid-cols-5 gap-1.5 sm:gap-2 text-center">
                  {stepLabels.map((s) => {
                    const isPassed = s.num < currentStep;
                    const isCurrent = s.num === currentStep;
                    const isReached = s.num <= maxStepReached;
                    const isClickable = isReached && !isCurrent;

                    const pillClasses = `flex flex-col min-h-11 justify-center items-center py-1 px-0.5 rounded-xl transition-all ${isCurrent
                      ? 'bg-surface-2/90 border border-accent-secondary/40 text-white shadow-sm'
                      : isPassed
                        ? 'bg-surface-1/60 text-emerald-400 border border-emerald-500/20 hover:bg-surface-2/80 hover:border-emerald-400/50 cursor-pointer'
                        : 'bg-surface-1/30 text-neutral-300 border border-transparent'
                      }`;

                    const inner = (
                      <>
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-bold sm:mb-1 ${isPassed
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : isCurrent
                            ? 'portal-primary text-white'
                            : 'bg-surface-3 text-neutral-300'
                          }`}>
                          {isPassed ? <Check className="w-3 h-3 stroke-[3]" /> : s.num}
                        </div>
                        <span className="sr-only sm:not-sr-only sm:block font-mono text-xs font-medium truncate sm:w-full">
                          {s.label}
                        </span>
                      </>
                    );

                    return isClickable ? (
                      <button
                        key={s.num}
                        type="button"
                        onClick={() => handleStepClick(s.num)}
                        disabled={status === 'loading'}
                        aria-label={`Go ${isPassed ? 'back ' : ''}to step ${s.num}: ${s.label}`}
                        title={`Go to step ${s.num}: ${s.label}`}
                        className={pillClasses}
                      >
                        {inner}
                      </button>
                    ) : (
                      <div
                        key={s.num}
                        className={pillClasses}
                        aria-current={isCurrent ? 'step' : undefined}
                        aria-disabled={!isReached}
                      >
                        {inner}
                      </div>
                    );
                  })}
                </div>
              </nav>

              <form onSubmit={handleSubmit} noValidate>

                <fieldset disabled={status === 'loading'} className="min-w-0">
                  {/* ====================================================================
                      STEP 1: PERSONAL DETAILS (NO PHONE OTP)
                      ==================================================================== */}
                  {currentStep === 1 && (
                    <motion.div
                      key="step1"
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-6"
                    >
                      <fieldset className="space-y-4">
                        <legend className="text-lg font-bold text-white mb-3">Contact details</legend>
                        {field('name', 'Full name', { autoComplete: 'name', hint: 'Use the name on your ID.' })}
                        {field('email', 'Email address', { type: 'email', autoComplete: 'email' })}
                        {field('mobileNumber', 'Mobile number (+91)', {
                          type: 'tel', maxLength: 10, autoComplete: 'tel-national', inputMode: 'numeric',
                          hint: 'Enter 10 digits, starting with 6, 7, 8 or 9.'
                        })}
                      </fieldset>
                      {!user && !isEmailAuthed() && (
                        <fieldset className="space-y-4">
                          <legend className="text-lg font-bold text-white mb-3">Create a password</legend>
                          {passwordFields()}
                        </fieldset>
                      )}

                      {/* Next Button */}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={handleNextStep}
                          className="w-full inline-flex items-center justify-center px-6 py-4 rounded-xl portal-primary text-white font-mono font-semibold text-xs uppercase tracking-wider transition-all duration-150 shadow-md hover:shadow-violet-600/30 cursor-pointer group"
                        >
                          <span>Continue</span>
                          <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {/* ====================================================================
                      STEP 2: ACADEMIC DETAILS
                      ==================================================================== */}
                  {currentStep === 2 && (
                    <motion.div
                      key="step2"
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-6"
                    >
                      <fieldset className="space-y-4">
                        <legend className="text-lg font-bold text-white mb-3">College and course</legend>
                        {field('collegeName', 'College name')}
                        {field('universityName', 'University name')}
                        <div className="grid sm:grid-cols-2 gap-4">
                          {field('branchName', 'Branch or specialization')}
                          {field('enrollmentNumber', 'Enrollment number')}
                        </div>
                      </fieldset>
                      <fieldset>
                        <legend className="text-lg font-bold text-white mb-3">Location</legend>
                        <div className="grid sm:grid-cols-2 gap-4">
                          {field('state', 'State')}
                          {field('city', 'City')}
                        </div>
                      </fieldset>

                      {/* Step 2 Buttons */}
                      <div className="flex items-center justify-between gap-2 pt-2">
                        <button
                          type="button"
                          onClick={handlePrevStep}
                          className="inline-flex items-center px-3 sm:px-5 py-3.5 rounded-xl bg-surface-1 hover:bg-surface-2 border border-white/10 text-neutral-200 font-mono text-xs uppercase tracking-wider transition-colors cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4 mr-1" />
                          <span>Back</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleNextStep}
                          className="inline-flex items-center px-6 py-3.5 rounded-xl portal-primary text-white font-mono font-semibold text-xs uppercase tracking-wider transition-all duration-150 shadow-md hover:shadow-violet-600/30 cursor-pointer group"
                        >
                          <span>Continue</span>
                          <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {/* ====================================================================
                      STEP 3: VERIFICATION (EMAIL OTP & ID CARD)
                      ==================================================================== */}
                  {currentStep === 3 && (
                    <motion.div
                      key="step3"
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-6"
                    >
                      <div className="space-y-4 [overflow-wrap:anywhere]">
                        <h2 className="text-lg font-bold text-white">Verify your email</h2>
                        {isEmailAuthed() ? (
                          <div role="status" className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-3 text-sm">
                            <CheckCircle2 className="w-5 h-5 shrink-0" />
                            <div>Email address verified<p className="text-neutral-200">{formData.email}</p></div>
                          </div>
                        ) : (
                          <>
                            {!emailSent ? (
                              <div className="space-y-4">
                                <p role="status" className="text-sm text-neutral-300">
                                  {verificationLoading ? 'Sending a code to ' : 'Send a code to '}
                                  <strong>{formData.email}</strong>
                                </p>
                                {needsPassword && passwordFields(true)}
                                {codeError && <FieldError id="otp-error">{codeError}</FieldError>}
                                <button
                                  type="button"
                                  onClick={handleSendVerificationEmail}
                                  disabled={verificationLoading || !formData.email}
                                  className="w-full py-3.5 rounded-xl bg-surface-2 hover:bg-surface-3 border border-accent-secondary/40 text-accent-secondary font-mono text-xs uppercase tracking-wider font-semibold transition-all duration-150 disabled:opacity-50 cursor-pointer shadow-sm flex items-center justify-center space-x-2"
                                >
                                  {verificationLoading ? (
                                    <>
                                      <span className="w-3.5 h-3.5 border-2 border-accent-secondary/30 border-t-accent-secondary rounded-full animate-spin" />
                                      <span>SENDING VERIFICATION CODE...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Mail className="w-4 h-4" />
                                      <span>{verificationError ? 'RETRY VERIFICATION CODE' : 'SEND VERIFICATION CODE'}</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-4">
                                <p role="status" className="text-sm text-neutral-300">
                                  Enter the {EMAIL_CODE_LENGTH}-digit code sent to <strong>{formData.email}</strong>.
                                </p>
                                <RegistrationField
                                  label="Verification code"
                                  name="otpInput"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  autoComplete="one-time-code"
                                  maxLength={EMAIL_CODE_LENGTH}
                                  value={otpInput}
                                  onChange={(e) => {
                                    setOtpInput(emailCodeDigits(e.target.value));
                                    setVerificationError('');
                                    setErrors(prev => ({ ...prev, emailVerification: undefined }));
                                  }}
                                  error={codeError}
                                />
                                {/* Verify OTP Button */}
                                <button
                                  type="button"
                                  onClick={handleVerifyOtp}
                                  disabled={otpVerifying || otpInput.trim().length !== EMAIL_CODE_LENGTH}
                                  className="w-full py-3.5 rounded-xl portal-primary text-white font-mono text-xs uppercase tracking-wider font-semibold transition-all duration-150 disabled:opacity-50 cursor-pointer shadow-md flex items-center justify-center space-x-2"
                                >
                                  {otpVerifying ? (
                                    <>
                                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                      <span>VERIFYING CODE...</span>
                                    </>
                                  ) : (
                                    <>
                                      <ShieldCheck className="w-4 h-4" />
                                      <span>VERIFY EMAIL</span>
                                    </>
                                  )}
                                </button>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                                  <span className="text-neutral-400">Didn't receive the code?</span>
                                  {resendCooldown > 0 ? (
                                    <span className="text-neutral-400 select-none">
                                      Resend in <strong className="text-accent-secondary font-mono">{resendCooldown}s</strong>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={handleSendVerificationEmail}
                                      disabled={verificationLoading}
                                      className="min-h-11 text-accent-secondary hover:text-white font-semibold underline uppercase tracking-wider cursor-pointer transition-colors"
                                    >
                                      RESEND CODE
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Step 3 Buttons */}
                      <div className="flex items-center justify-between gap-2 pt-2">
                        <button
                          type="button"
                          onClick={handlePrevStep}
                          className="inline-flex items-center px-3 sm:px-5 py-3.5 rounded-xl bg-surface-1 hover:bg-surface-2 border border-white/10 text-neutral-200 font-mono text-xs uppercase tracking-wider transition-colors cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4 mr-1" />
                          <span>Back</span>
                        </button>

                        {isEmailAuthed() && (
                          <button
                            type="button"
                            onClick={handleNextStep}
                            className="inline-flex items-center px-6 py-3.5 rounded-xl portal-primary text-white font-mono font-semibold text-xs uppercase tracking-wider transition-all duration-150 shadow-md hover:shadow-violet-600/30 cursor-pointer group"
                          >
                            <span>Continue</span>
                            <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {/* ====================================================================
                      STEP 4: NEW TEAM STEP (LEADER OR MEMBER)
                      ==================================================================== */}
                  {currentStep === 4 && (
                    <motion.div
                      key="step4"
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-6"
                    >
                      <fieldset>
                        <legend className="text-lg font-bold text-white mb-2">How are you participating?</legend>
                        <div className="divide-y divide-white/10">
                          {[
                            ['LEADER', 'Create a team', 'Get a code to invite up to five teammates.'],
                            ['MEMBER', 'Join a team', 'Enter the code your team leader shared with you.']
                          ].map(([role, title, description]) => (
                            <label key={role} className="flex items-start gap-3 py-4 cursor-pointer">
                              <input
                                type="radio"
                                name="teamRole"
                                value={role}
                                required
                                checked={formData.teamRole === role}
                                onChange={() => handleRoleSelect(role)}
                                aria-invalid={Boolean(errors.teamRole)}
                                aria-describedby={errors.teamRole ? 'team-role-error' : undefined}
                                className="mt-1 size-4 shrink-0 [color-scheme:dark] accent-accent-secondary cursor-pointer"
                              />
                              <span>
                                <span className="block text-base font-semibold text-white">{title}</span>
                                <span className="block mt-1 text-sm leading-relaxed text-neutral-300">{description}</span>
                              </span>
                            </label>
                          ))}
                        </div>
                        {errors.teamRole && <FieldError id="team-role-error">{errors.teamRole}</FieldError>}
                      </fieldset>

                      {formData.teamRole === 'LEADER' && field('teamName', 'Team name', {
                        hint: 'Use 2 to 50 characters.'
                      })}
                      {formData.teamRole === 'MEMBER' && field('teamCode', 'Team code', {
                        onChange: handleTeamCodeChange, maxLength: 10,
                        hint: 'For example, GCX-7F29KQ.'
                      })}

                      {/* Step 4 Buttons */}
                      <div className="flex items-center justify-between gap-2 pt-2">
                        <button
                          type="button"
                          onClick={handlePrevStep}
                          className="inline-flex items-center px-3 sm:px-5 py-3.5 rounded-xl bg-surface-1 hover:bg-surface-2 border border-white/10 text-neutral-200 font-mono text-xs uppercase tracking-wider transition-colors cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4 mr-1" />
                          <span>Back</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleNextStep}
                          className="inline-flex items-center px-6 py-3.5 rounded-xl portal-primary text-white font-mono font-semibold text-xs uppercase tracking-wider transition-all duration-150 shadow-md hover:shadow-violet-600/30 cursor-pointer group"
                        >
                          <span>Continue</span>
                          <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {/* ====================================================================
                      STEP 5: REVIEW SUMMARY & CONSENT
                      ==================================================================== */}
                  {currentStep === 5 && (
                    <motion.div
                      key="step5"
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-6"
                    >
                      <div className="space-y-4">
                        <h2 className="text-lg font-bold text-white">Review your details</h2>
                        {[
                          [1, 'Contact', [['Name', formData.name], ['Email', formData.email], ['Mobile', '+91 ' + formData.mobileNumber]]],
                          [2, 'Academic', [['College', formData.collegeName], ['University', formData.universityName],
                            ['Branch', formData.branchName], ['Enrollment', formData.enrollmentNumber],
                            ['State', formData.state], ['City', formData.city]]],
                          [4, 'Team', formData.teamRole === 'LEADER'
                            ? [['Role', 'Team leader'], ['Team name', formData.teamName]]
                            : [['Role', 'Team member'], ['Team code', formData.teamCode]]]
                        ].map(([step, title, rows]) => (
                          <section key={step} className="border-t border-white/10">
                            <div className="flex items-center justify-between">
                              <h3 className="font-semibold text-white">{title}</h3>
                              <button
                                type="button"
                                onClick={() => goToStep(step)}
                                aria-label={`Edit ${title.toLowerCase()} details`}
                                className="min-h-11 min-w-11 text-right text-sm text-accent-secondary underline cursor-pointer"
                              >
                                Edit
                              </button>
                            </div>
                            <dl className="space-y-2 text-sm">
                              {rows.map(([name, value]) => (
                                <div key={name} className="grid grid-cols-[35%_1fr] gap-2">
                                  <dt className="text-neutral-300">{name}</dt>
                                  <dd className="text-white [overflow-wrap:anywhere]">{value}</dd>
                                </div>
                              ))}
                            </dl>
                          </section>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-x-5 items-center border-t border-white/10 pt-2 text-sm">
                        <button
                          type="button"
                          onClick={() => setActiveModal('terms')}
                          className="text-accent-secondary hover:text-white underline cursor-pointer"
                        >
                          Terms &amp; Conditions
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveModal('rules')}
                          className="text-accent-secondary hover:text-white underline cursor-pointer"
                        >
                          Official Rules &amp; Regulations
                        </button>
                      </div>

                      {/* Checkbox 1: Terms & Conditions */}
                      <div className="space-y-1">
                        <label
                          htmlFor="acceptTerms"
                          className="flex items-start rounded-xl p-2.5 hover:bg-surface-1/60 transition-colors cursor-pointer group"
                        >
                          <div className="min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 -ml-2 -mt-1">
                            <input
                              type="checkbox"
                              id="acceptTerms"
                              name="acceptTerms"
                              checked={formData.acceptTerms}
                              required
                              aria-invalid={Boolean(errors.acceptTerms)}
                              aria-describedby={errors.acceptTerms ? 'acceptTerms-error' : undefined}
                              onChange={handleChange}
                              onBlur={handleBlur}
                              className="w-5 h-5 rounded-md border border-white/20 bg-surface-2 checked:bg-accent-primary checked:border-accent-primary focus:ring-2 focus:ring-accent-secondary focus:outline-none transition-colors cursor-pointer"
                            />
                          </div>

                          <div className="text-sm text-neutral-300 font-sans leading-relaxed pt-1 select-none">
                            I agree to the Terms &amp; Conditions and Official Rules &amp; Regulations
                            of Exxat × GCET Hackathon 2027. <span className="text-red-400">*</span>
                          </div>
                        </label>
                        {touched.acceptTerms && errors.acceptTerms && (
                          <FieldError id="acceptTerms-error">{errors.acceptTerms}</FieldError>
                        )}
                      </div>

                      {/* Checkbox 2: Communication Consent */}
                      <div className="space-y-1">
                        <label
                          htmlFor="consentUpdates"
                          className="flex items-start rounded-xl p-2.5 hover:bg-surface-1/60 transition-colors cursor-pointer group"
                        >
                          <div className="min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 -ml-2 -mt-1">
                            <input
                              type="checkbox"
                              id="consentUpdates"
                              name="consentUpdates"
                              checked={formData.consentUpdates}
                              required
                              aria-invalid={Boolean(errors.consentUpdates)}
                              aria-describedby={errors.consentUpdates ? 'consentUpdates-error' : undefined}
                              onChange={handleChange}
                              onBlur={handleBlur}
                              className="w-5 h-5 rounded-md border border-white/20 bg-surface-2 checked:bg-accent-primary checked:border-accent-primary focus:ring-2 focus:ring-accent-secondary focus:outline-none transition-colors cursor-pointer"
                            />
                          </div>

                          <div className="text-sm text-neutral-300 font-sans leading-relaxed pt-1 select-none">
                            I consent to receive important event updates, shortlist announcements, and mentorship schedules via WhatsApp and Email. <span className="text-red-400">*</span>
                          </div>
                        </label>
                        {touched.consentUpdates && errors.consentUpdates && (
                          <FieldError id="consentUpdates-error">{errors.consentUpdates}</FieldError>
                        )}
                      </div>

                      {apiError && (
                        <p id="registration-error" role="alert" className="text-sm text-neutral-200">
                          {apiError}
                        </p>
                      )}

                      {/* Step 5 Navigation & Submit */}
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                        <button
                          type="button"
                          onClick={handlePrevStep}
                          className="inline-flex items-center px-3 sm:px-5 py-3.5 rounded-xl bg-surface-1 hover:bg-surface-2 border border-white/10 text-neutral-200 font-mono text-xs uppercase tracking-wider transition-colors cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4 mr-1" />
                          <span>Back</span>
                        </button>

                        <button
                          type="submit"
                          disabled={status === 'loading'}
                          className="inline-flex items-center justify-center px-4 sm:px-8 py-3.5 rounded-xl portal-primary text-white font-mono font-bold text-xs uppercase tracking-wider transition-all duration-150 shadow-[0_0_25px_rgba(139,92,246,0.45)] hover:shadow-[0_0_35px_rgba(139,92,246,0.7)] cursor-pointer disabled:opacity-50 group"
                        >
                          {status === 'loading' ? (
                            <div className="flex items-center space-x-2">
                              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                              <span>Submitting…</span>
                            </div>
                          ) : (
                            <div className="flex items-center space-x-2">
                              <span>Register</span>
                              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                            </div>
                          )}
                        </button>
                      </div>

                    </motion.div>
                  )}

                </fieldset>
              </form>

            </div>
          )}

        </div>
      </main>

      {activeModal && <RegistrationPolicies active={activeModal} close={() => setActiveModal(null)} />}

    </div>
  );
}
