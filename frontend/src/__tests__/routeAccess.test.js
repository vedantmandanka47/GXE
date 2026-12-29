import { describe, it, expect } from 'vitest';
import {
  resolveRouteAccess,
  shouldShowDashboardExit,
  normalizePath,
  isStaffRole,
  requiresCandidateRegistration,
  getPostLoginDestination,
  REGISTRATION_GATED_PATHS,
  STAFF_ROLES
} from '../lib/routeAccess';

/**
 * Route authorization is evaluated in three ordered concerns:
 *   1. authentication
 *   2. role/profile resolution
 *   3. candidate registration - only for candidate routes, only for USER role
 */

const CANDIDATE_REGISTERED = {
  isAuthenticated: true,
  role: 'USER',
  profileResolved: true,
  isRegistered: true,
  registrationResolved: true
};

const CANDIDATE_UNREGISTERED = {
  isAuthenticated: true,
  role: 'USER',
  profileResolved: true,
  isRegistered: false,
  registrationResolved: true
};

const ADMIN = {
  isAuthenticated: true,
  role: 'ADMIN',
  profileResolved: true,
  isRegistered: false,
  registrationResolved: true
};

const SUPERADMIN = {
  isAuthenticated: true,
  role: 'SUPER_ADMIN',
  profileResolved: true,
  isRegistered: false,
  registrationResolved: true
};

const ANONYMOUS = {
  isAuthenticated: false,
  authPending: false,
  role: 'USER',
  profileResolved: true,
  isRegistered: false,
  registrationResolved: true
};

describe('1. unauthenticated /login is allowed', () => {
  it('allows an unauthenticated visitor to stay on /login', () => {
    const access = resolveRouteAccess({ path: '/login', ...ANONYMOUS });
    expect(access.allow).toBe(true);
    expect(access.redirectTo).toBeNull();
    expect(access.reason).toBe('PUBLIC');
  });

  it('allows /signup for an unauthenticated visitor', () => {
    const access = resolveRouteAccess({ path: '/signup', ...ANONYMOUS });
    expect(access.allow).toBe(true);
  });

  it('allows /organizing-team for an unauthenticated visitor', () => {
    const access = resolveRouteAccess({ path: '/organizing-team', ...ANONYMOUS });
    expect(access.allow).toBe(true);
    expect(access.redirectTo).toBeNull();
    expect(access.reason).toBe('PUBLIC');
  });

  it('never redirects /login to /register while unauthenticated', () => {
    for (const path of ['/login', '/signup']) {
      const access = resolveRouteAccess({ path, ...ANONYMOUS });
      expect(access.redirectTo).not.toBe('/register');
    }
  });
});

describe('2. unauthenticated protected routes go to /login', () => {
  it('redirects /dashboard to /login', () => {
    const access = resolveRouteAccess({ path: '/dashboard', ...ANONYMOUS });
    expect(access.allow).toBe(false);
    expect(access.redirectTo).toBe('/login');
    expect(access.reason).toBe('UNAUTHENTICATED');
  });

  it('redirects /admin and /superadmin to /login', () => {
    expect(resolveRouteAccess({ path: '/admin', ...ANONYMOUS }).redirectTo).toBe('/login');
    expect(resolveRouteAccess({ path: '/superadmin', ...ANONYMOUS }).redirectTo).toBe('/login');
  });

  it('waits instead of redirecting while the session is still being restored on protected routes', () => {
    const access = resolveRouteAccess({
      path: '/dashboard',
      isAuthenticated: false,
      authPending: true
    });
    expect(access.waitForAuth).toBe(true);
    expect(access.redirectTo).toBeNull();
  });

  it('allows public routes to render immediately while auth is pending', () => {
    for (const path of ['/', '/login', '/register', '/reset-password', '/signup', '/organizing-team']) {
      const access = resolveRouteAccess({
        path,
        isAuthenticated: false,
        authPending: true
      });
      expect(access.allow).toBe(true);
      expect(access.waitForAuth).toBe(false);
      expect(access.redirectTo).toBeNull();
    }
  });
});

describe('3. authenticated unregistered candidate is gated to /register', () => {
  it('redirects /dashboard to /register', () => {
    const access = resolveRouteAccess({ path: '/dashboard', ...CANDIDATE_UNREGISTERED });
    expect(access.allow).toBe(false);
    expect(access.redirectTo).toBe('/register');
    expect(access.reason).toBe('REGISTRATION_INCOMPLETE');
  });

  it('redirects /team to /register', () => {
    expect(resolveRouteAccess({ path: '/team', ...CANDIDATE_UNREGISTERED }).redirectTo)
      .toBe('/register');
  });

  it('allows the wizard itself', () => {
    const access = resolveRouteAccess({ path: '/register', ...CANDIDATE_UNREGISTERED });
    expect(access.allow).toBe(true);
  });

  it('covers trailing-slash and uppercase URL entry', () => {
    expect(resolveRouteAccess({ path: '/dashboard/', ...CANDIDATE_UNREGISTERED }).redirectTo)
      .toBe('/register');
    expect(resolveRouteAccess({ path: '/DASHBOARD', ...CANDIDATE_UNREGISTERED }).redirectTo)
      .toBe('/register');
  });
});

describe('4. authenticated registered candidate reaches /dashboard', () => {
  it('allows /dashboard', () => {
    const access = resolveRouteAccess({ path: '/dashboard', ...CANDIDATE_REGISTERED });
    expect(access.allow).toBe(true);
    expect(access.redirectTo).toBeNull();
  });

  it('allows /team', () => {
    expect(resolveRouteAccess({ path: '/team', ...CANDIDATE_REGISTERED }).allow).toBe(true);
  });

  it('waits rather than bouncing when registration status is unresolved', () => {
    const access = resolveRouteAccess({
      path: '/dashboard',
      isAuthenticated: true,
      role: 'USER',
      profileResolved: true,
      isRegistered: false,
      registrationResolved: false
    });
    expect(access.waitForAuth).toBe(true);
    expect(access.redirectTo).toBeNull();
  });
});

describe('5. authenticated admin is never registration-gated', () => {
  it('allows /admin without a registration record', () => {
    const access = resolveRouteAccess({ path: '/admin', ...ADMIN });
    expect(access.allow).toBe(true);
    expect(access.redirectTo).not.toBe('/register');
  });

  it('does not redirect an admin to /register even with isRegistered false', () => {
    const access = resolveRouteAccess({
      path: '/admin',
      isAuthenticated: true,
      role: 'ADMIN',
      profileResolved: true,
      isRegistered: false,
      registrationResolved: true
    });
    expect(access.redirectTo).not.toBe('/register');
  });

  it('reports admin as staff and exempt from the candidate gate', () => {
    expect(isStaffRole('ADMIN')).toBe(true);
    expect(requiresCandidateRegistration('/dashboard', 'ADMIN')).toBe(false);
    expect(requiresCandidateRegistration('/team', 'ADMIN')).toBe(false);
  });
});

describe('6. authenticated superadmin is never registration-gated', () => {
  it('allows /superadmin without a registration record', () => {
    const access = resolveRouteAccess({ path: '/superadmin', ...SUPERADMIN });
    expect(access.allow).toBe(true);
    expect(access.redirectTo).not.toBe('/register');
  });

  it('reports superadmin as staff and exempt from the candidate gate', () => {
    expect(isStaffRole('SUPER_ADMIN')).toBe(true);
    expect(requiresCandidateRegistration('/dashboard', 'SUPER_ADMIN')).toBe(false);
  });

  it('does not treat a candidate role as staff', () => {
    expect(isStaffRole('USER')).toBe(false);
    expect(requiresCandidateRegistration('/dashboard', 'USER')).toBe(true);
  });
});

describe('7. staff must not redirect to /register while state is unresolved', () => {
  it('waits for role resolution without redirecting a superadmin to /register', () => {
    const access = resolveRouteAccess({
      path: '/superadmin',
      isAuthenticated: true,
      authPending: false,
      role: 'USER', // provisional default before the profile lookup lands
      profileResolved: false,
      isRegistered: false,
      registrationResolved: false
    });
    expect(access.waitForAuth).toBe(true);
    expect(access.redirectTo).toBeNull();
  });

  it('waits for role resolution without redirecting an admin to /register', () => {
    const access = resolveRouteAccess({
      path: '/admin',
      isAuthenticated: true,
      authPending: false,
      role: 'USER',
      profileResolved: false,
      isRegistered: false,
      registrationResolved: false
    });
    expect(access.waitForAuth).toBe(true);
    expect(access.redirectTo).toBeNull();
  });

  it('does not wait on registration status for a resolved staff role', () => {
    const access = resolveRouteAccess({
      path: '/superadmin',
      isAuthenticated: true,
      role: 'SUPER_ADMIN',
      profileResolved: true,
      isRegistered: false,
      registrationResolved: false
    });
    expect(access.waitForAuth).toBe(false);
    expect(access.allow).toBe(true);
  });
});

/**
 * Regression suite for P0-2: staff must never be blocked by the candidate
 * registration-status lookup.
 *
 * AuthContext sets registrationStatus='error' on any network failure, backend
 * 5xx, or timeout from GET /registration/me. Staff have no candidate
 * registration record, so that call is meaningless for them - and the
 * registration-status branches previously ran BEFORE the staff exemption,
 * locking admins out of their own consoles.
 */
describe('8. staff are never blocked by registration-status lookup failure', () => {
  // Fixture exactly as AuthContext produces it when GET /registration/me fails.
  const staffApiError = (role, path) => ({
    path,
    isAuthenticated: true,
    authPending: false,
    role,
    profileResolved: true,
    isRegistered: false,        // status !== 'registered'
    registrationStatus: 'error',
    registrationResolved: true  // 'error' !== 'unknown'
  });

  // Fixture as AuthContext produces it while the lookup is still in flight.
  const staffStatusUnknown = (role, path) => ({
    path,
    isAuthenticated: true,
    authPending: false,
    role,
    profileResolved: true,
    isRegistered: false,
    registrationStatus: 'unknown',
    registrationResolved: false
  });

  it('1. ADMIN + registration status error -> allowed to /admin', () => {
    const access = resolveRouteAccess(staffApiError('ADMIN', '/admin'));
    expect(access.allow).toBe(true);
    expect(access.redirectTo).toBeNull();
    expect(access.waitForAuth).toBe(false);
    expect(access.hasError).toBeFalsy();
  });

  it('2. SUPER_ADMIN + registration status error -> allowed to /superadmin', () => {
    const access = resolveRouteAccess(staffApiError('SUPER_ADMIN', '/superadmin'));
    expect(access.allow).toBe(true);
    expect(access.redirectTo).toBeNull();
    expect(access.waitForAuth).toBe(false);
    expect(access.hasError).toBeFalsy();
  });

  it('3. ADMIN + registration status unknown -> does not redirect to /register', () => {
    const access = resolveRouteAccess(staffStatusUnknown('ADMIN', '/admin'));
    expect(access.redirectTo).not.toBe('/register');
    expect(access.allow).toBe(true);
    expect(access.waitForAuth).toBe(false);
  });

  it('4. SUPER_ADMIN + registration status unknown -> does not redirect to /register', () => {
    const access = resolveRouteAccess(staffStatusUnknown('SUPER_ADMIN', '/superadmin'));
    expect(access.redirectTo).not.toBe('/register');
    expect(access.allow).toBe(true);
    expect(access.waitForAuth).toBe(false);
  });

  it('never surfaces the registration error screen for staff', () => {
    for (const role of ['ADMIN', 'SUPER_ADMIN']) {
      const path = role === 'ADMIN' ? '/admin' : '/superadmin';
      const access = resolveRouteAccess(staffApiError(role, path));
      expect(access.hasError).toBeFalsy();
    }
  });

  it('never makes staff wait indefinitely for registration status', () => {
    // Even with the lookup permanently stuck in 'unknown', staff must proceed.
    const access = resolveRouteAccess({
      path: '/superadmin',
      isAuthenticated: true,
      authPending: false,
      role: 'SUPER_ADMIN',
      profileResolved: true,
      isRegistered: false,
      registrationStatus: 'unknown',
      registrationResolved: false
    });
    expect(access.waitForAuth).toBe(false);
    expect(access.allow).toBe(true);
  });

  it('still applies role authorization to staff: ADMIN cannot reach /superadmin', () => {
    // Exempting staff from the *registration* gate must not exempt them from
    // the role gate.
    const access = resolveRouteAccess(staffApiError('ADMIN', '/superadmin'));
    expect(access.allow).toBe(false);
    expect(access.redirectTo).toBe('/admin');
  });

  it.each([[ADMIN, '/admin'], [SUPERADMIN, '/superadmin']])(
    'routes staff without a participant profile to their own console (%s)',
    (account, destination) => {
      for (const path of ['/dashboard/', '/team']) {
        const access = resolveRouteAccess({ ...account, path, registrationStatus: 'not_required' });
        expect(access).toMatchObject({ allow: false, waitForAuth: false, redirectTo: destination });
      }
      expect(resolveRouteAccess({ ...account, path: destination }).allow).toBe(true);
    }
  );

  it('still sends staff away from candidate auth routes', () => {
    const admin = resolveRouteAccess(staffApiError('ADMIN', '/register'));
    expect(admin.redirectTo).toBe('/admin');
    const superadmin = resolveRouteAccess(staffApiError('SUPER_ADMIN', '/login'));
    expect(superadmin.redirectTo).toBe('/superadmin');
  });

  it('5. USER + registration status error -> candidate behaviour is preserved', () => {
    const access = resolveRouteAccess({
      path: '/dashboard',
      isAuthenticated: true,
      authPending: false,
      role: 'USER',
      profileResolved: true,
      isRegistered: false,
      registrationStatus: 'error',
      registrationResolved: true
    });
    // A candidate's access genuinely depends on this status, so the existing
    // blocked-with-retry behaviour must be unchanged.
    expect(access.hasError).toBe(true);
    expect(access.redirectTo).toBeNull();
    expect(access.allow).toBe(false);
  });

  it('5b. USER + registration error at /register also surfaces the error', () => {
    const access = resolveRouteAccess({
      path: '/register',
      isAuthenticated: true,
      authPending: false,
      role: 'USER',
      profileResolved: true,
      isRegistered: false,
      registrationStatus: 'error',
      registrationResolved: true
    });
    expect(access.hasError).toBe(true);
  });

  it('6. USER + unregistered -> /register', () => {
    const access = resolveRouteAccess({
      path: '/dashboard',
      isAuthenticated: true,
      authPending: false,
      role: 'USER',
      profileResolved: true,
      isRegistered: false,
      registrationStatus: 'unregistered',
      registrationResolved: true
    });
    expect(access.redirectTo).toBe('/register');
    expect(access.allow).toBe(false);
  });

  it('6b. USER + unregistered is still allowed to open the wizard', () => {
    const access = resolveRouteAccess({
      path: '/register',
      isAuthenticated: true,
      authPending: false,
      role: 'USER',
      profileResolved: true,
      isRegistered: false,
      registrationStatus: 'unregistered',
      registrationResolved: true
    });
    expect(access.allow).toBe(true);
  });

  it('7. USER + registered -> dashboard allowed, /admin denied', () => {
    const dashboard = resolveRouteAccess({
      path: '/dashboard',
      isAuthenticated: true,
      authPending: false,
      role: 'USER',
      profileResolved: true,
      isRegistered: true,
      registrationStatus: 'registered',
      registrationResolved: true
    });
    expect(dashboard.allow).toBe(true);

    const adminAttempt = resolveRouteAccess({
      path: '/admin',
      isAuthenticated: true,
      authPending: false,
      role: 'USER',
      profileResolved: true,
      isRegistered: true,
      registrationStatus: 'registered',
      registrationResolved: true
    });
    expect(adminAttempt.redirectTo).toBe('/dashboard');
  });

  it('7b. USER + unresolved registration waits rather than granting access', () => {
    const access = resolveRouteAccess({
      path: '/dashboard',
      isAuthenticated: true,
      authPending: false,
      role: 'USER',
      profileResolved: true,
      isRegistered: false,
      registrationStatus: 'unknown',
      registrationResolved: false
    });
    expect(access.waitForAuth).toBe(true);
    expect(access.redirectTo).toBeNull();
  });

  it('8. unauthenticated protected route -> /login (unchanged)', () => {
    const admin = resolveRouteAccess({
      path: '/admin',
      isAuthenticated: false,
      authPending: false
    });
    expect(admin.redirectTo).toBe('/login');

    const dashboard = resolveRouteAccess({
      path: '/dashboard',
      isAuthenticated: false,
      authPending: false
    });
    expect(dashboard.redirectTo).toBe('/login');

    // Unauthenticated is still checked before anything staff-related.
    expect(resolveRouteAccess({ path: '/superadmin', isAuthenticated: false, authPending: false }).redirectTo)
      .toBe('/login');
    expect(resolveRouteAccess({ path: '/login', isAuthenticated: false, authPending: false }).allow)
      .toBe(true);
  });

  it('still waits for role resolution before trusting a provisional role', () => {
    // role is still the 'USER' default because /me has not answered yet, so the
    // staff branch cannot be trusted and nothing may be redirected.
    const access = resolveRouteAccess({
      path: '/superadmin',
      isAuthenticated: true,
      authPending: false,
      role: 'USER',
      profileResolved: false,
      isRegistered: false,
      registrationStatus: 'error',
      registrationResolved: true
    });
    expect(access.waitForAuth).toBe(true);
    expect(access.redirectTo).toBeNull();
  });
});

describe('post-login destination', () => {
  it('sends an unregistered candidate to /register', () => {
    expect(getPostLoginDestination({ role: 'USER', isRegistered: false })).toBe('/register');
    expect(getPostLoginDestination({ role: 'USER', registrationStatus: 'unregistered' })).toBe('/register');
  });

  it('sends a registered candidate to /dashboard', () => {
    expect(getPostLoginDestination({ role: 'USER', isRegistered: true })).toBe('/dashboard');
    expect(getPostLoginDestination({ role: 'USER', registrationStatus: 'registered' })).toBe('/dashboard');
  });

  it('returns null when candidate registration state is unknown or error', () => {
    expect(getPostLoginDestination({ role: 'USER', registrationStatus: 'unknown' })).toBeNull();
    expect(getPostLoginDestination({ role: 'USER', registrationStatus: 'error' })).toBeNull();
    expect(getPostLoginDestination({ role: 'USER' })).toBeNull();
  });

  it('sends admin to /admin regardless of registration state', () => {
    expect(getPostLoginDestination({ role: 'ADMIN', isRegistered: false })).toBe('/admin');
    expect(getPostLoginDestination({ role: 'ADMIN', isRegistered: true })).toBe('/admin');
  });

  it('sends superadmin to /superadmin regardless of registration state', () => {
    expect(getPostLoginDestination({ role: 'SUPER_ADMIN', isRegistered: false })).toBe('/superadmin');
    expect(getPostLoginDestination({ role: 'SUPER_ADMIN', isRegistered: true })).toBe('/superadmin');
  });
});

describe('wizard exit affordance', () => {
  it('hides the dashboard exit for an unregistered candidate', () => {
    expect(shouldShowDashboardExit({ isRegistered: false, role: 'USER' })).toBe(false);
  });

  it('hides the dashboard exit while registration state is unknown', () => {
    expect(shouldShowDashboardExit({ isRegistered: undefined, role: 'USER' })).toBe(false);
  });

  it('offers the dashboard exit once a candidate is registered', () => {
    expect(shouldShowDashboardExit({ isRegistered: true, role: 'USER' })).toBe(true);
  });

  it('treats staff as never being wizard candidates', () => {
    expect(shouldShowDashboardExit({ isRegistered: false, role: 'ADMIN' })).toBe(true);
    expect(shouldShowDashboardExit({ isRegistered: false, role: 'SUPER_ADMIN' })).toBe(true);
  });
});

describe('invariants', () => {
  it('gates exactly the candidate-facing routes', () => {
    expect(REGISTRATION_GATED_PATHS).toEqual(['/dashboard', '/team']);
  });

  it('lists exactly the staff roles', () => {
    expect(STAFF_ROLES).toEqual(['ADMIN', 'SUPER_ADMIN']);
  });

  it('normalizes paths consistently', () => {
    expect(normalizePath('/dashboard')).toBe('/dashboard');
    expect(normalizePath('/dashboard/')).toBe('/dashboard');
    expect(normalizePath('/')).toBe('/');
    expect(normalizePath('')).toBe('/');
  });
});
