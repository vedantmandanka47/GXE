/**
 * Route access decisions.
 *
 * Kept as pure functions so the authorization rules can be unit tested without a
 * DOM, and so App.jsx contains no inline branching that could drift from the
 * tested behaviour.
 *
 * The decision is deliberately evaluated in ordered concerns:
 *
 *   1. Authentication      - is there a Supabase session?
 *   2. Role resolution     - is the authoritative AppUser role known yet?
 *   3. Staff role check    - is this an ADMIN / SUPER_ADMIN?
 *   4. Candidate registration - ONLY for USER-role users on candidate routes.
 *
 * The staff check must precede the candidate registration checks. Staff
 * accounts are organisational and have no candidate registration record by
 * design, so a failed or unresolved GET /registration/me must never block
 * them. Applying candidate concerns first caused a transient backend or
 * network failure to lock admins out of their own consoles.
 *
 * "Registered" is never inferred from a Supabase account or a verified email -
 * only from the application's own registration data source
 * (GET /api/v1/registration/me, surfaced by AuthContext).
 */

/** Roles that operate the portal rather than applying as candidates. */
export const STAFF_ROLES = ['ADMIN', 'SUPER_ADMIN'];

/** Evaluator roles that evaluate hackathon rounds. */
export const EVALUATOR_ROLES = ['EVALUATOR_L1', 'EVALUATOR_L2'];

/**
 * Candidate-facing routes that additionally require a completed registration.
 * These are the ONLY routes subject to the candidate registration gate.
 */
export const REGISTRATION_GATED_PATHS = ['/dashboard', '/team'];

/** Routes reachable without any authentication. */
export const PUBLIC_PATHS = ['/', '/register', '/signup', '/reset-password', '/login', '/organizing-team'];

export function normalizePath(pathname) {
  return String(pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
}

export function isStaffRole(role) {
  return STAFF_ROLES.includes(role);
}

export function isEvaluatorRole(role) {
  return EVALUATOR_ROLES.includes(role);
}

/**
 * True when this route requires a completed candidate registration.
 * Staff and Evaluator roles are never subject to it.
 */
export function requiresCandidateRegistration(path, role) {
  if (isStaffRole(role) || isEvaluatorRole(role)) return false;
  return REGISTRATION_GATED_PATHS.includes(normalizePath(path));
}

/**
 * The route a user should land on immediately after authenticating.
 *
 * Staff and Evaluators go to their own consoles regardless of registration state.
 * A candidate goes to the wizard when unregistered and the dashboard once registered.
 */
export function getPostLoginDestination({ role, isRegistered, registrationStatus }) {
  if (role === 'SUPER_ADMIN') return '/superadmin';
  if (role === 'ADMIN') return '/admin';
  if (isEvaluatorRole(role)) return '/evaluator';

  let status = registrationStatus;
  if (!status && isRegistered !== undefined) {
    status = isRegistered ? 'registered' : 'unregistered';
  }

  if (status === 'registered') return '/dashboard';
  if (status === 'unregistered') return '/register';
  return null;
}

/**
 * Decide where a request for `path` should be allowed to go.
 *
 * @param {Object} params
 * @param {string} params.path - Requested pathname
 * @param {boolean} params.isAuthenticated - Supabase session + user present
 * @param {boolean} params.authPending - Session restore still in progress
 * @param {string} params.role - Authoritative AppUser role ('USER' | 'ADMIN' | 'SUPER_ADMIN')
 * @param {boolean} params.profileResolved - Role/profile lookup has completed
 * @param {boolean} [params.isRegistered] - Backend confirmed a registration record
 * @param {string} [params.registrationStatus] - 'unknown' | 'registered' | 'unregistered' | 'error'
 * @param {boolean} [params.registrationResolved] - Registration lookup has completed
 * @returns {{ allow: boolean, redirectTo: string|null, waitForAuth: boolean, hasError?: boolean, reason: string }}
 */
export function resolveRouteAccess({
  path,
  isAuthenticated,
  authPending = false,
  role = 'USER',
  profileResolved = true,
  isRegistered,
  registrationStatus,
  registrationResolved = true
}) {
  const normalizedPath = normalizePath(path);
  const isPublicPath = PUBLIC_PATHS.includes(normalizedPath);

  // --- Concern 1: Authentication Loading ----------------------------------
  if (authPending) {
    if (isPublicPath) {
      return { allow: true, redirectTo: null, waitForAuth: false, reason: 'PUBLIC' };
    }
    return { allow: false, redirectTo: null, waitForAuth: true, reason: 'AUTH_LOADING' };
  }

  // --- Concern 2: Unauthenticated Visitor ---------------------------------
  if (!isAuthenticated) {
    if (isPublicPath) {
      return { allow: true, redirectTo: null, waitForAuth: false, reason: 'PUBLIC' };
    }
    return { allow: false, redirectTo: '/login', waitForAuth: false, reason: 'UNAUTHENTICATED' };
  }

  // --- Concern 3: Authenticated User Data Loading --------------------------
  if (!profileResolved) {
    if (isPublicPath) {
      return { allow: true, redirectTo: null, waitForAuth: false, reason: 'PUBLIC' };
    }
    return { allow: false, redirectTo: null, waitForAuth: true, reason: 'PROFILE_LOADING' };
  }

  // Resolve effective status from isRegistered / registrationStatus / registrationResolved
  let effectiveStatus = registrationStatus;
  let userIsRegistered = false;

  if (isRegistered !== undefined) {
    userIsRegistered = Boolean(isRegistered);
    if (!effectiveStatus) {
      effectiveStatus = userIsRegistered ? 'registered' : (registrationResolved ? 'unregistered' : 'unknown');
    }
  } else if (effectiveStatus === 'registered') {
    userIsRegistered = true;
  }

  // --- Concern 4: Staff Roles (ADMIN & SUPER_ADMIN) ------------------------
  //
  // Evaluated BEFORE the candidate registration concerns below.
  //
  // Staff accounts are organisational: they have no candidate registration
  // record by design, so candidate registration status is meaningless for them.
  // Resolving it first would make a transient GET /registration/me failure
  // (network error, backend 5xx, timeout) block an ADMIN or SUPER_ADMIN from
  // their own console - see the API_ERROR branch below, which must therefore
  // apply to candidates only.
  if (isStaffRole(role)) {
    const staffDestination = role === 'SUPER_ADMIN' ? '/superadmin' : '/admin';

    if (['/login', '/register', '/signup'].includes(normalizedPath) || REGISTRATION_GATED_PATHS.includes(normalizedPath)) {
      return { allow: false, redirectTo: staffDestination, waitForAuth: false, reason: 'STAFF_REDIRECT' };
    }

    if (normalizedPath === '/superadmin') {
      if (role === 'SUPER_ADMIN') return { allow: true, redirectTo: null, waitForAuth: false, reason: 'ALLOWED' };
      return { allow: false, redirectTo: '/admin', waitForAuth: false, reason: 'ROLE_MISMATCH' };
    }

    if (normalizedPath === '/admin') {
      return { allow: true, redirectTo: null, waitForAuth: false, reason: 'ALLOWED' };
    }

    if (normalizedPath === '/evaluator') {
      return { allow: false, redirectTo: staffDestination, waitForAuth: false, reason: 'ROLE_MISMATCH' };
    }

    return { allow: true, redirectTo: null, waitForAuth: false, reason: 'ALLOWED' };
  }

  // --- Concern 4.5: Evaluator Roles (EVALUATOR_L1 & EVALUATOR_L2) -----------
  if (isEvaluatorRole(role)) {
    if (['/login', '/register', '/signup', '/admin', '/superadmin', '/dashboard', '/team'].includes(normalizedPath)) {
      return { allow: false, redirectTo: '/evaluator', waitForAuth: false, reason: 'EVALUATOR_REDIRECT' };
    }

    if (normalizedPath === '/evaluator') {
      return { allow: true, redirectTo: null, waitForAuth: false, reason: 'ALLOWED' };
    }

    return { allow: true, redirectTo: null, waitForAuth: false, reason: 'ALLOWED' };
  }

  // --- Concern 5: Candidate registration loading (candidates only) --------
  //
  // Staff returned above, so a candidate must have registration status resolved
  // before any decision is made - waiting is safer than granting access, and
  // safer than bouncing a registered user into the wizard.
  if (effectiveStatus === 'unknown' || (!registrationResolved && isRegistered === undefined)) {
    if (isPublicPath) {
      return { allow: true, redirectTo: null, waitForAuth: false, reason: 'PUBLIC' };
    }
    return { allow: false, redirectTo: null, waitForAuth: true, reason: 'REGISTRATION_LOADING' };
  }

  // --- Concern 6: API Error State (candidates only) ------------------------
  //
  // A failed registration-status lookup blocks a candidate because their access
  // genuinely depends on that status. It must never apply to staff.
  if (effectiveStatus === 'error') {
    if (['/', '/login', '/reset-password'].includes(normalizedPath)) {
      return { allow: true, redirectTo: null, waitForAuth: false, reason: 'PUBLIC' };
    }
    return { allow: false, redirectTo: null, waitForAuth: false, hasError: true, reason: 'API_ERROR' };
  }

  // --- Concern 7: Candidate Users (USER role) ------------------------------
  if (userIsRegistered || effectiveStatus === 'registered') {
    if (['/login', '/register', '/signup'].includes(normalizedPath)) {
      return { allow: false, redirectTo: '/dashboard', waitForAuth: false, reason: 'ALREADY_REGISTERED' };
    }
    if (['/admin', '/superadmin', '/evaluator'].includes(normalizedPath)) {
      return { allow: false, redirectTo: '/dashboard', waitForAuth: false, reason: 'ROLE_MISMATCH' };
    }
    return { allow: true, redirectTo: null, waitForAuth: false, reason: 'ALLOWED' };
  }

  if (effectiveStatus === 'unregistered') {
    if (['/admin', '/superadmin', '/evaluator'].includes(normalizedPath)) {
      return { allow: false, redirectTo: '/register', waitForAuth: false, reason: 'ROLE_MISMATCH' };
    }
    if (normalizedPath === '/register') {
      return { allow: true, redirectTo: null, waitForAuth: false, reason: 'ALLOWED' };
    }
    return { allow: false, redirectTo: '/register', waitForAuth: false, reason: 'REGISTRATION_INCOMPLETE' };
  }

  return { allow: true, redirectTo: null, waitForAuth: false, reason: 'ALLOWED' };
}

/**
 * True when the registration wizard must not offer a route away from itself.
 * The wizard is mandatory until registration succeeds, so no dashboard link is
 * rendered while the candidate is unregistered.
 */
export function shouldShowDashboardExit({ isRegistered, role }) {
  if (isStaffRole(role) || isEvaluatorRole(role)) return true;
  return isRegistered === true;
}
