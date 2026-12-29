/**
 * P0-1 regression suite: SUPER_ADMIN privilege escalation via Supabase
 * user_metadata.role.
 *
 * Supabase `user_metadata` is writable by the account owner via
 * supabase.auth.updateUser({ data: { role: 'SUPER_ADMIN' } }). The application
 * role must therefore come exclusively from the server-controlled AppUser
 * record (or the SUPER_ADMIN_EMAILS allow-list), never from metadata.
 *
 * Prisma is mocked so these run without a database. No test asserts a
 * privileged role can be obtained from client input.
 */

const { prisma } = require('../src/config/db');
const userService = require('../src/modules/users/user.service');

const ATTACKER_UID = 'supabase-user-attacker';
const ATTACKER_EMAIL = 'applicant@example.com';

/**
 * Builds the shape of a verified Supabase user as returned by
 * supabaseAdmin.auth.getUser(). `attackerMetadata` simulates a user who has
 * written a privileged role into their own metadata.
 */
function supabaseUser({
  id = ATTACKER_UID,
  email = ATTACKER_EMAIL,
  attackerMetadata = null,
  emailConfirmed = true
} = {}) {
  return {
    id,
    email,
    phone: null,
    email_confirmed_at: emailConfirmed ? '2026-10-01T00:00:00Z' : null,
    user_metadata: attackerMetadata || {},
    app_metadata: {}
  };
}

/** Minimal in-memory prisma.appUser stub covering the queries the service makes. */
function installPrismaStub({ existing = null } = {}) {
  const created = [];

  prisma.appUser.findUnique = jest.fn(async ({ where }) => {
    if (!existing) return null;
    if (where.supabaseUserId && existing.supabaseUserId === where.supabaseUserId) return existing;
    if (where.email && existing.email === where.email) return existing;
    return null;
  });

  prisma.appUser.findFirst = jest.fn(async () => existing);

  prisma.appUser.create = jest.fn(async ({ data }) => {
    created.push(data);
    return { id: 'app-user-1', status: 'ACTIVE', ...data };
  });

  prisma.appUser.update = jest.fn(async ({ where, data }) => ({ ...existing, ...data, id: where.id }));

  return { created };
}

/**
 * The service reads env.SUPER_ADMIN_EMAILS via the loaded env module. Point the
 * allow-list at a known superadmin so bootstrap behaviour stays testable, and
 * keep the attacker email out of it.
 */
function setSuperAdminEmails(list) {
  const { env } = require('../src/config/env');
  env.SUPER_ADMIN_EMAILS = list.map((e) => e.toLowerCase());
}

describe('P0-1: user_metadata.role must never grant a privileged role', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setSuperAdminEmails(['boss@example.com']);
  });

  it('1. new user with user_metadata.role = SUPER_ADMIN does NOT become SUPER_ADMIN', async () => {
    installPrismaStub({ existing: null });

    const user = supabaseUser({
      attackerMetadata: { role: 'SUPER_ADMIN', full_name: 'Mallory' }
    });

    const appUser = await userService.getOrCreateAppUser(user);

    expect(appUser.role).toBe('USER');
    const created = prisma.appUser.create.mock.calls[0][0].data;
    expect(created.role).toBe('USER');
    expect(created.role).not.toBe('SUPER_ADMIN');
  });

  it('2. new user with user_metadata.role = ADMIN does NOT become ADMIN', async () => {
    installPrismaStub({ existing: null });

    const user = supabaseUser({ attackerMetadata: { role: 'ADMIN' } });

    const appUser = await userService.getOrCreateAppUser(user);

    expect(appUser.role).toBe('USER');
    expect(prisma.appUser.create.mock.calls[0][0].data.role).toBe('USER');
  });

  it('3. existing USER with manipulated metadata role = SUPER_ADMIN remains USER', async () => {
    const existing = {
      id: 'app-user-existing',
      supabaseUserId: ATTACKER_UID,
      email: ATTACKER_EMAIL,
      role: 'USER',
      status: 'ACTIVE'
    };
    installPrismaStub({ existing });

    const user = supabaseUser({ attackerMetadata: { role: 'SUPER_ADMIN' } });
    const appUser = await userService.getOrCreateAppUser(user);

    expect(appUser.role).toBe('USER');
    // An existing row must not be re-created or re-roled.
    expect(prisma.appUser.create).not.toHaveBeenCalled();
    expect(prisma.appUser.update).not.toHaveBeenCalled();
  });

  it('4. existing USER with manipulated metadata role = ADMIN remains USER', async () => {
    const existing = {
      id: 'app-user-existing',
      supabaseUserId: ATTACKER_UID,
      email: ATTACKER_EMAIL,
      role: 'USER',
      status: 'ACTIVE'
    };
    installPrismaStub({ existing });

    const user = supabaseUser({ attackerMetadata: { role: 'ADMIN' } });
    const appUser = await userService.getOrCreateAppUser(user);

    expect(appUser.role).toBe('USER');
    expect(prisma.appUser.update).not.toHaveBeenCalled();
  });

  it('does not trust a lowercase or mixed-case privileged role either', async () => {
    for (const claimed of ['super_admin', 'Super_Admin', 'admin', 'Admin']) {
      jest.clearAllMocks();
      installPrismaStub({ existing: null });

      const appUser = await userService.getOrCreateAppUser(
        supabaseUser({ attackerMetadata: { role: claimed } })
      );

      expect(appUser.role).toBe('USER');
    }
  });

  it('7. normal USER registration still works with no metadata at all', async () => {
    installPrismaStub({ existing: null });

    const appUser = await userService.getOrCreateAppUser(supabaseUser());

    expect(appUser.role).toBe('USER');
    expect(appUser.status).toBe('ACTIVE');
    expect(appUser.email).toBe(ATTACKER_EMAIL);
    expect(prisma.appUser.create).toHaveBeenCalledTimes(1);
  });

  it('records emailVerifiedAt from the Supabase token, not from metadata', async () => {
    installPrismaStub({ existing: null });

    await userService.getOrCreateAppUser(
      supabaseUser({ emailConfirmed: true, attackerMetadata: { email_verified: true, role: 'SUPER_ADMIN' } })
    );

    const created = prisma.appUser.create.mock.calls[0][0].data;
    expect(created.emailVerifiedAt).toBeInstanceOf(Date);
    expect(created.role).toBe('USER');
  });
});

describe('P0-1: trusted server-side provisioning still works', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('6. existing legitimate SUPER_ADMIN remains SUPER_ADMIN', async () => {
    setSuperAdminEmails([]);
    const existing = {
      id: 'app-superadmin',
      supabaseUserId: 'supabase-super',
      email: 'boss@example.com',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE'
    };
    installPrismaStub({ existing });

    const appUser = await userService.getOrCreateAppUser(
      supabaseUser({ id: 'supabase-super', email: 'boss@example.com' })
    );

    expect(appUser.role).toBe('SUPER_ADMIN');
    expect(prisma.appUser.update).not.toHaveBeenCalled();
  });

  it('5. existing legitimate ADMIN remains ADMIN', async () => {
    setSuperAdminEmails([]);
    const existing = {
      id: 'app-admin',
      supabaseUserId: 'supabase-admin',
      email: 'admin@example.com',
      role: 'ADMIN',
      status: 'ACTIVE'
    };
    installPrismaStub({ existing });

    const appUser = await userService.getOrCreateAppUser(
      supabaseUser({ id: 'supabase-admin', email: 'admin@example.com' })
    );

    expect(appUser.role).toBe('ADMIN');
    expect(prisma.appUser.update).not.toHaveBeenCalled();
  });

  it('SUPER_ADMIN_EMAILS bootstrap still elevates a new account to SUPER_ADMIN', async () => {
    setSuperAdminEmails(['boss@example.com']);
    installPrismaStub({ existing: null });

    const appUser = await userService.getOrCreateAppUser(
      supabaseUser({ id: 'supabase-boss', email: 'boss@example.com' })
    );

    expect(appUser.role).toBe('SUPER_ADMIN');
  });

  it('SUPER_ADMIN_EMAILS bootstrap still elevates a pre-existing non-privileged account', async () => {
    setSuperAdminEmails(['boss@example.com']);
    const existing = {
      id: 'app-existing',
      supabaseUserId: 'supabase-boss',
      email: 'boss@example.com',
      role: 'USER',
      status: 'ACTIVE'
    };
    installPrismaStub({ existing });

    const appUser = await userService.getOrCreateAppUser(
      supabaseUser({ id: 'supabase-boss', email: 'boss@example.com' })
    );

    // Server-side allow-list remains the one trusted elevation path.
    expect(prisma.appUser.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { role: 'SUPER_ADMIN' } })
    );
    expect(appUser.role).toBe('SUPER_ADMIN');
  });

  it('links an orphan AppUser by email without changing its ADMIN role', async () => {
    setSuperAdminEmails([]);
    const existing = {
      id: 'app-orphan',
      supabaseUserId: null,
      email: 'admin@example.com',
      role: 'ADMIN',
      status: 'ACTIVE'
    };
    installPrismaStub({ existing });

    const appUser = await userService.getOrCreateAppUser(
      supabaseUser({ id: 'supabase-admin', email: 'admin@example.com' })
    );

    expect(prisma.appUser.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { supabaseUserId: 'supabase-admin' } })
    );
    expect(appUser.role).toBe('ADMIN');
  });
});

describe('P0-1: the service never reads role from client-controlled metadata', () => {
  it('source no longer references user_metadata.role for role assignment', () => {
    const fs = require('fs');
    const path = require('path');
    const source = fs.readFileSync(
      path.join(__dirname, '../src/modules/users/user.service.js'),
      'utf8'
    );

    expect(source).not.toMatch(/metadataRole/);
    expect(source).not.toMatch(/user_metadata\?\.role/);
  });
});