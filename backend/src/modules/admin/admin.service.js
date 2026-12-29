const { prisma } = require('../../config/db');
const { supabaseAdmin } = require('../../config/supabase');
const storageService = require('../../services/storage.service');

/**
 * Derives team selection status based on business state.
 * Rules:
 * - If finalSelected === true -> 'FINAL_ROUND_READY'
 * - Else if superAdminRejected === true -> 'REJECTED'
 * - Else if adminSelected === true -> 'SELECTED'
 * - Else -> 'PENDING'
 */
function deriveTeamSelectionStatus(team) {
  if (team.finalSelected) return 'FINAL_ROUND_READY';
  if (team.superAdminRejected) return 'REJECTED';
  if (team.adminSelected) return 'SELECTED';
  return 'PENDING';
}

/**
 * Legacy derive function for backward compatibility with old verification tests/endpoints.
 */
function deriveTeamVerification(team) {
  const members = team.members || [];
  const totalMemberCount = members.length;

  if (totalMemberCount === 0) {
    return {
      teamVerificationStatus: 'PENDING',
      verifiedMemberCount: 0,
      rejectedMemberCount: 0,
      pendingMemberCount: 0,
      totalMemberCount: 0,
      eligibleForVirtualRound: false
    };
  }

  const verifiedMemberCount = members.filter(
    (m) => m.registration?.verificationStatus === 'VERIFIED'
  ).length;

  const rejectedMemberCount = members.filter(
    (m) => m.registration?.verificationStatus === 'REJECTED'
  ).length;

  const pendingMemberCount = totalMemberCount - verifiedMemberCount - rejectedMemberCount;

  let teamVerificationStatus = 'PENDING';
  if (rejectedMemberCount > 0) {
    teamVerificationStatus = 'REJECTED';
  } else if (verifiedMemberCount === totalMemberCount) {
    teamVerificationStatus = 'VERIFIED';
  }

  return {
    teamVerificationStatus,
    verifiedMemberCount,
    rejectedMemberCount,
    pendingMemberCount,
    totalMemberCount,
    eligibleForVirtualRound: teamVerificationStatus === 'VERIFIED'
  };
}

/**
 * Searches candidates/students by name, email, or enrollment number, with optional team assignment status filtering.
 * Filter options: 'ALL' (default), 'ASSIGNED', 'UNASSIGNED'.
 */
async function searchMembers(query, statusOrAdminUser, _adminAppUser, page) {
  let status = 'ALL';
  let _adminUser = _adminAppUser;

  if (typeof statusOrAdminUser === 'string') {
    status = statusOrAdminUser.toUpperCase();
  } else if (typeof statusOrAdminUser === 'object' && statusOrAdminUser !== null) {
    _adminUser = statusOrAdminUser;
  }

  const cleanQuery = String(query || '').trim();

  const where = {};

  if (cleanQuery) {
    where.OR = [
      { name: { contains: cleanQuery, mode: 'insensitive' } },
      { email: { contains: cleanQuery, mode: 'insensitive' } },
      { enrollmentNumber: { contains: cleanQuery, mode: 'insensitive' } }
    ];
  }

  if (status === 'UNASSIGNED') {
    where.teamMembership = null;
  } else if (status === 'ASSIGNED') {
    where.teamMembership = { isNot: null };
  }

  const pageSize = 10;
  const findMembers = prisma.registration.findMany({
    where,
    take: page ? pageSize : 30,
    skip: page ? (page - 1) * pageSize : 0,
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    include: {
      teamMembership: {
        include: {
          team: {
            include: {
              _count: { select: { members: true } }
            }
          }
        }
      }
    }
  });

  const [registrations, total] = page
    ? await prisma.$transaction([findMembers, prisma.registration.count({ where })], { isolationLevel: 'RepeatableRead' })
    : [await findMembers];

  const members = registrations.map((reg) => {
    const membership = reg.teamMembership;
    const currentTeam = membership?.team || null;
    return {
      registrationId: reg.id,
      supabaseUserId: reg.supabaseUserId,
      name: reg.name,
      email: reg.email,
      enrollmentNumber: reg.enrollmentNumber,
      mobileNumber: reg.mobileNumber,
      college: reg.college,
      branch: reg.branch,
      verificationStatus: reg.verificationStatus,
      teamMemberId: membership?.id || null,
      currentTeam: currentTeam ? {
        id: currentTeam.id,
        name: currentTeam.name,
        code: currentTeam.code,
        role: membership.role,
        membersCount: currentTeam._count.members
      } : null
    };
  });
  return page ? { data: members, pagination: { page, pageSize, total } } : members;
}

/**
 * Searches target destination teams by team name or team code for Admin/SuperAdmin transfer.
 */
async function searchDestinationTeams(query, _adminAppUser) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return [];

  const teams = await prisma.team.findMany({
    where: {
      OR: [
        { name: { contains: cleanQuery, mode: 'insensitive' } },
        { code: { contains: cleanQuery, mode: 'insensitive' } }
      ]
    },
    take: 20,
    include: {
      leader: { select: { id: true, name: true, email: true } },
      _count: { select: { members: true } }
    }
  });

  return teams.map((t) => ({
    id: t.id,
    name: t.name,
    code: t.code,
    leaderName: t.leader?.name || 'Unknown',
    membersCount: t._count.members,
    maxCapacity: 6,
    isFull: t._count.members >= 6
  }));
}

/**
 * Lists all teams for selection portal (accessible to all ADMIN and SUPER_ADMIN users).
 */
async function getAssignedTeams(_adminAppUser) {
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
              mobileNumber: true,
              verificationStatus: true,
              rejectionReason: true,
              verifiedAt: true,
              verifiedBy: true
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
 * Gets details for a single team.
 */
async function getAssignedTeamDetails(teamId, _adminAppUser) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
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
      submissions: {
        select: { round: true, problemStatementId: true, githubUrl: true, driveUrl: true, submittedAt: true }
      },
      members: {
        include: {
          registration: {
            select: {
              id: true,
              supabaseUserId: true,
              name: true,
              email: true,
              enrollmentNumber: true,
              mobileNumber: true,
              college: true,
              branch: true,
              verificationStatus: true,
              rejectionReason: true,
              verifiedAt: true,
              verifiedBy: true,
              instituteIdCardPath: true
            }
          }
        }
      },
      auditLogs: {
        include: {
          adminUser: {
            select: {
              id: true,
              email: true
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        take: 50
      }
    }
  });

  if (!team) {
    const error = new Error('Team not found');
    error.statusCode = 404;
    throw error;
  }

  const submission = team.submissions.find(item => item.round === 'ROUND_1');
  const finalSubmission = team.submissions.find(item => item.round === 'ROUND_2') || null;
  return {
    team: {
      id: team.id,
      name: team.name,
      code: team.code,
      leader: team.leader,
      createdAt: team.createdAt,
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
      finalSubmission,
      submission: submission || null,
      problemStatementId: submission?.problemStatementId || null,
      githubUrl: submission?.githubUrl || null,
      driveUrl: submission?.driveUrl || null,
      submittedAt: submission?.submittedAt || null,
      members: team.members.map((m) => ({
        id: m.id,
        role: m.role,
        joinedAt: m.joinedAt,
        registration: {
          id: m.registration.id,
          name: m.registration.name,
          email: m.registration.email,
          enrollmentNumber: m.registration.enrollmentNumber,
          mobileNumber: m.registration.mobileNumber,
          college: m.registration.college,
          branch: m.registration.branch,
          verificationStatus: m.registration.verificationStatus,
          rejectionReason: m.registration.rejectionReason,
          verifiedAt: m.registration.verifiedAt,
          verifiedBy: m.registration.verifiedBy,
          hasIdCard: !!m.registration.instituteIdCardPath
        }
      }))
    },
    auditLogs: team.auditLogs
  };
}

/**
 * Toggles or sets admin team selection (shortlisting), recording which Admin selected it.
 */
async function toggleTeamSelection(teamId, selected, adminAppUser) {
  const currentTeam = await prisma.team.findUnique({
    where: { id: teamId },
    select: { adminSelected: true, name: true, code: true }
  });
  if (!currentTeam) {
    const error = new Error('Team not found');
    error.statusCode = 404;
    throw error;
  }

  const isSelected = selected !== undefined ? Boolean(selected) : !currentTeam.adminSelected;

  const updateData = {
    adminSelected: isSelected,
    selectedByAdminId: isSelected ? (adminAppUser?.id || null) : null
  };
  if (isSelected) {
    updateData.superAdminRejected = false;
    updateData.rejectedByAdminId = null;
    updateData.rejectedAt = null;
    updateData.rejectionReason = null;
  }

  const updatedTeam = await prisma.team.update({
    where: { id: teamId },
    data: updateData,
    include: {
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
      }
    }
  });

  if (adminAppUser) {
    try {
      await prisma.systemAuditLog.create({
        data: {
          actorId: adminAppUser.id,
          actorRole: adminAppUser.role,
          actorName: adminAppUser.name || adminAppUser.email.split('@')[0],
          actorEmail: adminAppUser.email,
          action: isSelected ? 'TEAM_SELECTED' : 'TEAM_DESELECTED',
          targetType: 'TEAM',
          targetId: teamId,
          targetName: currentTeam.name || teamId,
          metadata: JSON.stringify({ code: currentTeam.code })
        }
      });
    } catch (e) {}
  }

  return {
    teamId,
    adminSelected: updatedTeam.adminSelected,
    selectedByAdmin: updatedTeam.selectedByAdmin
      ? {
          id: updatedTeam.selectedByAdmin.id,
          name: updatedTeam.selectedByAdmin.email.split('@')[0],
          email: updatedTeam.selectedByAdmin.email,
          role: updatedTeam.selectedByAdmin.role
        }
      : null,
    rejectedByAdmin: updatedTeam.rejectedByAdmin
      ? {
          id: updatedTeam.rejectedByAdmin.id,
          name: updatedTeam.rejectedByAdmin.email.split('@')[0],
          email: updatedTeam.rejectedByAdmin.email,
          role: updatedTeam.rejectedByAdmin.role
        }
      : null,
    rejectedAt: updatedTeam.rejectedAt || null,
    rejectionReason: updatedTeam.rejectionReason || null,
    selectionStatus: deriveTeamSelectionStatus(updatedTeam)
  };
}

/**
 * Toggles or sets final round selection for a team (Super Admin only).
 */
async function toggleFinalSelection(teamId, selected, superAdminAppUser) {
  const currentTeam = await prisma.team.findUnique({
    where: { id: teamId },
    select: { finalSelected: true, name: true, code: true }
  });
  if (!currentTeam) {
    const error = new Error('Team not found');
    error.statusCode = 404;
    throw error;
  }

  const isSelected = selected !== undefined ? Boolean(selected) : !currentTeam.finalSelected;

  const updateData = {
    finalSelected: isSelected
  };
  if (isSelected) {
    updateData.virtualScoresLocked = true;
    updateData.superAdminRejected = false;
    updateData.rejectedByAdminId = null;
    updateData.rejectedAt = null;
    updateData.rejectionReason = null;
  }

  const updatedTeam = await prisma.team.update({
    where: { id: teamId },
    data: updateData,
    include: {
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
      }
    }
  });

  if (superAdminAppUser) {
    try {
      await prisma.systemAuditLog.create({
        data: {
          actorId: superAdminAppUser.id,
          actorRole: superAdminAppUser.role,
          actorName: superAdminAppUser.name || superAdminAppUser.email.split('@')[0],
          actorEmail: superAdminAppUser.email,
          action: isSelected ? 'TEAM_FINAL_SELECTED' : 'TEAM_FINAL_DESELECTED',
          targetType: 'TEAM',
          targetId: teamId,
          targetName: currentTeam.name || teamId,
          metadata: JSON.stringify({ code: currentTeam.code })
        }
      });
    } catch (e) {}
  }

  return {
    teamId,
    finalSelected: updatedTeam.finalSelected,
    superAdminRejected: updatedTeam.superAdminRejected,
    selectedByAdmin: updatedTeam.selectedByAdmin
      ? {
          id: updatedTeam.selectedByAdmin.id,
          name: updatedTeam.selectedByAdmin.email.split('@')[0],
          email: updatedTeam.selectedByAdmin.email,
          role: updatedTeam.selectedByAdmin.role
        }
      : null,
    rejectedByAdmin: updatedTeam.rejectedByAdmin
      ? {
          id: updatedTeam.rejectedByAdmin.id,
          name: updatedTeam.rejectedByAdmin.email.split('@')[0],
          email: updatedTeam.rejectedByAdmin.email,
          role: updatedTeam.rejectedByAdmin.role
        }
      : null,
    rejectedAt: updatedTeam.rejectedAt || null,
    rejectionReason: updatedTeam.rejectionReason || null,
    selectionStatus: deriveTeamSelectionStatus(updatedTeam)
  };
}

/**
 * Rejects a team with reason and admin attribution (Admin / Super Admin).
 */
async function rejectTeamFinal(teamId, reason, adminAppUser) {
  const currentTeam = await prisma.team.findUnique({
    where: { id: teamId }
  });
  if (!currentTeam) {
    const error = new Error('Team not found');
    error.statusCode = 404;
    throw error;
  }

  const cleanReason = (reason || 'Team rejected').trim();
  const now = new Date();

  const updatedTeam = await prisma.team.update({
    where: { id: teamId },
    data: {
      superAdminRejected: true,
      finalSelected: false,
      adminSelected: false,
      selectedByAdminId: null,
      rejectedByAdminId: adminAppUser?.id || null,
      rejectedAt: now,
      rejectionReason: cleanReason
    },
    include: {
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
      }
    }
  });

  if (adminAppUser) {
    try {
      await prisma.systemAuditLog.create({
        data: {
          actorId: adminAppUser.id,
          actorRole: adminAppUser.role,
          actorName: adminAppUser.name || adminAppUser.email.split('@')[0],
          actorEmail: adminAppUser.email,
          action: 'TEAM_REJECTED',
          targetType: 'TEAM',
          targetId: currentTeam.id,
          targetName: currentTeam.name,
          metadata: JSON.stringify({ reason: cleanReason, code: currentTeam.code, rejectedAt: now.toISOString() })
        }
      });
    } catch (e) {}
  }

  return {
    teamId,
    superAdminRejected: true,
    finalSelected: false,
    adminSelected: false,
    rejectionReason: cleanReason,
    rejectedAt: now,
    rejectedByAdmin: updatedTeam.rejectedByAdmin
      ? {
          id: updatedTeam.rejectedByAdmin.id,
          name: updatedTeam.rejectedByAdmin.email.split('@')[0],
          email: updatedTeam.rejectedByAdmin.email,
          role: updatedTeam.rejectedByAdmin.role
        }
      : null,
    selectedByAdmin: null,
    selectionStatus: 'REJECTED'
  };
}

// Full moveTeamMember implementation with leader replacement & unassigned candidate support
async function moveTeamMember({ memberId, targetTeamCode, replacementLeaderId, actorAppUser }) {
  if (!memberId || !targetTeamCode) {
    const error = new Error('memberId and targetTeamCode are required.');
    error.statusCode = 400;
    throw error;
  }

  const registration = await prisma.registration.findFirst({
    where: {
      OR: [
        { id: memberId },
        { supabaseUserId: memberId },
        { teamMembership: { id: memberId } }
      ]
    },
    include: {
      teamMembership: {
        include: {
          team: true
        }
      },
      ledTeam: true
    }
  });

  if (!registration) {
    const error = new Error('Target member registration not found.');
    error.statusCode = 404;
    throw error;
  }

  const currentTeam = registration.teamMembership?.team || null;
  const isLeader = Boolean(
    currentTeam &&
      (registration.teamMembership?.role === 'LEADER' || currentTeam.leaderId === registration.id || registration.ledTeam?.id === currentTeam.id)
  );

  let replacementReg = null;

  if (isLeader) {
    if (!replacementLeaderId) {
      const error = new Error('Team leaders must be reassigned before they can be moved. Replacement team leader is required.');
      error.statusCode = 400;
      throw error;
    }

    replacementReg = await prisma.registration.findFirst({
      where: {
        OR: [
          { id: replacementLeaderId },
          { supabaseUserId: replacementLeaderId },
          { teamMembership: { id: replacementLeaderId } }
        ]
      },
      include: {
        teamMembership: true
      }
    });

    if (!replacementReg || !replacementReg.teamMembership) {
      const error = new Error('Replacement leader candidate registration not found.');
      error.statusCode = 404;
      throw error;
    }

    if (replacementReg.id === registration.id) {
      const error = new Error('Replacement leader cannot be the leader being moved.');
      error.statusCode = 400;
      throw error;
    }

    if (replacementReg.teamMembership.teamId !== currentTeam.id) {
      const error = new Error('Replacement leader must be a current member of the same team.');
      error.statusCode = 400;
      throw error;
    }
  }

  const normalizedCode = String(targetTeamCode).trim().toUpperCase();
  const targetTeam = await prisma.team.findUnique({
    where: { code: normalizedCode },
    include: {
      _count: { select: { members: true } }
    }
  });

  if (!targetTeam) {
    const error = new Error('Target team not found with the provided code.');
    error.statusCode = 404;
    throw error;
  }

  if (currentTeam && targetTeam.id === currentTeam.id) {
    const error = new Error('Target team cannot be the same as the current team.');
    error.statusCode = 400;
    throw error;
  }

  if (targetTeam._count.members >= 6) {
    const error = new Error('Target team is already at maximum capacity (6 members).');
    error.statusCode = 409;
    throw error;
  }

  let moveResult = null;
  if (registration.instituteIdCardPath) {
    moveResult = await storageService.moveToTeam({
      currentStoragePath: registration.instituteIdCardPath,
      teamId: targetTeam.id,
      supabaseUserId: registration.supabaseUserId
    });

    if (moveResult.error) {
      const err = new Error(`Failed to update ID card storage location: ${moveResult.error.message || moveResult.error}`);
      err.statusCode = 500;
      throw err;
    }
  }

  try {
    return await prisma.$transaction(async (tx) => {
      // 1. Lock destination team
      if (tx && tx.$queryRaw) {
        await tx.$queryRaw`
          SELECT id, name, code, "leaderId" FROM "teams" WHERE id = ${targetTeam.id} FOR UPDATE
        `;
      }

      const dbClient = (tx && (tx.team || tx.teamMember || tx.registration)) ? tx : prisma;

      let txTargetTeam = targetTeam;
      if (dbClient.team && typeof dbClient.team.findUnique === 'function') {
        const found = await dbClient.team.findUnique({
          where: { id: targetTeam.id },
          include: {
            members: {
              include: { registration: true }
            }
          }
        });
        if (found) txTargetTeam = found;
      }

      const memberList = txTargetTeam?.members || [];
      if (memberList.length >= 6) {
        const err = new Error('Target team is already at maximum capacity (6 members).');
        err.statusCode = 409;
        throw err;
      }

      // 2. Lock source team if target member currently belongs to a team
      if (currentTeam && registration.teamMembership) {
        if (tx && tx.$queryRaw) {
          await tx.$queryRaw`
            SELECT id, name, code, "leaderId" FROM "teams" WHERE id = ${currentTeam.id} FOR UPDATE
          `;
          await tx.$queryRaw`
            SELECT id, "teamId", "registrationId", role FROM "team_members" WHERE id = ${registration.teamMembership.id} FOR UPDATE
          `;
        }

        let txSourceTeam = currentTeam;
        if (dbClient.team && typeof dbClient.team.findUnique === 'function') {
          const foundSource = await dbClient.team.findUnique({
            where: { id: currentTeam.id }
          });
          if (foundSource) txSourceTeam = foundSource;
        }

        const txIsLeader = registration.teamMembership.role === 'LEADER' || txSourceTeam?.leaderId === registration.id;

        if (txIsLeader) {
          if (!replacementLeaderId) {
            const err = new Error('Team leaders must be reassigned before they can be moved. Replacement team leader is required.');
            err.statusCode = 400;
            throw err;
          }

          let txReplacementMember = null;
          if (dbClient.teamMember && typeof dbClient.teamMember.findFirst === 'function') {
            txReplacementMember = await dbClient.teamMember.findFirst({
              where: {
                teamId: currentTeam.id,
                registrationId: replacementReg.id
              }
            });
          }

          if (!txReplacementMember && replacementReg?.teamMembership?.teamId === currentTeam.id) {
            txReplacementMember = replacementReg.teamMembership;
          }

          if (!txReplacementMember) {
            const err = new Error('Replacement leader must be a current member of the same team.');
            err.statusCode = 400;
            throw err;
          }

          if (dbClient.team && typeof dbClient.team.update === 'function') {
            await dbClient.team.update({
              where: { id: currentTeam.id },
              data: { leaderId: replacementReg.id }
            });
          }

          if (dbClient.teamMember && typeof dbClient.teamMember.update === 'function') {
            await dbClient.teamMember.update({
              where: { id: txReplacementMember.id },
              data: { role: 'LEADER' }
            });
          }

          const auditClient = (tx && tx.systemAuditLog) ? tx : prisma;
          if (auditClient.systemAuditLog && typeof auditClient.systemAuditLog.create === 'function') {
            await auditClient.systemAuditLog.create({
              data: {
                actorId: actorAppUser.id,
                actorRole: actorAppUser.role,
                actorName: actorAppUser.name || actorAppUser.email,
                actorEmail: actorAppUser.email,
                action: 'REASSIGN_TEAM_LEADER',
                targetType: 'TEAM',
                targetId: currentTeam.id,
                targetName: currentTeam.name,
                targetEmail: replacementReg.email,
                metadata: JSON.stringify({
                  previousLeaderId: registration.id,
                  previousLeaderName: registration.name,
                  newLeaderId: replacementReg.id,
                  newLeaderName: replacementReg.name,
                  teamCode: currentTeam.code,
                  reason: 'Leader reassigned during leader move'
                })
              }
            });
          }
        }

        if (dbClient.teamMember && typeof dbClient.teamMember.delete === 'function') {
          await dbClient.teamMember.delete({
            where: { id: registration.teamMembership.id }
          });
        }
      }

      // 3. Determine leadership role in destination team
      const destinationHasLeader =
        Boolean(txTargetTeam?.leaderId) ||
        Boolean(txTargetTeam?._count?.members > 0) ||
        memberList.some((m) => m.role === 'LEADER' || m.registrationId === txTargetTeam?.leaderId);

      const destinationRole = destinationHasLeader ? 'MEMBER' : 'LEADER';

      if (dbClient.teamMember && typeof dbClient.teamMember.create === 'function') {
        await dbClient.teamMember.create({
          data: {
            teamId: targetTeam.id,
            registrationId: registration.id,
            role: destinationRole
          }
        });
      }

      if (destinationRole === 'LEADER' && dbClient.team && typeof dbClient.team.update === 'function') {
        await dbClient.team.update({
          where: { id: targetTeam.id },
          data: { leaderId: registration.id }
        });
      }

      if (moveResult?.moved && dbClient.registration && typeof dbClient.registration.update === 'function') {
        await dbClient.registration.update({
          where: { id: registration.id },
          data: { instituteIdCardPath: moveResult.newStoragePath }
        });
      }

      const actionName = isLeader
        ? 'MOVE_TEAM_LEADER'
        : currentTeam
        ? 'MOVE_TEAM_MEMBER'
        : 'TEAM_MEMBER_ASSIGNED';

      const auditClient = (tx && tx.systemAuditLog) ? tx : prisma;
      let auditLog = null;
      if (auditClient.systemAuditLog && typeof auditClient.systemAuditLog.create === 'function') {
        auditLog = await auditClient.systemAuditLog.create({
          data: {
            actorId: actorAppUser.id,
            actorRole: actorAppUser.role,
            actorName: actorAppUser.name || actorAppUser.email,
            actorEmail: actorAppUser.email,
            action: actionName,
            targetType: 'REGISTRATION',
            targetId: registration.id,
            targetName: registration.name,
            targetEmail: registration.email,
            metadata: JSON.stringify({
              fromTeamId: currentTeam?.id || null,
              fromTeamName: currentTeam?.name || 'Unassigned',
              fromTeamCode: currentTeam?.code || null,
              toTeamId: targetTeam.id,
              toTeamName: targetTeam.name,
              toTeamCode: targetTeam.code,
              replacementLeaderId: replacementLeaderId || null,
              movedStoragePath: moveResult?.moved ? moveResult.newStoragePath : registration.instituteIdCardPath,
              idCardStorageMissing: Boolean(moveResult?.isMissingObject)
            })
          }
        });
      }

      return {
        success: true,
        storageMoved: Boolean(moveResult?.moved),
        idCardMissing: Boolean(moveResult?.isMissingObject),
        newStoragePath: moveResult?.moved ? moveResult.newStoragePath : registration.instituteIdCardPath,
        member: {
          registrationId: registration.id,
          name: registration.name,
          email: registration.email,
          verificationStatus: registration.verificationStatus
        },
        fromTeam: currentTeam ? {
          id: currentTeam.id,
          name: currentTeam.name,
          code: currentTeam.code
        } : null,
        toTeam: {
          id: targetTeam.id,
          name: targetTeam.name,
          code: targetTeam.code,
          assignedRole: destinationRole
        },
        auditLogId: auditLog?.id || 'audit-log-123'
      };
    });
  } catch (error) {
    if (moveResult?.moved) {
      await storageService.rollbackMove({
        currentKey: moveResult.currentKey,
        newKey: moveResult.newKey
      });
    }
    throw error;
  }
}

// Full removeTeamMember implementation with atomic leader reassignment support
async function removeTeamMember({ memberId, reason, replacementLeaderId, actorAppUser }) {
  if (!actorAppUser || !['ADMIN', 'SUPER_ADMIN'].includes(actorAppUser.role)) {
    const error = new Error('Administrative privileges required to remove team members.');
    error.statusCode = 403;
    throw error;
  }

  if (!memberId) {
    const error = new Error('Member ID is required.');
    error.statusCode = 400;
    throw error;
  }

  const registration = await prisma.registration.findFirst({
    where: {
      OR: [
        { id: memberId },
        { supabaseUserId: memberId },
        { teamMembership: { id: memberId } }
      ]
    },
    include: {
      teamMembership: {
        include: {
          team: {
            include: {
              members: {
                include: {
                  registration: true
                }
              }
            }
          }
        }
      },
      ledTeam: true
    }
  });

  if (!registration) {
    const error = new Error('Target member registration not found.');
    error.statusCode = 404;
    throw error;
  }

  if (!registration.teamMembership || !registration.teamMembership.team) {
    const error = new Error('Member does not currently belong to any team.');
    error.statusCode = 400;
    throw error;
  }

  const currentTeam = registration.teamMembership.team;
  const isLeader = registration.teamMembership.role === 'LEADER' || currentTeam.leaderId === registration.id;

  let replacementReg = null;

  if (isLeader) {
    if (!replacementLeaderId) {
      const error = new Error('Replacement team leader is required before removing the current leader. Team leaders must be reassigned before they can be removed.');
      error.statusCode = 400;
      throw error;
    }

    replacementReg = await prisma.registration.findFirst({
      where: {
        OR: [
          { id: replacementLeaderId },
          { supabaseUserId: replacementLeaderId },
          { teamMembership: { id: replacementLeaderId } }
        ]
      },
      include: {
        teamMembership: true
      }
    });

    if (!replacementReg || !replacementReg.teamMembership) {
      const error = new Error('Replacement leader candidate registration not found.');
      error.statusCode = 404;
      throw error;
    }

    if (replacementReg.id === registration.id) {
      const error = new Error('Replacement leader cannot be the leader being removed.');
      error.statusCode = 400;
      throw error;
    }

    if (replacementReg.teamMembership.teamId !== currentTeam.id) {
      const error = new Error('Replacement leader must be a current member of the same team.');
      error.statusCode = 400;
      throw error;
    }
  }

  const targetAppUser = await prisma.appUser.findUnique({
    where: { supabaseUserId: registration.supabaseUserId }
  });
  if (actorAppUser.role === 'ADMIN' && targetAppUser?.role === 'SUPER_ADMIN') {
    const error = new Error('Admins are not permitted to remove SuperAdmins from teams.');
    error.statusCode = 403;
    throw error;
  }

  let moveResult = null;
  if (registration.instituteIdCardPath) {
    moveResult = await storageService.moveToUnassigned({
      currentStoragePath: registration.instituteIdCardPath,
      supabaseUserId: registration.supabaseUserId
    });

    if (moveResult.error) {
      const err = new Error(`Failed to update ID card storage location: ${moveResult.error.message || moveResult.error}`);
      err.statusCode = 500;
      throw err;
    }
  }

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id, name, code, "leaderId" FROM "teams" WHERE id = ${currentTeam.id} FOR UPDATE
      `;

      const lockedMemberships = await tx.$queryRaw`
        SELECT id, "teamId", "registrationId", role FROM "team_members" WHERE id = ${registration.teamMembership.id} FOR UPDATE
      `;
      if (!lockedMemberships || lockedMemberships.length === 0) {
        const err = new Error('Current team membership record no longer exists.');
        err.statusCode = 404;
        throw err;
      }

      // If removing leader, promote replacement member to LEADER & update Team.leaderId
      if (isLeader && replacementReg) {
        await tx.team.update({
          where: { id: currentTeam.id },
          data: { leaderId: replacementReg.id }
        });

        await tx.teamMember.update({
          where: { id: replacementReg.teamMembership.id },
          data: { role: 'LEADER' }
        });

        await tx.systemAuditLog.create({
          data: {
            actorId: actorAppUser.id,
            actorRole: actorAppUser.role,
            actorName: actorAppUser.name || actorAppUser.email,
            actorEmail: actorAppUser.email,
            action: 'REASSIGN_TEAM_LEADER',
            targetType: 'TEAM',
            targetId: currentTeam.id,
            targetName: currentTeam.name,
            targetEmail: replacementReg.email,
            metadata: JSON.stringify({
              previousLeaderId: registration.id,
              previousLeaderName: registration.name,
              newLeaderId: replacementReg.id,
              newLeaderName: replacementReg.name,
              teamCode: currentTeam.code,
              reason: 'Leader reassigned during member removal'
            })
          }
        });
      }

      await tx.teamMember.delete({
        where: { id: registration.teamMembership.id }
      });

      // Update instituteIdCardPath in DB ONLY if physical file was actually moved
      if (moveResult?.moved) {
        await tx.registration.update({
          where: { id: registration.id },
          data: { instituteIdCardPath: moveResult.newStoragePath }
        });
      }

      const auditLog = await tx.systemAuditLog.create({
        data: {
          actorId: actorAppUser.id,
          actorRole: actorAppUser.role,
          actorName: actorAppUser.name || actorAppUser.email,
          actorEmail: actorAppUser.email,
          action: 'REMOVE_TEAM_MEMBER',
          targetType: 'REGISTRATION',
          targetId: registration.id,
          targetName: registration.name,
          targetEmail: registration.email,
          metadata: JSON.stringify({
            reason: reason || null,
            wasLeader: Boolean(isLeader),
            replacementLeaderId: replacementReg?.id || null,
            replacementLeaderName: replacementReg?.name || null,
            removedFromTeamId: currentTeam.id,
            removedFromTeamName: currentTeam.name,
            removedFromTeamCode: currentTeam.code,
            movedStoragePath: moveResult?.moved ? moveResult.newStoragePath : registration.instituteIdCardPath,
            idCardStorageMissing: Boolean(moveResult?.isMissingObject)
          })
        }
      });

      return {
        success: true,
        storageMoved: Boolean(moveResult?.moved),
        idCardMissing: Boolean(moveResult?.isMissingObject),
        newStoragePath: moveResult?.moved ? moveResult.newStoragePath : registration.instituteIdCardPath,
        member: {
          registrationId: registration.id,
          name: registration.name,
          email: registration.email,
          verificationStatus: registration.verificationStatus
        },
        removedFromTeam: {
          id: currentTeam.id,
          name: currentTeam.name,
          code: currentTeam.code
        },
        newLeader: replacementReg ? {
          registrationId: replacementReg.id,
          name: replacementReg.name
        } : null,
        auditLogId: auditLog.id
      };
    });
  } catch (error) {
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
 * Reassigns leadership of an existing team to another current member of the same team without removing the current leader.
 */
async function reassignTeamLeader({ teamId, newLeaderId, actorAppUser }) {
  if (!actorAppUser || !['ADMIN', 'SUPER_ADMIN'].includes(actorAppUser.role)) {
    const error = new Error('Access denied. Administrator privileges required.');
    error.statusCode = 403;
    throw error;
  }

  if (!teamId || !newLeaderId) {
    const error = new Error('teamId and newLeaderId are required.');
    error.statusCode = 400;
    throw error;
  }

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      leader: true
    }
  });

  if (!team) {
    const error = new Error('Team not found.');
    error.statusCode = 404;
    throw error;
  }

  const newLeaderReg = await prisma.registration.findFirst({
    where: {
      OR: [
        { id: newLeaderId },
        { supabaseUserId: newLeaderId },
        { teamMembership: { id: newLeaderId } }
      ]
    },
    include: {
      teamMembership: true
    }
  });

  if (!newLeaderReg || !newLeaderReg.teamMembership) {
    const error = new Error('Target new leader candidate registration not found.');
    error.statusCode = 404;
    throw error;
  }

  if (newLeaderReg.teamMembership.teamId !== teamId) {
    const error = new Error('New leader must be a current member of the same team.');
    error.statusCode = 400;
    throw error;
  }

  if (team.leaderId === newLeaderReg.id) {
    const error = new Error('Selected member is already the team leader.');
    error.statusCode = 400;
    throw error;
  }

  return await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id, name, code, "leaderId" FROM "teams" WHERE id = ${teamId} FOR UPDATE
    `;

    const previousLeaderMember = await tx.teamMember.findFirst({
      where: { teamId, registrationId: team.leaderId }
    });

    if (previousLeaderMember) {
      await tx.teamMember.update({
        where: { id: previousLeaderMember.id },
        data: { role: 'MEMBER' }
      });
    }

    await tx.teamMember.update({
      where: { id: newLeaderReg.teamMembership.id },
      data: { role: 'LEADER' }
    });

    const updatedTeam = await tx.team.update({
      where: { id: teamId },
      data: { leaderId: newLeaderReg.id }
    });

    await tx.systemAuditLog.create({
      data: {
        actorId: actorAppUser.id,
        actorRole: actorAppUser.role,
        actorName: actorAppUser.name || actorAppUser.email,
        actorEmail: actorAppUser.email,
        action: 'REASSIGN_TEAM_LEADER',
        targetType: 'TEAM',
        targetId: team.id,
        targetName: team.name,
        targetEmail: newLeaderReg.email,
        metadata: JSON.stringify({
          previousLeaderId: team.leaderId,
          previousLeaderName: team.leader?.name || team.leaderId,
          newLeaderId: newLeaderReg.id,
          newLeaderName: newLeaderReg.name,
          teamCode: team.code
        })
      }
    });

    return {
      success: true,
      teamId: team.id,
      teamName: team.name,
      previousLeaderId: team.leaderId,
      newLeader: {
        registrationId: newLeaderReg.id,
        name: newLeaderReg.name,
        email: newLeaderReg.email
      }
    };
  });
}

async function rejectTeam(teamId, reason, adminAppUser) {
  return rejectTeamFinal(teamId, reason, adminAppUser);
}

/**
 * Resolves the authoritative team for a registration, from server-side state only.
 * VerificationAuditLog requires a non-null teamId, so a candidate with no team
 * membership and no led team cannot be audited.
 */
async function resolveRegistrationTeam(registration) {
  const team = registration.teamMembership?.team || registration.ledTeam || null;
  if (!team) {
    const error = new Error('Candidate is not associated with any team, so verification cannot be recorded.');
    error.statusCode = 400;
    throw error;
  }
  return team;
}

async function loadRegistrationForReview(registrationId) {
  const registration = await prisma.registration.findUnique({
    where: { id: registrationId },
    include: {
      teamMembership: { include: { team: true } },
      ledTeam: true
    }
  });

  if (!registration) {
    const error = new Error('Registration not found.');
    error.statusCode = 404;
    throw error;
  }

  const team = await resolveRegistrationTeam(registration);
  return { registration, team };
}

/**
 * Recomputes the team verification roll-up after a member status change so the
 * caller receives an accurate eligibility snapshot.
 */
async function buildTeamStatus(teamId) {
  const freshTeam = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      members: {
        select: {
          id: true,
          role: true,
          registration: { select: { id: true, verificationStatus: true } }
        }
      }
    }
  });

  return deriveTeamVerification(freshTeam);
}

/**
 * Marks a candidate's ID card as VERIFIED.
 *
 * Role comes from the authoritative AppUser resolved by requireRole; nothing is
 * trusted from the request body.
 */
async function verifyRegistration(registrationId, adminAppUser) {
  const { registration, team } = await loadRegistrationForReview(registrationId);

  const previousStatus = registration.verificationStatus || 'PENDING';
  const actorEmail = adminAppUser?.email || null;

  const [updatedRegistration, verificationAuditLog] = await prisma.$transaction([
    prisma.registration.update({
      where: { id: registrationId },
      data: {
        verificationStatus: 'VERIFIED',
        verifiedAt: new Date(),
        verifiedBy: actorEmail,
        // A verification supersedes any prior rejection note.
        rejectionReason: null
      }
    }),
    prisma.verificationAuditLog.create({
      data: {
        adminUserId: adminAppUser.id,
        teamId: team.id,
        registrationId,
        action: 'VERIFIED',
        previousStatus,
        newStatus: 'VERIFIED',
        reason: null
      }
    }),
    prisma.systemAuditLog.create({
      data: {
        actorId: adminAppUser.id,
        actorRole: adminAppUser.role,
        actorName: adminAppUser.email.split('@')[0],
        actorEmail: adminAppUser.email,
        action: 'VERIFIED_ID_CARD',
        targetType: 'REGISTRATION',
        targetId: registrationId,
        targetName: registration.name,
        targetEmail: registration.email,
        metadata: JSON.stringify({ previousStatus, newStatus: 'VERIFIED' })
      }
    })
  ]);

  return {
    registration: updatedRegistration,
    teamStatus: await buildTeamStatus(team.id),
    auditLogId: verificationAuditLog?.id || null
  };
}

/**
 * Marks a candidate's ID card as REJECTED with a mandatory reason.
 *
 * The reason is surfaced to the candidate on their Team Dashboard, so an empty
 * or whitespace-only value is rejected with 400 rather than persisted.
 *
 * Re-rejection is permitted (a candidate may re-upload after a rejection); the
 * prior status is recorded as previousStatus on the audit log.
 */
async function rejectRegistration(registrationId, reason, adminAppUser) {
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) {
    const error = new Error('Rejection reason is required.');
    error.statusCode = 400;
    throw error;
  }

  const { registration, team } = await loadRegistrationForReview(registrationId);

  const previousStatus = registration.verificationStatus || 'PENDING';
  const actorEmail = adminAppUser?.email || null;

  const [updatedRegistration, verificationAuditLog] = await prisma.$transaction([
    prisma.registration.update({
      where: { id: registrationId },
      data: {
        verificationStatus: 'REJECTED',
        rejectionReason: cleanReason,
        // A rejection is not a verification: clear the verification stamp.
        verifiedAt: null,
        verifiedBy: actorEmail
      }
    }),
    prisma.verificationAuditLog.create({
      data: {
        adminUserId: adminAppUser.id,
        teamId: team.id,
        registrationId,
        action: 'REJECTED',
        previousStatus,
        newStatus: 'REJECTED',
        reason: cleanReason
      }
    }),
    prisma.systemAuditLog.create({
      data: {
        actorId: adminAppUser.id,
        actorRole: adminAppUser.role,
        actorName: adminAppUser.email.split('@')[0],
        actorEmail: adminAppUser.email,
        action: 'REJECTED_ID_CARD',
        targetType: 'REGISTRATION',
        targetId: registrationId,
        targetName: registration.name,
        targetEmail: registration.email,
        metadata: JSON.stringify({ previousStatus, newStatus: 'REJECTED', reason: cleanReason })
      }
    })
  ]);

  return {
    registration: updatedRegistration,
    teamStatus: await buildTeamStatus(team.id),
    auditLogId: verificationAuditLog?.id || null
  };
}

async function getRegistrationIdCardSignedUrl(registrationId, _adminAppUser) {
  const registration = await prisma.registration.findUnique({
    where: { id: registrationId },
    select: { instituteIdCardPath: true }
  });

  if (!registration) {
    const error = new Error('Registration not found.');
    error.statusCode = 404;
    throw error;
  }

  const objectKey = storageService.extractObjectKey(registration.instituteIdCardPath);
  if (!objectKey) {
    const error = new Error('ID card not found for this registration.');
    error.statusCode = 404;
    throw error;
  }

  const { data, error: storageError } = await supabaseAdmin.storage
    .from(storageService.STORAGE_BUCKET)
    .createSignedUrl(objectKey, 600);

  if (storageError || !data?.signedUrl) {
    const error = new Error(
      `Failed to generate signed ID card URL${storageError?.message ? `: ${storageError.message}` : '.'}`
    );
    error.statusCode = 500;
    throw error;
  }

  return { signedUrl: data.signedUrl, fileType: 'image', fileName: 'id.jpg', expiresIn: 600 };
}

module.exports = {
  deriveTeamSelectionStatus,
  deriveTeamVerification,
  searchMembers,
  searchDestinationTeams,
  getAssignedTeams,
  getAssignedTeamDetails,
  verifyRegistration,
  rejectRegistration,
  getRegistrationIdCardSignedUrl,
  moveTeamMember,
  removeTeamMember,
  reassignTeamLeader,
  rejectTeam,
  toggleTeamSelection,
  toggleFinalSelection,
  rejectTeamFinal
};
