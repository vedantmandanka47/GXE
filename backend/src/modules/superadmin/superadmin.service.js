const { prisma } = require('../../config/db');
const { supabaseAdmin } = require('../../config/supabase');
const { deriveTeamSelectionStatus } = require('../admin/admin.service');
const storageService = require('../../services/storage.service');
const { env } = require('../../config/env');

/**
 * Lists staff and evaluator application users.
 */
async function listUsers(roleFilter) {
  const where = roleFilter
    ? { role: roleFilter }
    : { role: { in: ['ADMIN', 'SUPER_ADMIN', 'EVALUATOR_L1', 'EVALUATOR_L2'] } };

  const users = await prisma.appUser.findMany({
    where,
    select: {
      id: true,
      name: true,
      supabaseUserId: true,
      email: true,
      role: true,
      status: true,
      createdAt: true,
      updatedAt: true
    },
    orderBy: { createdAt: 'desc' }
  });

  return users.map((u) => ({
    id: u.id,
    supabaseUserId: u.supabaseUserId,
    email: u.email,
    role: u.role,
    status: u.status,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    name: u.name || u.email.split('@')[0]
  }));
}

/**
 * Creates a new ADMIN account securely.
 */
async function createAdmin(email, password, superAdminAppUser) {
  if (!email || !password) {
    const error = new Error('Both email and password are required.');
    error.statusCode = 400;
    throw error;
  }
  const cleanEmail = email.trim().toLowerCase();
  if (password.length < 8) {
    const error = new Error('Password must be at least 8 characters long.');
    error.statusCode = 400;
    throw error;
  }

  if (env.SUPER_ADMIN_EMAILS.includes(cleanEmail) ||
      await prisma.appUser.findFirst({ where: { email: { equals: cleanEmail, mode: 'insensitive' } } }) ||
      await prisma.registration.findFirst({ where: { email: { equals: cleanEmail, mode: 'insensitive' } } })) {
    throw Object.assign(new Error('An account with this email already exists.'), { statusCode: 409 });
  }
  let supabaseUserId = null;
  const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: cleanEmail,
    password,
    email_confirm: true,
    user_metadata: { role: 'ADMIN' }
  });

  if (authError) {
    if (authError.message?.toLowerCase().includes('already') || authError.status === 422) {
      const error = new Error('A user with this email already exists in Supabase Auth.');
      error.statusCode = 409;
      throw error;
    }
    const error = new Error('Failed to create admin in Supabase Auth.');
    error.statusCode = 400;
    throw error;
  }

  supabaseUserId = authData.user.id;

  const appUser = await prisma.appUser.create({
    data: {
      supabaseUserId,
      email: cleanEmail,
      role: 'ADMIN',
      status: 'ACTIVE'
    },
    select: {
      id: true,
      supabaseUserId: true,
      email: true,
      role: true,
      status: true,
      createdAt: true,
      updatedAt: true
    }
  });

  await prisma.systemAuditLog.create({
    data: {
      actorId: superAdminAppUser.id,
      actorRole: superAdminAppUser.role,
      actorName: superAdminAppUser.email.split('@')[0],
      actorEmail: superAdminAppUser.email,
      action: 'CREATE_ADMIN',
      targetType: 'APP_USER',
      targetId: appUser.id,
      targetName: cleanEmail.split('@')[0],
      targetEmail: cleanEmail,
      metadata: JSON.stringify({ email: cleanEmail, role: 'ADMIN' })
    }
  });

  return appUser;
}

/**
 * Lists all teams globally for SuperAdmin selection portal.
 */
async function listAllTeams() {
  const teams = await prisma.team.findMany({
    include: {
      leader: {
        select: {
          id: true,
          name: true,
          email: true,
          college: true
        }
      },
      selectedByAdmin: {
        select: {
          id: true,
          email: true,
          role: true
        }
      },
      rejectedByAdmin: {
        select: {
          id: true,
          email: true,
          role: true
        }
      },
      submissions: { where: { round: 'ROUND_1' } },
      members: {
        include: {
          registration: {
            select: {
              id: true,
              name: true,
              email: true,
              enrollmentNumber: true,
              college: true,
              branch: true,
              mobileNumber: true
            }
          }
        }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  return teams.map((team) => {
    const [submission] = team.submissions;
    return {
      id: team.id,
      name: team.name,
      code: team.code,
      leader: team.leader,
      membersCount: team.members.length,
      members: team.members,
      adminSelected: Boolean(team.adminSelected),
      selectedByAdmin: team.selectedByAdmin
        ? {
            id: team.selectedByAdmin.id,
            name: team.selectedByAdmin.email.split('@')[0],
            email: team.selectedByAdmin.email,
            role: team.selectedByAdmin.role
          }
        : null,
      finalSelected: Boolean(team.finalSelected),
      superAdminRejected: Boolean(team.superAdminRejected),
      rejectedByAdmin: team.rejectedByAdmin
        ? {
            id: team.rejectedByAdmin.id,
            name: team.rejectedByAdmin.email.split('@')[0],
            email: team.rejectedByAdmin.email,
            role: team.rejectedByAdmin.role
          }
        : null,
      rejectedAt: team.rejectedAt || null,
      rejectionReason: team.rejectionReason || null,
      selectionStatus: deriveTeamSelectionStatus(team),
      submission: submission
        ? {
            problemStatementId: submission.problemStatementId,
            githubUrl: submission.githubUrl,
            driveUrl: submission.driveUrl,
            submittedAt: submission.submittedAt
          }
        : null,
      problemStatementId: submission?.problemStatementId || null,
      githubUrl: submission?.githubUrl || null,
      driveUrl: submission?.driveUrl || null,
      submittedAt: submission?.submittedAt || null,
      createdAt: team.createdAt
    };
  });
}

/**
 * Updates a user's application role.
 */
async function updateUserRole(userId, newRole, superAdminAppUser) {
  const validRoles = ['USER', 'ADMIN', 'SUPER_ADMIN', 'EVALUATOR_L1', 'EVALUATOR_L2'];
  if (!validRoles.includes(newRole)) {
    const error = new Error(`Invalid role. Must be one of: ${validRoles.join(', ')}`);
    error.statusCode = 400;
    throw error;
  }

  const targetUser = await prisma.appUser.findUnique({
    where: { id: userId }
  });

  if (!targetUser) {
    const error = new Error('User not found.');
    error.statusCode = 404;
    throw error;
  }

  if (targetUser.pendingEditId || (targetUser.role === 'SUPER_ADMIN' && targetUser.id !== superAdminAppUser.id)) {
    throw Object.assign(new Error('This account is protected.'), { statusCode: 403 });
  }
  if (targetUser.id === superAdminAppUser.id && newRole !== 'SUPER_ADMIN') {
    const error = new Error('You cannot remove your own SUPER_ADMIN role.');
    error.statusCode = 400;
    throw error;
  }

  const updated = await prisma.appUser.update({
    where: { id: userId, pendingEditId: null, role: targetUser.role },
    data: { role: newRole },
    select: {
      id: true,
      supabaseUserId: true,
      email: true,
      role: true,
      status: true,
      updatedAt: true
    }
  });

  await prisma.systemAuditLog.create({
    data: {
      actorId: superAdminAppUser.id,
      actorRole: superAdminAppUser.role,
      actorName: superAdminAppUser.email.split('@')[0],
      actorEmail: superAdminAppUser.email,
      action: 'UPDATE_ROLE',
      targetType: 'APP_USER',
      targetId: targetUser.id,
      targetName: targetUser.email.split('@')[0],
      targetEmail: targetUser.email,
      metadata: JSON.stringify({ email: targetUser.email, previousRole: targetUser.role, newRole })
    }
  });

  return updated;
}

/**
 * Deactivates or activates a user account.
 */
async function updateUserStatus(userId, newStatus, superAdminAppUser) {
  const validStatuses = ['ACTIVE', 'DISABLED'];
  if (!validStatuses.includes(newStatus)) {
    const error = new Error(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
    error.statusCode = 400;
    throw error;
  }

  const targetUser = await prisma.appUser.findUnique({
    where: { id: userId }
  });

  if (!targetUser) {
    const error = new Error('User not found.');
    error.statusCode = 404;
    throw error;
  }

  if (targetUser.pendingEditId || (targetUser.role === 'SUPER_ADMIN' && targetUser.id !== superAdminAppUser.id)) {
    throw Object.assign(new Error('This account is protected.'), { statusCode: 403 });
  }
  if (targetUser.id === superAdminAppUser.id && newStatus === 'DISABLED') {
    const error = new Error('You cannot deactivate your own SUPER_ADMIN account.');
    error.statusCode = 400;
    throw error;
  }

  const updated = await prisma.appUser.update({
    where: { id: userId, pendingEditId: null, role: targetUser.role },
    data: { status: newStatus },
    select: {
      id: true,
      supabaseUserId: true,
      email: true,
      role: true,
      status: true,
      updatedAt: true
    }
  });

  await prisma.systemAuditLog.create({
    data: {
      actorId: superAdminAppUser.id,
      actorRole: superAdminAppUser.role,
      actorName: superAdminAppUser.email.split('@')[0],
      actorEmail: superAdminAppUser.email,
      action: newStatus === 'DISABLED' ? 'DEACTIVATE_USER' : 'ACTIVATE_USER',
      targetType: 'APP_USER',
      targetId: targetUser.id,
      targetName: targetUser.email.split('@')[0],
      targetEmail: targetUser.email,
      metadata: JSON.stringify({ email: targetUser.email, previousStatus: targetUser.status, newStatus })
    }
  });

  return updated;
}

/**
 * Retrieves global verification audit logs.
 */
async function getAuditLogs(limit = 100) {
  const logs = await prisma.verificationAuditLog.findMany({
    take: limit,
    orderBy: { createdAt: 'desc' },
    include: {
      adminUser: {
        select: {
          id: true,
          email: true,
          role: true
        }
      },
      team: {
        select: {
          id: true,
          name: true,
          code: true
        }
      },
      registration: {
        select: {
          id: true,
          name: true,
          email: true,
          enrollmentNumber: true
        }
      }
    }
  });

  return logs;
}

/**
 * Retrieves system-level administrative audit logs.
 */
async function getSystemAuditLogs(limit = 100) {
  return await prisma.systemAuditLog.findMany({
    take: limit,
    orderBy: { createdAt: 'desc' }
  });
}

/**
 * Permanently deletes a user account (SuperAdmin only).
 */
function isMissingAuthUser(error) {
  const message = String(error?.message || '').toLowerCase();
  const status = error?.status || error?.statusCode;
  return String(status || '') === '404' ||
    message.includes('user not found') ||
    message.includes('user does not exist');
}

async function deleteAuthUser(supabaseUserId) {
  try {
    const { error } = await supabaseAdmin.auth.admin.deleteUser(supabaseUserId);
    if (error && !isMissingAuthUser(error)) {
      const deletionError = new Error(`Failed to delete Supabase Auth user: ${error.message || error}`);
      deletionError.statusCode = 500;
      throw deletionError;
    }
  } catch (error) {
    if (!isMissingAuthUser(error)) throw error;
  }
}

async function deleteUserAccount(userId, { reason, confirmEmail } = {}, superAdminAppUser) {
  if (!superAdminAppUser || superAdminAppUser.role !== 'SUPER_ADMIN') {
    const error = new Error('Forbidden: Only SUPER_ADMIN can delete user accounts.');
    error.statusCode = 403;
    throw error;
  }

  let targetUser = await prisma.appUser.findFirst({
    where: {
      OR: [
        { id: userId },
        { supabaseUserId: userId },
        { email: userId.trim().toLowerCase() }
      ]
    }
  });

  let targetRegistration = await prisma.registration.findFirst({
    where: {
      OR: [
        { id: userId },
        { supabaseUserId: userId },
        { supabaseUserId: targetUser?.supabaseUserId || '__NONE__' },
        { email: userId.trim().toLowerCase() }
      ]
    },
    include: {
      ledTeam: true,
      teamMembership: {
        include: {
          team: true
        }
      }
    }
  });

  if (targetUser?.pendingEditId) {
    throw Object.assign(new Error('Resolve the pending account update before deletion.'), { statusCode: 409 });
  }
  const resolvedEmail = (targetUser?.email || targetRegistration?.email || '').trim().toLowerCase();
  const resolvedSupabaseUserId = targetUser?.supabaseUserId || targetRegistration?.supabaseUserId || null;

  if (!targetUser && !targetRegistration) {
    const tombstone = await prisma.deletedAccount.findFirst({
      where: {
        OR: [
          { normalizedEmail: userId.trim().toLowerCase() },
          { supabaseUserId: userId }
        ]
      }
    });

    if (tombstone) {
      return {
        success: true,
        message: `Account for ${tombstone.email} is already permanently deleted.`,
        deletedEmail: tombstone.email,
        deletedAt: tombstone.deletedAt
      };
    }

    const error = new Error('User not found.');
    error.statusCode = 404;
    throw error;
  }

  const callerEmail = (superAdminAppUser.email || '').trim().toLowerCase();
  if (
    targetUser?.id === superAdminAppUser.id ||
    resolvedEmail === callerEmail ||
    (resolvedSupabaseUserId && resolvedSupabaseUserId === superAdminAppUser.supabaseUserId)
  ) {
    const error = new Error('You cannot delete your own SUPER_ADMIN account.');
    error.statusCode = 400;
    throw error;
  }

  const isTargetSuperAdmin =
    targetUser?.role === 'SUPER_ADMIN' ||
    env.SUPER_ADMIN_EMAILS.includes(resolvedEmail);

  if (isTargetSuperAdmin) {
    const error = new Error('Forbidden: Cannot delete a SUPER_ADMIN account.');
    error.statusCode = 403;
    throw error;
  }

  if (confirmEmail) {
    const cleanConfirm = confirmEmail.trim().toLowerCase();
    if (cleanConfirm !== resolvedEmail) {
      const error = new Error('Confirmation email does not match target user email.');
      error.statusCode = 400;
      throw error;
    }
  }

  const isLeader =
    Boolean(targetRegistration?.ledTeam) ||
    targetRegistration?.teamMembership?.role === 'LEADER' ||
    targetRegistration?.teamMembership?.team?.leaderId === targetRegistration?.id;

  if (isLeader) {
    const error = new Error('Team leaders must be reassigned before their account can be deleted.');
    error.statusCode = 409;
    throw error;
  }

  const currentTeam = targetRegistration?.teamMembership?.team || null;
  const currentStoragePath = targetRegistration?.instituteIdCardPath || null;
  const teamId = currentTeam?.id || null;

  if (resolvedSupabaseUserId) {
    await deleteAuthUser(resolvedSupabaseUserId);
  }

  if (resolvedSupabaseUserId || currentStoragePath) {
    await storageService.deleteUserStorageObjects({
      supabaseUserId: resolvedSupabaseUserId,
      currentStoragePath,
      teamId
    });
  }

  await prisma.$transaction(async (tx) => {
    await tx.deletedAccount.upsert({
      where: { normalizedEmail: resolvedEmail },
      create: {
        normalizedEmail: resolvedEmail,
        email: resolvedEmail,
        supabaseUserId: resolvedSupabaseUserId,
        originalRegistrationId: targetRegistration?.id || null,
        deletedBy: superAdminAppUser.email,
        reason: reason || null
      },
      update: {
        deletedBy: superAdminAppUser.email,
        reason: reason || null,
        deletedAt: new Date()
      }
    });

    if (targetRegistration?.teamMembership) {
      await tx.teamMember.deleteMany({
        where: { id: targetRegistration.teamMembership.id }
      });
    }

    if (targetRegistration) {
      await tx.registration.deleteMany({
        where: { id: targetRegistration.id }
      });
    }

    if (targetUser) {
      await tx.appUser.deleteMany({
        where: { id: targetUser.id }
      });
    }

    await tx.systemAuditLog.create({
      data: {
        actorId: superAdminAppUser.id,
        actorRole: superAdminAppUser.role,
        actorName: superAdminAppUser.name || superAdminAppUser.email.split('@')[0],
        actorEmail: superAdminAppUser.email,
        action: 'ACCOUNT_DELETED',
        targetType: 'APP_USER',
        targetId: targetUser?.id || targetRegistration?.id || resolvedSupabaseUserId || resolvedEmail,
        targetName: targetRegistration?.name || resolvedEmail.split('@')[0],
        targetEmail: resolvedEmail,
        metadata: JSON.stringify({
          email: resolvedEmail,
          supabaseUserId: resolvedSupabaseUserId,
          registrationId: targetRegistration?.id || null,
          previousTeam: currentTeam ? { id: currentTeam.id, name: currentTeam.name, code: currentTeam.code } : null,
          reason: reason || null
        })
      }
    });
  });

  return {
    success: true,
    message: `Account for ${resolvedEmail} has been permanently deleted.`,
    deletedEmail: resolvedEmail,
    deletedAt: new Date()
  };
}

module.exports = {
  listUsers,
  createAdmin,
  listAllTeams,
  updateUserRole,
  updateUserStatus,
  getAuditLogs,
  getSystemAuditLogs,
  deleteUserAccount,
};
