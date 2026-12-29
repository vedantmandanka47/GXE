const { prisma } = require('../../config/db');
const { env } = require('../../config/env');

/**
 * Resolves or creates an authoritative AppUser record mapped to the authenticated Supabase user.
 *
 * SECURITY: the application role is SERVER-CONTROLLED. It is derived only from
 * the SUPER_ADMIN_EMAILS allow-list in the environment, never from
 * supabaseUser.user_metadata. Supabase `user_metadata` is writable by the
 * account owner via supabase.auth.updateUser({ data: { ... } }), so trusting it
 * would let any applicant mint an AppUser with role SUPER_ADMIN or ADMIN.
 *
 * Privileged roles are provisioned exclusively by these trusted paths:
 *   - SUPER_ADMIN_EMAILS env allow-list (bootstrap)
 *   - POST /api/v1/superadmin/admins  (createAdmin, requires SUPER_ADMIN)
 *   - PATCH /api/v1/superadmin/users/:userId/role (requires SUPER_ADMIN)
 *   - npm run create:superadmin / npm run promote:admin (CLI, server-side)
 *
 * Resilient against concurrency race conditions.
 */
async function getOrCreateAppUser(supabaseUser) {
  if (!supabaseUser || !supabaseUser.id) {
    throw new Error('Supabase user identity is required');
  }

  const email = (supabaseUser.email || '').trim().toLowerCase();
  // Trusted, server-side bootstrap allow-list. This is the ONLY source that may
  // influence role during self-service resolution.
  const isSuperAdminEmail = env.SUPER_ADMIN_EMAILS.includes(email);

  // 1. Try finding by supabaseUserId first
  let appUser = await prisma.appUser.findUnique({
    where: { supabaseUserId: supabaseUser.id }
  });

  // 2. If not found by supabaseUserId, try finding by email
  if (!appUser && email) {
    appUser = await prisma.appUser.findUnique({
      where: { email }
    });
    if (appUser) {
      // A changed email must never transfer an existing account to another Auth ID.
      if (appUser.supabaseUserId && !appUser.supabaseUserId.startsWith('pending_superadmin_')) {
        throw new Error('Account identity mismatch.');
      }
      try {
        appUser = await prisma.appUser.update({
          where: { id: appUser.id },
          data: { supabaseUserId: supabaseUser.id }
        });
      } catch (updateErr) {
        // If unique constraint collided, fetch the record owning that supabaseUserId
        appUser = await prisma.appUser.findUnique({
          where: { supabaseUserId: supabaseUser.id }
        });
      }
    }
  }

  // 3. Create if still not found
  if (!appUser) {
    // Self-service accounts always start as USER. Any privileged role must be
    // assigned afterwards by one of the trusted provisioning paths above.
    const initialRole = isSuperAdminEmail ? 'SUPER_ADMIN' : 'USER';

    try {
      appUser = await prisma.appUser.create({
        data: {
          supabaseUserId: supabaseUser.id,
          email: email || `user_${supabaseUser.id.slice(0, 8)}@placeholder.local`,
          role: initialRole,
          status: 'ACTIVE',
          emailVerifiedAt: supabaseUser.email_confirmed_at ? new Date(supabaseUser.email_confirmed_at) : null
        }
      });
    } catch (createErr) {
      // If concurrent request created the record, re-fetch it
      appUser = await prisma.appUser.findFirst({
        where: {
          OR: [
            { supabaseUserId: supabaseUser.id },
            ...(email ? [{ email }] : [])
          ]
        }
      });
      if (!appUser || appUser.supabaseUserId !== supabaseUser.id) throw new Error('Account identity mismatch.');
    }
  }

  if (!appUser || appUser.supabaseUserId !== supabaseUser.id) throw new Error('Account identity mismatch.');

  // 4. Safe bootstrap elevation for pre-existing accounts matching SUPER_ADMIN_EMAILS
  if (isSuperAdminEmail && appUser.role !== 'SUPER_ADMIN') {
    appUser = await prisma.appUser.update({
      where: { id: appUser.id },
      data: { role: 'SUPER_ADMIN' }
    });
  }

  return appUser;
}

/**
 * Returns safe profile data for GET /api/v1/me
 */
async function getCurrentUserProfile(supabaseUserId) {
  const appUser = await prisma.appUser.findUnique({
    where: { supabaseUserId }
  });

  const registration = await prisma.registration.findUnique({
    where: { supabaseUserId },
    include: {
      teamMembership: {
        include: {
          team: {
            include: {
              members: {
                include: {
                  registration: {
                    select: {
                      id: true,
                      name: true,
                      email: true,
                      verificationStatus: true
                    }
                  }
                }
              }
            }
          }
        }
      },
      ledTeam: true
    }
  });

  return {
    user: {
      id: appUser?.id || null,
      supabaseUserId,
      email: appUser?.email || registration?.email || null,
      role: appUser?.role || 'USER',
      status: appUser?.status || 'ACTIVE'
    },
    registration: registration
      ? {
          id: registration.id,
          name: registration.name,
          email: registration.email,
          enrollmentNumber: registration.enrollmentNumber,
          college: registration.college,
          branch: registration.branch,
          verificationStatus: registration.verificationStatus,
          rejectionReason: registration.rejectionReason,
          verifiedAt: registration.verifiedAt
        }
      : null,
    team: registration?.teamMembership?.team
      ? {
          id: registration.teamMembership.team.id,
          name: registration.teamMembership.team.name,
          code: registration.teamMembership.team.code,
          role: registration.teamMembership.role
        }
      : null
  };
}

module.exports = {
  getOrCreateAppUser,
  getCurrentUserProfile
};
