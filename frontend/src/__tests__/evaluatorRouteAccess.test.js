import { describe, it, expect } from 'vitest';
import {
  resolveRouteAccess,
  isEvaluatorRole,
  requiresCandidateRegistration,
  getPostLoginDestination,
  EVALUATOR_ROLES
} from '../lib/routeAccess';

describe('Evaluator Role Routing & Route Access', () => {
  it('correctly identifies evaluator roles', () => {
    expect(isEvaluatorRole('EVALUATOR_L1')).toBe(true);
    expect(isEvaluatorRole('EVALUATOR_L2')).toBe(true);
    expect(isEvaluatorRole('USER')).toBe(false);
    expect(isEvaluatorRole('ADMIN')).toBe(false);
    expect(isEvaluatorRole('SUPER_ADMIN')).toBe(false);
    expect(EVALUATOR_ROLES).toContain('EVALUATOR_L1');
    expect(EVALUATOR_ROLES).toContain('EVALUATOR_L2');
  });

  it('exempts evaluators from candidate registration requirement', () => {
    expect(requiresCandidateRegistration('/dashboard', 'EVALUATOR_L1')).toBe(false);
    expect(requiresCandidateRegistration('/team', 'EVALUATOR_L2')).toBe(false);
    expect(requiresCandidateRegistration('/evaluator', 'EVALUATOR_L1')).toBe(false);
  });

  it('determines post-login destination as /evaluator for evaluator roles', () => {
    expect(getPostLoginDestination({ role: 'EVALUATOR_L1' })).toBe('/evaluator');
    expect(getPostLoginDestination({ role: 'EVALUATOR_L2' })).toBe('/evaluator');
  });

  it('allows authenticated EVALUATOR_L1 and EVALUATOR_L2 on /evaluator', () => {
    const accessL1 = resolveRouteAccess({
      path: '/evaluator',
      isAuthenticated: true,
      role: 'EVALUATOR_L1',
      profileResolved: true
    });
    expect(accessL1.allow).toBe(true);
    expect(accessL1.redirectTo).toBeNull();

    const accessL2 = resolveRouteAccess({
      path: '/evaluator',
      isAuthenticated: true,
      role: 'EVALUATOR_L2',
      profileResolved: true
    });
    expect(accessL2.allow).toBe(true);
    expect(accessL2.redirectTo).toBeNull();
  });

  it('redirects evaluators away from candidate and admin consoles to /evaluator', () => {
    ['/admin', '/superadmin', '/dashboard', '/team', '/login', '/register'].forEach((path) => {
      const access = resolveRouteAccess({
        path,
        isAuthenticated: true,
        role: 'EVALUATOR_L1',
        profileResolved: true
      });
      expect(access.allow).toBe(false);
      expect(access.redirectTo).toBe('/evaluator');
    });
  });

  it('prevents candidates (USER) from accessing /evaluator', () => {
    const registeredCandidate = resolveRouteAccess({
      path: '/evaluator',
      isAuthenticated: true,
      role: 'USER',
      profileResolved: true,
      isRegistered: true,
      registrationResolved: true
    });
    expect(registeredCandidate.allow).toBe(false);
    expect(registeredCandidate.redirectTo).toBe('/dashboard');

    const unregisteredCandidate = resolveRouteAccess({
      path: '/evaluator',
      isAuthenticated: true,
      role: 'USER',
      profileResolved: true,
      isRegistered: false,
      registrationResolved: true
    });
    expect(unregisteredCandidate.allow).toBe(false);
    expect(unregisteredCandidate.redirectTo).toBe('/register');
  });

  it('prevents staff from accessing /evaluator and redirects them to their console', () => {
    const adminAccess = resolveRouteAccess({
      path: '/evaluator',
      isAuthenticated: true,
      role: 'ADMIN',
      profileResolved: true
    });
    expect(adminAccess.allow).toBe(false);
    expect(adminAccess.redirectTo).toBe('/admin');

    const superAdminAccess = resolveRouteAccess({
      path: '/evaluator',
      isAuthenticated: true,
      role: 'SUPER_ADMIN',
      profileResolved: true
    });
    expect(superAdminAccess.allow).toBe(false);
    expect(superAdminAccess.redirectTo).toBe('/superadmin');
  });

  it('redirects unauthenticated visitors attempting to view /evaluator to /login', () => {
    const anonAccess = resolveRouteAccess({
      path: '/evaluator',
      isAuthenticated: false,
      role: 'USER',
      profileResolved: true
    });
    expect(anonAccess.allow).toBe(false);
    expect(anonAccess.redirectTo).toBe('/login');
  });
});
