const { prisma } = require('../../config/db');
const {
  generateTeamCode,
  MAX_TEAM_CAPACITY,
  NotFoundError,
  ConflictError,
  BadRequestError,
  ForbiddenError
} = require('../teams/team.service');

/**
 * Check if an email is permanently blocked due to prior account deletion
 * @param {string} email
 * @returns {Promise<boolean>}
 */
async function isEmailBlocked(email) {
  if (!email) return false;
  const normalizedEmail = String(email).trim().toLowerCase();
  const tombstone = await prisma.deletedAccount.findUnique({
    where: { normalizedEmail }
  });
  return Boolean(tombstone);
}

/**
 * Register a student in the database mapped to their authenticated Supabase account.
 * Supports atomic team creation (LEADER) or team joining (MEMBER) within a single transaction.
 *
 * @param {Object} data - Validated registration and optional team payload
 * @param {string} supabaseUserId - Authenticated Supabase user ID
 * @returns {Promise<Object>} Created registration with optional team details
 */
async function createRegistration(data, supabaseUserId) {
  const userId = supabaseUserId;
  const normalizedEmail = String(data.email || '').trim().toLowerCase();

  // Check if email has been permanently blocked via DeletedAccount tombstone
  if (await module.exports.isEmailBlocked(normalizedEmail)) {
    throw new ForbiddenError('Registration with this email address is not permitted.');
  }

  const registrationData = {
    supabaseUserId: userId,
    name: data.name,
    enrollmentNumber: data.enrollmentNumber,
    mobileNumber: data.mobileNumber,
    email: normalizedEmail,
    college: data.college,
    branch: data.branch,
    university: data.university,
    state: data.state,
    city: data.city,
    instituteIdCardPath: data.instituteIdCardPath || data.instituteIdCard || 'pending-upload'
  };

  try {
    // --------------------------------------------------------------------------
    // CASE A: Register as Team LEADER (Atomic Registration + Team Creation)
    // --------------------------------------------------------------------------
    if (data.teamRole === 'LEADER') {
      const MAX_RETRIES = 5;
      for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        const teamCode = generateTeamCode();
        try {
          return await prisma.$transaction(async (tx) => {
            // 1. Create registration record
            const registration = await tx.registration.create({
              data: registrationData
            });

            // 2. Create team record with caller as leader
            const team = await tx.team.create({
              data: {
                ...(data.teamId ? { id: data.teamId } : {}),
                name: data.teamName.trim(),
                code: teamCode,
                leaderId: registration.id
              }
            });

            // 3. Create leader TeamMember record
            const member = await tx.teamMember.create({
              data: {
                teamId: team.id,
                registrationId: registration.id,
                role: 'LEADER'
              }
            });

            return {
              ...registration,
              team: {
                id: team.id,
                name: team.name,
                code: team.code,
                role: member.role
              }
            };
          });
        } catch (innerErr) {
          // If code collision occurred, retry with a fresh code
          if (innerErr && innerErr.code === 'P2002') {
            const target = Array.isArray(innerErr.meta?.target)
              ? innerErr.meta.target.join(', ')
              : (innerErr.meta?.target || '');
            if (target.includes('code') && attempt < MAX_RETRIES) {
              continue;
            }
          }
          throw innerErr;
        }
      }
      throw new Error('Unable to generate unique team code after multiple attempts');
    }

    // --------------------------------------------------------------------------
    // CASE B: Register as Team MEMBER (Atomic Registration + Concurrency-Safe Join)
    // --------------------------------------------------------------------------
    if (data.teamRole === 'MEMBER') {
      const normalizedCode = String(data.teamCode).trim().toUpperCase();

      return await prisma.$transaction(async (tx) => {
        // 1. Acquire exclusive row-level lock on target team
        const lockedTeams = await tx.$queryRaw`
          SELECT id, name, "leaderId" FROM "teams" WHERE code = ${normalizedCode} FOR UPDATE
        `;

        if (!lockedTeams || lockedTeams.length === 0) {
          throw new NotFoundError('Team not found with the provided code');
        }

        const team = lockedTeams[0];

        // 2. Check current confirmed members under transaction lock (< MAX_TEAM_CAPACITY = 6)
        const currentMemberCount = await tx.teamMember.count({
          where: { teamId: team.id }
        });

        if (currentMemberCount >= MAX_TEAM_CAPACITY) {
          throw new ConflictError(`Team has reached maximum capacity of ${MAX_TEAM_CAPACITY} members`);
        }

        // 3. Create registration record
        const registration = await tx.registration.create({
          data: registrationData
        });

        // 4. Create member TeamMember record
        const member = await tx.teamMember.create({
          data: {
            teamId: team.id,
            registrationId: registration.id,
            role: 'MEMBER'
          }
        });

        return {
          ...registration,
          team: {
            id: team.id,
            name: team.name,
            code: normalizedCode,
            role: member.role
          }
        };
      });
    }

    // --------------------------------------------------------------------------
    // CASE C: Standard Registration (No Team Role Selected)
    // --------------------------------------------------------------------------
    const registration = await prisma.registration.create({
      data: registrationData
    });

    return {
      ...registration,
      team: null
    };
  } catch (error) {
    // Handle Prisma unique constraint violations (P2002)
    if (error && error.code === 'P2002') {
      const target = Array.isArray(error.meta?.target)
        ? error.meta.target.join(', ')
        : (error.meta?.target || '');

      if (target.includes('supabaseUserId')) {
        throw new ConflictError('A registration already exists for this authenticated account');
      }
      if (target.includes('mobileNumber')) {
        throw new ConflictError('A registration with this mobile number already exists');
      }
      if (target.includes('email')) {
        throw new ConflictError('A registration with this email already exists');
      }
      if (target.includes('enrollmentNumber')) {
        throw new ConflictError('A registration with this enrollment number already exists');
      }
      if (target.includes('leaderId') || target.includes('registrationId')) {
        throw new ConflictError('Candidate already belongs to or leads a team');
      }
      throw new ConflictError('A registration with this enrollment number, email, mobile number, or user already exists');
    }

    throw error;
  }
}

/**
 * Find registration record by Supabase user ID
 * @param {string} supabaseUserId 
 * @returns {Promise<Object|null>}
 */
async function getRegistrationByUserId(supabaseUserId) {
  return prisma.registration.findUnique({
    where: { supabaseUserId }
  });
}

/**
 * Retrieve registration and authoritative team info for an authenticated Supabase user
 * @param {string} supabaseUserId 
 * @returns {Promise<{ registration: Object, team: Object|null, teamId: string|null }|null>}
 */
async function getUserTeamInfo(supabaseUserId) {
  const registration = await prisma.registration.findUnique({
    where: { supabaseUserId },
    include: {
      teamMembership: {
        include: { team: true }
      },
      ledTeam: true
    }
  });

  if (!registration) {
    return null;
  }

  const team = registration.teamMembership?.team || registration.ledTeam || null;
  const teamId = team?.id || null;

  return {
    registration,
    team,
    teamId
  };
}

/**
 * Update the stored instituteIdCardPath for a registration record
 * @param {string} registrationId 
 * @param {string} instituteIdCardPath 
 * @returns {Promise<Object>}
 */
async function updateRegistrationIdCardPath(registrationId, instituteIdCardPath) {
  return prisma.registration.update({
    where: { id: registrationId },
    data: { instituteIdCardPath }
  });
}

/**
 * Re-upload ID card lifecycle: update storage path, reset verificationStatus to PENDING,
 * clear previous rejectionReason, and record system audit log.
 */
async function reuploadRegistrationIdCard(registrationId, storagePath, actorId, actorName, actorEmail) {
  return prisma.$transaction([
    prisma.registration.update({
      where: { id: registrationId },
      data: {
        instituteIdCardPath: storagePath,
        verificationStatus: 'PENDING',
        rejectionReason: null,
        verifiedAt: null,
        verifiedBy: null
      }
    }),
    prisma.systemAuditLog.create({
      data: {
        actorId,
        actorRole: 'USER',
        actorName,
        actorEmail,
        action: 'REUPLOAD_ID_CARD',
        targetType: 'REGISTRATION',
        targetId: registrationId,
        targetName: actorName,
        targetEmail: actorEmail,
        metadata: JSON.stringify({ storagePath })
      }
    })
  ]);
}

/**
 * Look up team by code and return team along with member count
 * @param {string} teamCode 
 * @returns {Promise<Object|null>}
 */
async function getTeamByCode(teamCode) {
  const normalizedCode = String(teamCode).trim().toUpperCase();
  return prisma.team.findUnique({
    where: { code: normalizedCode },
    include: {
      members: { select: { id: true } }
    }
  });
}

module.exports = {
  createRegistration,
  getRegistrationByUserId,
  getUserTeamInfo,
  updateRegistrationIdCardPath,
  reuploadRegistrationIdCard,
  getTeamByCode,
  isEmailBlocked,
  ConflictError,
  NotFoundError,
  BadRequestError,
  ForbiddenError
};

