import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Source-level assertions on RegisterPage.
 *
 * These guard the mandatory-flow UI without needing a DOM renderer: the escape
 * affordance must be behind the registration-status decision, and the wizard
 * must not hard-code a route away from itself.
 *
 * Note: the actual enforcement is the route gate in lib/routeAccess.js (see
 * routeAccess.test.js). These tests confirm the UI does not offer a bypass and
 * does not regress into an unguarded link.
 */

const here = dirname(fileURLToPath(import.meta.url));
const registerSource = readFileSync(resolve(here, '../pages/RegisterPage.jsx'), 'utf8');
const authSource = readFileSync(resolve(here, '../pages/AuthPage.jsx'), 'utf8');
const stylesSource = readFileSync(resolve(here, '../index.css'), 'utf8');

describe('RegisterPage mandatory-flow UI', () => {
  it('never renders "Back to Dashboard" unguarded by registration status', () => {
    // The header exit link exists, but only inside the shouldShowDashboardExit
    // ternary. Verify the guard appears before the label with nothing but the
    // guarded markup in between.
    const guardIndex = registerSource.indexOf('shouldShowDashboardExit({ isRegistered }) ? (');
    const labelIndex = registerSource.indexOf('Back to Dashboard');

    expect(labelIndex).toBeGreaterThan(-1);
    expect(guardIndex).toBeGreaterThan(-1);
    expect(guardIndex).toBeLessThan(labelIndex);

    // The label must appear exactly once, so there is no second unguarded copy.
    expect(registerSource.match(/Back to Dashboard/g)).toHaveLength(1);
  });

  it('renders an empty header top-right while registration is incomplete', () => {
    // No "registration in progress" badge: the wizard header stays clean while
    // the candidate is mid-flow.
    expect(registerSource).not.toContain('Registration in progress');
  });

  it('does not render the authenticated email chip while incomplete', () => {
    // The email chip must live inside the isRegistered-guarded branch, so an
    // unregistered candidate sees a clean header.
    const guardIndex = registerSource.indexOf('shouldShowDashboardExit({ isRegistered }) ? (');
    const emailIndex = registerSource.indexOf('{user?.email ? (');

    expect(emailIndex).toBeGreaterThan(-1);
    expect(guardIndex).toBeGreaterThan(-1);
    expect(guardIndex).toBeLessThan(emailIndex);
  });

  it('gates every dashboard exit on registration status', () => {
    // Header exit link and the post-success return link are both conditional.
    const exitOccurrences = registerSource.match(/href="\/dashboard"/g) || [];
    expect(exitOccurrences.length).toBeGreaterThan(0);

    expect(registerSource).toContain('shouldShowDashboardExit({ isRegistered })');
  });

  it('routes an already-registered visitor away from the wizard on mount', () => {
    // GET /registration/me returning a record sends the user to /dashboard.
    expect(registerSource).toMatch(/registration\/me/);
    expect(registerSource).toMatch(/replaceState\(null, '', '\/dashboard'\)/);
  });

  it('refreshes registration status only after a confirmed success', () => {
    // refreshRegistration must be called inside the success branch, not before
    // the request, so the dashboard gate opens only on backend confirmation.
    const successIndex = registerSource.indexOf("if (response.ok && data.success)");
    const refreshIndex = registerSource.indexOf('await refreshRegistration()');
    expect(successIndex).toBeGreaterThan(-1);
    expect(refreshIndex).toBeGreaterThan(successIndex);
  });

  it('does not redirect to /dashboard before submission succeeds', () => {
    const beforeSuccess = registerSource.slice(0, registerSource.indexOf("if (response.ok && data.success)"));
    expect(beforeSuccess).not.toMatch(/pushState\(\{\}, '', '\/dashboard'\)/);
  });
});

describe('App route gate wiring', () => {
  const appSource = readFileSync(resolve(here, '../App.jsx'), 'utf8');

  it('delegates the decision to resolveRouteAccess', () => {
    expect(appSource).toContain('resolveRouteAccess');
    expect(appSource).toContain('registrationResolved');
  });

  it('redirects using replaceState so the blocked path leaves no history entry', () => {
    // A pushState-based redirect would let the browser Back button restore the
    // forbidden route.
    const redirectHelper = appSource.slice(
      appSource.indexOf('const redirectTo'),
      appSource.indexOf('const redirectTo') + 400
    );
    expect(redirectHelper).toContain('replaceState');
    expect(redirectHelper).not.toContain('pushState');
  });

  it('waits only when resolveRouteAccess reports a pending lookup', () => {
    // The gate must be driven by the decision function's waitForAuth flag, not
    // by a hand-rolled loading condition that ignored role.
    expect(appSource).toMatch(/if \(access\.waitForAuth\)/);
    expect(appSource).not.toMatch(/profileLoading \|\| !registrationResolved/);
  });

  it('passes the resolved role into the authorization decision', () => {
    expect(appSource).toMatch(/profileResolved: roleResolved/);
    expect(appSource).toMatch(/role,/);
  });

  it('routes post-login by role and registration state', () => {
    expect(appSource).toContain('getPostLoginDestination');
  });
});

describe('registration wizard step state preservation', () => {
  it('form state lives in a single formData object that step navigation never rewrites', () => {
    // Step changes only ever move the currentStep pointer. If any handler rebuilt
    // formData, moving between steps would silently discard entered data.
    const navStart = registerSource.indexOf('const goToStep = (stepIndex)');
    const navEnd = registerSource.indexOf('const handleSubmit = async');
    const navHandlers = registerSource.slice(navStart, navEnd);

    expect(navStart).toBeGreaterThan(-1);
    expect(navEnd).toBeGreaterThan(navStart);
    expect(navHandlers).not.toContain('setFormData');
  });

  it('goToStep only advances the step pointer and the furthest-reached marker', () => {
    const goToStep = registerSource.slice(
      registerSource.indexOf('const goToStep = (stepIndex)'),
      registerSource.indexOf('const handleNextStep')
    );
    expect(goToStep).toContain('setCurrentStep(stepIndex)');
    expect(goToStep).toContain('setMaxStepReached');
    expect(goToStep).not.toContain('setFormData');
  });

  it('the only full form reset is the explicit post-success start-over action', () => {
    // Exactly one wholesale setFormData({...}) literal exists, and it sits in the
    // status === 'success' block (the "register another candidate" control).
    // Everything else uses the functional setFormData(prev => ...) form.
    const resetCount = (registerSource.match(/setFormData\(\{/g) || []).length;
    expect(resetCount).toBe(1);

    // The reset must appear after the success branch opens, never before it.
    const successIndex = registerSource.indexOf("status === 'success' ? (");
    const resetIndex = registerSource.indexOf('setFormData({');
    expect(successIndex).toBeGreaterThan(-1);
    expect(resetIndex).toBeGreaterThan(successIndex);
  });
});

describe('login and registration form accessibility', () => {
  it('shows a visible keyboard focus indicator on interactive form controls', () => {
    expect(authSource).toContain('keyboard-focus-zone');
    expect(registerSource).toContain('keyboard-focus-zone');
    expect(stylesSource).toContain('.keyboard-focus-zone input:focus-visible');
    expect(stylesSource).toContain('outline-offset: 3px');
  });

  it('associates login field errors with their inputs and announces authentication errors', () => {
    expect(authSource).toContain('aria-describedby={errors.identifier ?');
    expect(authSource).toContain('id="identifier-error"');
    expect(authSource).toContain('aria-describedby={errors.password ?');
    expect(authSource).toContain('role="alert"');
  });

  it('labels fallback password inputs and keeps password visibility controls keyboard-accessible', () => {
    const controls = readFileSync(resolve(here, '../components/common/AccountControls.jsx'), 'utf8');
    expect(registerSource).toContain('needsPassword && passwordFields(true)');
    expect(registerSource).toContain("id={fallback ? 'fallback-password' : 'password'}");
    expect(registerSource).toContain("id={fallback ? 'fallback-confirm-password' : 'confirmPassword'}");
    expect(controls).toContain('htmlFor={props.id}');
    expect(controls).toContain("aria-label={`${visible ? 'Hide' : 'Show'} ${passwordLabel}`}");
    expect(controls).not.toContain('tabIndex={-1}');
    expect(registerSource).not.toContain('tabIndex={-1}');
  });
});

describe('registration wizard step navigation', () => {
  it('renders completed steps as clickable buttons', () => {
    expect(registerSource).toMatch(/<button[\s\S]{0,200}handleStepClick\(s\.num\)/);
  });

  it('labels each step button for assistive tech', () => {
    expect(registerSource).toContain("aria-label={`Go ${isPassed ? 'back ' : ''}to step ${s.num}: ${s.label}`}");
  });

  it('marks unreached steps inert rather than clickable', () => {
    expect(registerSource).toMatch(/const isClickable = isReached && !isCurrent;/);
    expect(registerSource).toContain('aria-disabled={!isReached}');
  });

  it('tracks the furthest completed step so future steps stay locked', () => {
    expect(registerSource).toContain('const [maxStepReached, setMaxStepReached] = useState(1)');
    // Forward navigation is gated on the furthest reached step.
    expect(registerSource).toMatch(/stepIndex <= maxStepReached && validateStep\(currentStep\)/);
  });

  it('restores the step indicator range from a persisted draft', () => {
    expect(registerSource).toMatch(/setMaxStepReached\(savedStep\)/);
  });

  it('keeps existing Back and Next handlers intact', () => {
    expect(registerSource).toContain('const handlePrevStep');
    expect(registerSource).toContain('const handleNextStep');
  });
});

describe('registration email verification', () => {
  it('automatically sends one verification code per email when step 3 opens', () => {
    const emailAuthCheck = registerSource.indexOf('const isEmailAuthed');
    const effectStart = registerSource.indexOf(
      'const targetEmail = (formData.email || \'\').trim().toLowerCase();',
      emailAuthCheck
    );
    const effectEnd = registerSource.indexOf('// Validate entire step before proceeding', effectStart);
    const autoSendEffect = registerSource.slice(effectStart, effectEnd);

    expect(autoSendEffect).toContain('currentStep !== 3');
    expect(autoSendEffect).toContain('emailRegex.test(targetEmail)');
    expect(autoSendEffect).toContain('autoVerificationEmails.current.has(targetEmail)');
    expect(autoSendEffect).toContain('autoVerificationEmails.current.add(targetEmail)');
    expect(autoSendEffect).toContain('void handleSendVerificationEmail()');
    expect(registerSource).toContain('if (verificationSendInFlight.current) return;');
  });
});

describe('registration consent and submission', () => {
  it('keeps consent out of both saved and restored drafts', () => {
    const restore = registerSource.slice(registerSource.indexOf('const savedDraft'), registerSource.indexOf('setMaxStepReached(savedStep)'));
    const persist = registerSource.slice(registerSource.indexOf('const safeDraft'), registerSource.indexOf('localStorage.setItem'));
    for (const draft of [restore, persist]) {
      expect(draft).toContain('collegeName');
      expect(draft).not.toMatch(/acceptTerms|consentUpdates|accountPasswords/);
    }
  });

  it('locks submission synchronously and unlocks after a failed request', () => {
    const submit = registerSource.slice(registerSource.indexOf('const handleSubmit = async'), registerSource.indexOf('const navigateToDashboard'));
    expect(submit).toMatch(/if \(submitting.current\) return;[\s\S]+submitting.current = true;[\s\S]+await supabase.auth.getSession/);
    expect(submit).toMatch(/finally \{\s+submitting.current = false;/);
  });
});
