const crypto = require('crypto');
const { prisma } = require('../../config/db');
const storageService = require('../../services/storage.service');
const { deriveTeamVerification } = require('../admin/admin.service');

class NotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NotFoundError';
    this.statusCode = 404;
  }
}

class ConflictError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConflictError';
    this.statusCode = 409;
  }
}

class ForbiddenError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ForbiddenError';
    this.statusCode = 403;
  }
}

class BadRequestError extends Error {
  constructor(message) {
    super(message);
    this.name = 'BadRequestError';
    this.statusCode = 400;
  }
}

// Maximum allowed members per team (including leader)
const MAX_TEAM_CAPACITY = 6;

// Unambiguous base32 charset (excluding 0, O, 1, I) for human-readable codes
const CODE_CHARSET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generate a cryptographically secure random team code in format GCX-XXXXXX
 * Search space: 32^6 = ~1.07 billion possibilities
 * @returns {string}
 */
function generateTeamCode() {
  const bytes = crypto.randomBytes(6);
  let randomPart = '';
  for (let i = 0; i < 6; i++) {
    randomPart += CODE_CHARSET[bytes[i] % CODE_CHARSET.length];
  }
  return `GCX-${randomPart}`;
}

/**
 * Create a new team and make the caller the leader.
 * Migrates existing ID card from neutral/unassigned location to the new team folder.
 * @param {string} registrationId 
 * @param {Object} data 
 * @param {string} data.name 
 * @returns {Promise<Object>}
 */
async function createTeam(registrationId, { name }) {
  // Load caller registration
  const registration = await prisma.registration.findUnique({
    where: { id: registrationId }
  });

  if (!registration) {
    throw new NotFoundError('Registration record not found');
  }

  // Check if applicant already belongs to any team
  const existingMembership = await prisma.teamMember.findUnique({
    where: { registrationId }
  });

  if (existingMembership) {
    throw new ConflictError('Candidate already belongs to a team');
  }

  // Check if applicant already leads any team
  const existingLedTeam = await prisma.team.findUnique({
    where: { leaderId: registrationId }
  });

  if (existingLedTeam) {
    throw new ConflictError('Candidate already leads an existing team');
  }

  // Candidates who are unassigned or were removed by an administrator cannot self-create teams
  const wasRemovedLead = await prisma.systemAuditLog.findFirst({
    where: {
      targetId: registrationId,
      action: 'TEAM_MEMBER_REMOVED'
    }
  });

  if (wasRemovedLead || registration.instituteIdCardPath?.includes('/unassigned/')) {
    throw new ForbiddenError('Team assignment is managed by an administrator.');
  }

  // Retry loop in case of rare random code collision
  const MAX_RETRIES = 5;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    const code = generateTeamCode();
    const teamId = crypto.randomUUID();

    // If candidate has an ID card, migrate to the new team folder
    let moveResult = null;
    if (registration.instituteIdCardPath) {
      moveResult = await storageService.moveToTeam({
        currentStoragePath: registration.instituteIdCardPath,
        teamId,
        supabaseUserId: registration.supabaseUserId
      });

      if (moveResult.error) {
        throw new Error(`Failed to initialize ID card storage location: ${moveResult.error.message || moveResult.error}`);
      }
    }

    try {
      return await prisma.$transaction(async (tx) => {
        const team = await tx.team.create({
          data: {
            id: teamId,
            name: name.trim(),
            code,
            leaderId: registrationId
          }
        });

        const member = await tx.teamMember.create({
          data: {
            teamId: team.id,
            registrationId,
            role: 'LEADER'
          }
        });

        if (moveResult?.moved) {
          await tx.registration.update({
            where: { id: registrationId },
            data: { instituteIdCardPath: moveResult.newStoragePath }
          });
        }

        return {
          id: team.id,
          name: team.name,
          code: team.code,
          role: member.role,
          createdAt: team.createdAt
        };
      });
    } catch (error) {
      // Rollback storage move if DB creation failed
      if (moveResult?.moved) {
        await storageService.rollbackMove({
          currentKey: moveResult.currentKey,
          newKey: moveResult.newKey
        });
      }

      // Prisma P2002 error code for unique constraint violation
      if (error && error.code === 'P2002') {
        const target = Array.isArray(error.meta?.target)
          ? error.meta.target.join(', ')
          : (error.meta?.target || '');

        if (target.includes('code') && attempt < MAX_RETRIES) {
          continue; // Retry with a newly generated code
        }
        if (target.includes('leaderId') || target.includes('registrationId')) {
          throw new ConflictError('Candidate already leads or belongs to a team');
        }
      }
      throw error;
    }
  }

  throw new Error('Unable to generate unique team code after multiple attempts');
}

/**
 * Join an existing team using its unique team code.
 * Atomically migrates candidate's ID card in Supabase Storage to the target team's folder.
 * Protected with PostgreSQL row-level lock against capacity race conditions.
 * @param {string} registrationId 
 * @param {string} teamCode 
 * @returns {Promise<Object>}
 */
async function joinTeam(registrationId, teamCode) {
  const normalizedCode = String(teamCode).trim().toUpperCase();

  // 1. Resolve registration
  const registration = await prisma.registration.findUnique({
    where: { id: registrationId }
  });

  if (!registration) {
    throw new NotFoundError('Registration record not found');
  }

  // 2. Check if applicant already belongs to a team
  const existingMembership = await prisma.teamMember.findUnique({
    where: { registrationId }
  });

  if (existingMembership) {
    throw new ConflictError('Team membership is locked. Contact an administrator to change your team.');
  }

  // Check if applicant already leads any team
  const existingLedTeam = await prisma.team.findUnique({
    where: { leaderId: registrationId }
  });

  if (existingLedTeam) {
    throw new ConflictError('Team membership is locked. Contact an administrator to change your team.');
  }

  // Candidates who are unassigned or were removed by an administrator cannot self-join teams
  const wasRemovedJoin = await prisma.systemAuditLog.findFirst({
    where: {
      targetId: registrationId,
      action: 'TEAM_MEMBER_REMOVED'
    }
  });

  if (wasRemovedJoin || registration.instituteIdCardPath?.includes('/unassigned/')) {
    throw new ForbiddenError('Team assignment is managed by an administrator.');
  }

  // 3. Pre-validate target team and capacity before executing storage move
  const targetTeam = await prisma.team.findUnique({
    where: { code: normalizedCode },
    include: {
      _count: { select: { members: true } }
    }
  });

  if (!targetTeam) {
    throw new NotFoundError('Team not found with the provided code');
  }

  if (targetTeam._count.members >= MAX_TEAM_CAPACITY) {
    throw new ConflictError('Team has reached maximum capacity of 6 members');
  }

  // 4. Move ID card in Supabase Storage to target team's folder
  let moveResult = null;
  if (registration.instituteIdCardPath) {
    moveResult = await storageService.moveToTeam({
      currentStoragePath: registration.instituteIdCardPath,
      teamId: targetTeam.id,
      supabaseUserId: registration.supabaseUserId
    });

    if (moveResult.error) {
      throw new Error(`Failed to update ID card storage location: ${moveResult.error.message || moveResult.error}`);
    }
  }

  // 5. Execute transactional database update with row-level lock concurrency protection
  try {
    return await prisma.$transaction(async (tx) => {
      // Acquire row-level exclusive lock on target team record
      const lockedTeams = await tx.$queryRaw`
        SELECT id, name, "leaderId" FROM "teams" WHERE code = ${normalizedCode} FOR UPDATE
      `;

      if (!lockedTeams || lockedTeams.length === 0) {
        throw new NotFoundError('Team not found with the provided code');
      }

      const team = lockedTeams[0];

      // Re-verify capacity under lock
      const currentMemberCount = await tx.teamMember.count({
        where: { teamId: team.id }
      });

      if (currentMemberCount >= MAX_TEAM_CAPACITY) {
        throw new ConflictError('Team has reached maximum capacity of 6 members');
      }

      // Create membership record
      const membership = await tx.teamMember.create({
        data: {
          teamId: team.id,
          registrationId,
          role: 'MEMBER'
        }
      });

      // Update stored path in database to match new storage location
      if (moveResult?.moved) {
        await tx.registration.update({
          where: { id: registrationId },
          data: { instituteIdCardPath: moveResult.newStoragePath }
        });
      }

      return {
        teamId: team.id,
        teamName: team.name,
        teamCode: normalizedCode,
        role: membership.role,
        joinedAt: membership.joinedAt,
        storagePath: moveResult?.newStoragePath || registration.instituteIdCardPath
      };
    });
  } catch (error) {
    // 6. Rollback compensation: restore storage object to previous location if DB fails
    if (moveResult?.moved) {
      await storageService.rollbackMove({
        currentKey: moveResult.currentKey,
        newKey: moveResult.newKey
      });
    }
    throw error;
  }
}

/**
 * Retrieve team information, members, and leader details for an authenticated member
 * Sanitizes private fields (ID-card paths, sensitive tokens)
 * @param {string} registrationId 
 * @returns {Promise<Object>}
 */
async function getMyTeam(registrationId) {
  const membership = await prisma.teamMember.findUnique({
    where: { registrationId },
    include: {
      team: {
        include: {
          leader: {
            select: {
              id: true,
              name: true,
              email: true,
              college: true,
              branch: true
            }
          },
          members: {
            include: {
              registration: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  college: true,
                  branch: true,
                  verificationStatus: true,
                  rejectionReason: true,
                  verifiedAt: true
                }
              }
            },
            orderBy: { joinedAt: 'asc' }
          }
        }
      }
    }
  });

  if (!membership) {
    throw new NotFoundError('You are not currently a member of any team');
  }

  const team = membership.team;
  const stats = deriveTeamVerification(team);

  return {
    id: team.id,
    name: team.name,
    code: team.code,
    currentUserRole: membership.role,
    leader: {
      registrationId: team.leader.id,
      name: team.leader.name,
      email: team.leader.email,
      college: team.leader.college,
      branch: team.leader.branch
    },
    members: team.members.map((m) => ({
      memberId: m.id,
      registrationId: m.registration.id,
      name: m.registration.name,
      email: m.registration.email,
      college: m.registration.college,
      branch: m.registration.branch,
      role: m.role,
      joinedAt: m.joinedAt,
      verificationStatus: m.registration.verificationStatus,
      rejectionReason: m.registration.rejectionReason,
      verifiedAt: m.registration.verifiedAt
    })),
    createdAt: team.createdAt,
    ...stats
  };
}

/**
 * Remove a team member (Leader-only privileged action).
 * Safely migrates the removed member's ID card to neutral unassigned storage.
 * @param {string} teamId 
 * @param {string} targetMemberId - Can be team_members.id or registrations.id
 * @param {string} leaderRegistrationId 
 * @returns {Promise<Object>}
 */
async function removeMember(teamId, targetMemberId, leaderRegistrationId) {
  const team = await prisma.team.findUnique({
    where: { id: teamId }
  });

  if (!team) {
    throw new NotFoundError('Team not found');
  }

  // IDOR & Authorization check: caller must be the team leader
  if (team.leaderId !== leaderRegistrationId) {
    throw new ForbiddenError('Only the team leader is authorized to remove members');
  }

  // Find target membership in this team
  const targetMembership = await prisma.teamMember.findFirst({
    where: {
      teamId,
      OR: [
        { id: targetMemberId },
        { registrationId: targetMemberId }
      ]
    },
    include: {
      registration: true
    }
  });

  if (!targetMembership) {
    throw new NotFoundError('Member does not belong to this team');
  }

  // Leader cannot remove themselves
  if (targetMembership.registrationId === leaderRegistrationId || targetMembership.role === 'LEADER') {
    throw new BadRequestError('Team leader cannot remove themselves from the team');
  }

  // Move ID card to neutral unassigned location
  let moveResult = null;
  if (targetMembership.registration?.instituteIdCardPath) {
    moveResult = await storageService.moveToUnassigned({
      currentStoragePath: targetMembership.registration.instituteIdCardPath,
      supabaseUserId: targetMembership.registration.supabaseUserId
    });

    if (moveResult.error) {
      throw new Error(`Failed to update ID card storage location: ${moveResult.error.message || moveResult.error}`);
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.teamMember.delete({
        where: { id: targetMembership.id }
      });

      if (moveResult?.moved) {
        await tx.registration.update({
          where: { id: targetMembership.registration.id },
          data: { instituteIdCardPath: moveResult.newStoragePath }
        });
      }
    });

    return {
      success: true,
      message: 'Member successfully removed from team'
    };
  } catch (error) {
    // Rollback compensation if DB transaction failed
    if (moveResult?.moved) {
      await storageService.rollbackMove({
        currentKey: moveResult.currentKey,
        newKey: moveResult.newKey
      });
    }
    throw error;
  }
}

/**
 * Voluntarily leave a team (Regular members only; leaders cannot leave).
 * Safely migrates member's ID card to neutral unassigned storage.
 * @param {string} teamId 
 * @param {string} memberRegistrationId 
 * @returns {Promise<Object>}
 */
async function leaveTeam(teamId, memberRegistrationId) {
  const membership = await prisma.teamMember.findFirst({
    where: {
      teamId,
      registrationId: memberRegistrationId
    },
    include: {
      registration: true
    }
  });

  if (!membership) {
    throw new NotFoundError('You are not a member of this team');
  }

  if (membership.role === 'LEADER') {
    throw new BadRequestError('Team leader cannot leave the team. Team leadership transfer or disbandment is required.');
  }

  // Move ID card to neutral unassigned location
  let moveResult = null;
  if (membership.registration?.instituteIdCardPath) {
    moveResult = await storageService.moveToUnassigned({
      currentStoragePath: membership.registration.instituteIdCardPath,
      supabaseUserId: membership.registration.supabaseUserId
    });

    if (moveResult.error) {
      throw new Error(`Failed to update ID card storage location: ${moveResult.error.message || moveResult.error}`);
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.teamMember.delete({
        where: { id: membership.id }
      });

      if (moveResult?.moved) {
        await tx.registration.update({
          where: { id: membership.registration.id },
          data: { instituteIdCardPath: moveResult.newStoragePath }
        });
      }
    });

    return {
      success: true,
      message: 'Successfully left the team'
    };
  } catch (error) {
    // Rollback compensation if DB transaction failed
    if (moveResult?.moved) {
      await storageService.rollbackMove({
        currentKey: moveResult.currentKey,
        newKey: moveResult.newKey
      });
    }
    throw error;
  }
}

module.exports = {
  createTeam,
  joinTeam,
  getMyTeam,
  removeMember,
  leaveTeam,
  generateTeamCode,
  MAX_TEAM_CAPACITY,
  NotFoundError,
  ConflictError,
  ForbiddenError,
  BadRequestError
};
