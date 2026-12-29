const { env } = require('../../config/env');
const { readPeriod, clock, assertOpen } = require('./period.service');
const { prisma } = require('../../config/db');
const { supabaseAdmin } = require('../../config/supabase');
const {
  EVALUATION_ROUNDS,
  EVALUATOR_ROLE_TO_ROUND
} = require('./evaluator.constants');

/**
 * Returns the evaluator's profile, authoritative role, and assigned evaluation round.
 */
async function getEvaluatorProfile(appUser) {
  const allowedRound = EVALUATOR_ROLE_TO_ROUND[appUser.role];
  if (!allowedRound) {
    const error = new Error('Current user is not an authorized evaluator.');
    error.statusCode = 403;
    throw error;
  }

  const [assignmentsCount, completedCount, draftCount] = await Promise.all([
    prisma.teamEvaluatorAssignment.count({
      where: { evaluatorId: appUser.id, round: allowedRound }
    }),
    prisma.teamEvaluation.count({
      where: { evaluatorId: appUser.id, round: allowedRound, status: 'SUBMITTED' }
    }),
    prisma.teamEvaluation.count({
      where: { evaluatorId: appUser.id, round: allowedRound, status: 'DRAFT' }
    })
  ]);

  return {
    id: appUser.id,
    email: appUser.email,
    name: appUser.name || appUser.email.split('@')[0],
    role: appUser.role,
    round: allowedRound,
    period: await readPeriod(allowedRound),
    roundLabel: allowedRound === EVALUATION_ROUNDS.ROUND_1 ? 'Round 1 — Virtual Phase' : 'Round 2 — Final Phase',
    criteria: (await prisma.evaluationCriteria.findUniqueOrThrow({ where: { round: allowedRound } })).items,
    stats: {
      totalAssigned: assignmentsCount,
      completed: completedCount,
      drafts: draftCount,
      pending: assignmentsCount - completedCount
    }
  };
}

/**
 * Lists teams assigned specifically to the calling evaluator for their designated round.
 * Does NOT leak unassigned teams or student ID cards.
 */
async function getAssignedTeams(appUser) {
  const allowedRound = EVALUATOR_ROLE_TO_ROUND[appUser.role];
  if (!allowedRound) {
    const error = new Error('Forbidden. Evaluator access required.');
    error.statusCode = 403;
    throw error;
  }

  const assignments = await prisma.teamEvaluatorAssignment.findMany({
    where: {
      evaluatorId: appUser.id,
      round: allowedRound
    },
    include: {
      team: {
        select: {
          id: true,
          name: true,
          code: true,
          virtualScoresLocked: true,
          submissions: {
            where: { round: allowedRound },
            select: {
              problemStatementId: true,
              githubUrl: true,
              driveUrl: true,
              submittedAt: true
            }
          }
        }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  const teamIds = assignments.map((a) => a.teamId);

  // Fetch current evaluator's existing evaluations for these teams
  const evaluations = await prisma.teamEvaluation.findMany({
    where: {
      evaluatorId: appUser.id,
      round: allowedRound,
      teamId: { in: teamIds }
    }
  });

  const evalMap = new Map();
  evaluations.forEach((ev) => {
    evalMap.set(ev.teamId, ev);
  });

  return assignments.map((a) => {
    const evaluation = evalMap.get(a.teamId) || null;
    return {
      assignmentId: a.id,
      assignedAt: a.createdAt,
      round: a.round,
      team: {
        id: a.team.id,
        name: a.team.name,
        code: a.team.code,
        selectionLocked: allowedRound === 'ROUND_1' && a.team.virtualScoresLocked,
        hasSubmission: Boolean(a.team.submissions[0]),
        submission: a.team.submissions[0] || null
      },
      evaluation: evaluation
        ? {
            id: evaluation.id,
            status: evaluation.status,
            totalScore: evaluation.totalScore,
            scores: evaluation.scores,
            feedback: evaluation.feedback,
            submittedAt: evaluation.submittedAt,
            updatedAt: evaluation.updatedAt
          }
        : null
    };
  });
}

/**
 * Retrieves details and submission materials of an assigned team for evaluation.
 */
async function getTeamForEvaluation(appUser, teamId) {
  const allowedRound = EVALUATOR_ROLE_TO_ROUND[appUser.role];
  if (!allowedRound) {
    const error = new Error('Forbidden. Evaluator access required.');
    error.statusCode = 403;
    throw error;
  }

  const assignment = await prisma.teamEvaluatorAssignment.findUnique({
    where: {
      teamId_evaluatorId_round: {
        teamId,
        evaluatorId: appUser.id,
        round: allowedRound
      }
    },
    include: {
      team: {
        select: {
          id: true,
          name: true,
          code: true,
          virtualScoresLocked: true,
          submissions: {
            where: { round: allowedRound },
            select: {
              id: true,
              problemStatementId: true,
              githubUrl: true,
              driveUrl: true,
              submittedAt: true
            }
          }
        }
      }
    }
  });

  if (!assignment) {
    const error = new Error('Team is not assigned to you for this evaluation round.');
    error.statusCode = 404;
    throw error;
  }

  const evaluation = await prisma.teamEvaluation.findUnique({
    where: {
      teamId_evaluatorId_round: {
        teamId,
        evaluatorId: appUser.id,
        round: allowedRound
      }
    }
  });

  const rubric = await prisma.evaluationCriteria.findUniqueOrThrow({ where: { round: allowedRound } });
  return {
    period: await readPeriod(allowedRound, allowedRound === 'ROUND_1' && assignment.team.virtualScoresLocked),
    assignmentId: assignment.id,
    round: allowedRound,
    criteria: rubric.items,
    criteriaRevision: rubric.revision,
    team: {
      id: assignment.team.id,
      name: assignment.team.name,
      code: assignment.team.code,
      submission: assignment.team.submissions[0] || null
    },
    evaluation: evaluation
      ? {
          id: evaluation.id,
          status: evaluation.status,
          totalScore: evaluation.totalScore,
          scores: evaluation.scores,
          feedback: evaluation.feedback,
          submittedAt: evaluation.submittedAt,
          updatedAt: evaluation.updatedAt
        }
      : null
  };
}

/**
 * Saves draft or finalizes an evaluation for an assigned team.
 * Server authoritative scoring & validation.
 */
async function saveEvaluation(appUser, teamId, { scores, feedback, criteriaRevision, finalize = false }) {
  const allowedRound = EVALUATOR_ROLE_TO_ROUND[appUser.role];
  if (!allowedRound) {
    const error = new Error('Forbidden. Evaluator access required.');
    error.statusCode = 403;
    throw error;
  }

  return prisma.$transaction(async tx => {
    // Hold the assignment, team and period through the score write. Selection and schedule
    // changes must serialize with this transaction, including first-time score creation.
    const [team] = await tx.$queryRaw`
      SELECT t.name, t."virtualScoresLocked" FROM teams t
      JOIN team_evaluator_assignments a ON a."teamId" = t.id
      WHERE t.id = ${teamId} AND a."evaluatorId" = ${appUser.id}
        AND a.round = ${allowedRound}::"EvaluationRound"
      FOR SHARE OF t, a`;
    if (!team) throw Object.assign(new Error('Team is not assigned to you for this evaluation round.'), { statusCode: 403 });
    const [period] = await tx.$queryRaw`
      SELECT "startsAt", "endsAt" FROM evaluation_periods
      WHERE round = ${allowedRound}::"EvaluationRound" FOR SHARE`;
    const now = await clock(tx);
    assertOpen(period, now, allowedRound === 'ROUND_1' && team.virtualScoresLocked);
    const existingEval = await tx.teamEvaluation.findUnique({
      where: { teamId_evaluatorId_round: { teamId, evaluatorId: appUser.id, round: allowedRound } }
    });

    const { items: criteriaList, revision } = await tx.evaluationCriteria.findUniqueOrThrow({ where: { round: allowedRound } });
    if (criteriaRevision !== undefined && criteriaRevision !== revision) {
      throw Object.assign(new Error('Criteria changed. Refresh and review the latest marks before saving.'), { statusCode: 409 });
    }
    const criteriaMap = new Map(criteriaList.map((c) => [c.key, c]));

    const sanitizedScores = {};
    let totalScore = 0;

    if (scores && typeof scores === 'object') {
      for (const [key, value] of Object.entries(scores)) {
        if (!criteriaMap.has(key)) {
          throw Object.assign(new Error('Unknown scoring criterion. Refresh the evaluation.'), { statusCode: 400 });
        }

        const criterion = criteriaMap.get(key);
        const numVal = Number(value);

        if (Number.isNaN(numVal) || numVal < 0 || numVal > criterion.maxScore) {
          const error = new Error(`Invalid score for ${criterion.label}. Score must be between 0 and ${criterion.maxScore}.`);
          error.statusCode = 400;
          throw error;
        }

        sanitizedScores[key] = numVal;
        totalScore += numVal;
      }
    }

    // If finalizing, strictly verify that ALL criteria have been provided
    if (finalize) {
      for (const criterion of criteriaList) {
        if (sanitizedScores[criterion.key] === undefined || sanitizedScores[criterion.key] === null) {
          const error = new Error(`Cannot finalize evaluation. Missing required score for '${criterion.label}'.`);
          error.statusCode = 400;
          throw error;
        }
      }
    }

    const cleanFeedback = typeof feedback === 'string' ? feedback.trim() : (existingEval?.feedback || '');

    const evaluationStatus = finalize ? 'SUBMITTED' : 'DRAFT';
    const submittedAt = finalize ? now : null;

    const evaluation = await tx.teamEvaluation.upsert({
      where: {
        teamId_evaluatorId_round: {
          teamId,
          evaluatorId: appUser.id,
          round: allowedRound
        }
      },
      create: {
        teamId,
        evaluatorId: appUser.id,
        round: allowedRound,
        status: evaluationStatus,
        totalScore: Number(totalScore.toFixed(2)),
        scores: sanitizedScores,
        feedback: cleanFeedback,
        submittedAt
      },
      update: {
        status: evaluationStatus,
        totalScore: Number(totalScore.toFixed(2)),
        scores: sanitizedScores,
        feedback: cleanFeedback,
        submittedAt
      }
    });

    if (finalize) {
      await tx.systemAuditLog.create({
        data: {
          actorId: appUser.id,
          actorRole: appUser.role,
          actorName: appUser.email.split('@')[0],
          actorEmail: appUser.email,
          action: 'SUBMIT_EVALUATION',
          targetType: 'TEAM_EVALUATION',
          targetId: evaluation.id,
          targetName: team.name,
          metadata: JSON.stringify({
            teamId,
            teamName: team.name,
            round: allowedRound,
            totalScore: evaluation.totalScore,
            scores: sanitizedScores
          })
        }
      });
    }

    // A queued write may have crossed the exclusive end. Roll back the score and audit together.
    assertOpen(period, await clock(tx));
    return {
      ...evaluation,
      criteria: criteriaList
    };
  });
}

// ============================================================================
// ADMINISTRATIVE EVALUATOR ASSIGNMENT SERVICES (ADMIN & SUPER_ADMIN)
// ============================================================================

/**
 * Lists all evaluators with their current active assignments.
 */
async function listEvaluators(roundFilter) {
  const where = {
    role: { in: ['EVALUATOR_L1', 'EVALUATOR_L2'] },
    status: 'ACTIVE'
  };

  if (roundFilter) {
    if (roundFilter === EVALUATION_ROUNDS.ROUND_1) {
      where.role = 'EVALUATOR_L1';
    } else if (roundFilter === EVALUATION_ROUNDS.ROUND_2) {
      where.role = 'EVALUATOR_L2';
    }
  }

  const evaluators = await prisma.appUser.findMany({
    where,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      createdAt: true,
      evaluatorAssignments: {
        select: {
          id: true,
          round: true,
          teamId: true,
          team: {
            select: {
              id: true,
              name: true,
              code: true
            }
          }
        }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  return evaluators.map((ev) => ({
    id: ev.id,
    email: ev.email,
    name: ev.name || ev.email.split('@')[0],
    role: ev.role,
    status: ev.status,
    round: EVALUATOR_ROLE_TO_ROUND[ev.role],
    roundLabel: ev.role === 'EVALUATOR_L1' ? 'Round 1 (Virtual)' : 'Round 2 (Final)',
    assignmentsCount: ev.evaluatorAssignments.length,
    assignments: ev.evaluatorAssignments
  }));
}

/**
 * Lists all evaluator assignments with optional round, evaluator, and team filters.
 */
async function listAssignments({ round, evaluatorId, teamId } = {}) {
  const where = {};
  if (round) where.round = round;
  if (evaluatorId) where.evaluatorId = evaluatorId;
  if (teamId) where.teamId = teamId;

  const assignments = await prisma.teamEvaluatorAssignment.findMany({
    where,
    include: {
      evaluator: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true
        }
      },
      team: {
        select: {
          id: true,
          name: true,
          code: true,
          adminSelected: true,
          finalSelected: true,
          submissions: {
            select: {
              round: true,
              id: true,
              submittedAt: true
            }
          }
        }
      },
      assignedBy: {
        select: {
          id: true,
          email: true,
          role: true
        }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  // Attach evaluation progress
  const evaluations = await prisma.teamEvaluation.findMany({
    where: {
      OR: assignments.map((a) => ({
        teamId: a.teamId,
        evaluatorId: a.evaluatorId,
        round: a.round
      }))
    }
  });

  const evalMap = new Map();
  evaluations.forEach((ev) => {
    evalMap.set(`${ev.teamId}_${ev.evaluatorId}_${ev.round}`, ev);
  });

  return assignments.map((a) => {
    const evaluation = evalMap.get(`${a.teamId}_${a.evaluatorId}_${a.round}`) || null;
    return {
      id: a.id,
      round: a.round,
      createdAt: a.createdAt,
      evaluator: {
        id: a.evaluator.id,
        email: a.evaluator.email,
        name: a.evaluator.name || a.evaluator.email.split('@')[0],
        role: a.evaluator.role
      },
      team: {
        id: a.team.id,
        name: a.team.name,
        code: a.team.code,
        adminSelected: a.team.adminSelected,
        finalSelected: a.team.finalSelected,
        hasSubmission: a.team.submissions.some(item => item.round === a.round)
      },
      assignedBy: {
        id: a.assignedBy.id,
        email: a.assignedBy.email,
        name: a.assignedBy.email.split('@')[0]
      },
      evaluation: evaluation
        ? {
            id: evaluation.id,
            status: evaluation.status,
            totalScore: evaluation.totalScore,
            submittedAt: evaluation.submittedAt
          }
        : null
    };
  });
}

/**
 * Assigns one or more teams to a specified evaluator.
 * Validates evaluator role against round requirements.
 */
async function assignTeamsToEvaluator({ evaluatorId, teamIds, round, adminAppUser }) {
  if (!evaluatorId || !Array.isArray(teamIds) || teamIds.length === 0) {
    const error = new Error('Evaluator ID and an array of team IDs are required.');
    error.statusCode = 400;
    throw error;
  }

  const evaluator = await prisma.appUser.findUnique({
    where: { id: evaluatorId }
  });

  if (!evaluator) {
    const error = new Error('Evaluator not found.');
    error.statusCode = 404;
    throw error;
  }

  if (evaluator.status !== 'ACTIVE') {
    const error = new Error('Cannot assign teams to an inactive/disabled evaluator.');
    error.statusCode = 400;
    throw error;
  }

  if (!['EVALUATOR_L1', 'EVALUATOR_L2'].includes(evaluator.role)) {
    const error = new Error(`User ${evaluator.email} is not an evaluator (Role: ${evaluator.role}).`);
    error.statusCode = 400;
    throw error;
  }

  const expectedRound = EVALUATOR_ROLE_TO_ROUND[evaluator.role];
  if (round && round !== expectedRound) {
    const error = new Error(`Mismatched round. Role ${evaluator.role} can only be assigned to ${expectedRound}.`);
    error.statusCode = 400;
    throw error;
  }

  const targetRound = expectedRound;

  // Validate teams exist
  const existingTeams = await prisma.team.findMany({
    where: { id: { in: teamIds } },
    select: { id: true, name: true, code: true }
  });

  if (existingTeams.length === 0) {
    const error = new Error('No valid teams found for assignment.');
    error.statusCode = 404;
    throw error;
  }

  const validTeamIds = existingTeams.map((t) => t.id);

  // Execute assignment batch using transactions
  const results = await prisma.$transaction(
    validTeamIds.map((teamId) =>
      prisma.teamEvaluatorAssignment.upsert({
        where: {
          teamId_evaluatorId_round: {
            teamId,
            evaluatorId,
            round: targetRound
          }
        },
        create: {
          teamId,
          evaluatorId,
          round: targetRound,
          assignedById: adminAppUser.id
        },
        update: {
          assignedById: adminAppUser.id
        }
      })
    )
  );

  await prisma.systemAuditLog.create({
    data: {
      actorId: adminAppUser.id,
      actorRole: adminAppUser.role,
      actorName: adminAppUser.email.split('@')[0],
      actorEmail: adminAppUser.email,
      action: 'ASSIGN_EVALUATOR_TEAMS',
      targetType: 'APP_USER',
      targetId: evaluator.id,
      targetName: evaluator.email.split('@')[0],
      targetEmail: evaluator.email,
      metadata: JSON.stringify({
        evaluatorId,
        evaluatorEmail: evaluator.email,
        round: targetRound,
        teamIds: validTeamIds,
        count: results.length
      })
    }
  });

  return {
    success: true,
    assignedCount: results.length,
    round: targetRound,
    evaluator: {
      id: evaluator.id,
      email: evaluator.email,
      role: evaluator.role
    }
  };
}

/**
 * Removes an evaluator assignment.
 */
async function removeAssignment(assignmentId, adminAppUser) {
  const assignment = await prisma.teamEvaluatorAssignment.findUnique({
    where: { id: assignmentId },
    include: {
      evaluator: { select: { id: true, email: true } },
      team: { select: { id: true, name: true } }
    }
  });

  if (!assignment) {
    const error = new Error('Assignment not found.');
    error.statusCode = 404;
    throw error;
  }

  await prisma.teamEvaluatorAssignment.delete({
    where: { id: assignmentId }
  });

  await prisma.systemAuditLog.create({
    data: {
      actorId: adminAppUser.id,
      actorRole: adminAppUser.role,
      actorName: adminAppUser.email.split('@')[0],
      actorEmail: adminAppUser.email,
      action: 'REMOVE_EVALUATOR_ASSIGNMENT',
      targetType: 'TEAM_EVALUATOR_ASSIGNMENT',
      targetId: assignmentId,
      targetName: `${assignment.team.name} -> ${assignment.evaluator.email}`,
      metadata: JSON.stringify({
        teamId: assignment.teamId,
        teamName: assignment.team.name,
        evaluatorId: assignment.evaluatorId,
        evaluatorEmail: assignment.evaluator.email,
        round: assignment.round
      })
    }
  });

  return { success: true, message: 'Assignment removed successfully.' };
}

/**
 * Creates a new evaluator account (EVALUATOR_L1 or EVALUATOR_L2) securely.
 * Allowed callers: ADMIN and SUPER_ADMIN.
 */
async function createEvaluator({ name, email, role, password, adminAppUser }) {
  if (!email || !role) {
    const error = new Error('Both email and evaluator role are required.');
    error.statusCode = 400;
    throw error;
  }

  const cleanEmail = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(cleanEmail)) {
    const error = new Error('Invalid email address format.');
    error.statusCode = 400;
    throw error;
  }

  const validRoles = ['EVALUATOR_L1', 'EVALUATOR_L2'];
  if (!validRoles.includes(role)) {
    const error = new Error(`Invalid evaluator role. Must be one of: ${validRoles.join(', ')}`);
    error.statusCode = 400;
    throw error;
  }

  const cleanName = (name && typeof name === 'string' && name.trim()) || cleanEmail.split('@')[0];

  if (!password || typeof password !== 'string' || password.length < 8) {
    const error = new Error('Password must be at least 8 characters long.');
    error.statusCode = 400;
    throw error;
  }

  const where = { email: { equals: cleanEmail, mode: 'insensitive' } };
  const duplicate = () => Object.assign(new Error('An account with this email already exists.'), { statusCode: 409 });
  if (env.SUPER_ADMIN_EMAILS.includes(cleanEmail) || await prisma.appUser.findFirst({ where }) ||
      await prisma.registration.findFirst({ where }) || await prisma.deletedAccount.findUnique({ where: { normalizedEmail: cleanEmail } })) {
    throw duplicate();
  }

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: cleanEmail, password, email_confirm: true, user_metadata: { role, name: cleanName }
  }).catch(() => ({ error: {} }));
  if (error || !data?.user?.id) {
    if (['email_exists', 'user_already_exists'].includes(error?.code) || /already/i.test(error?.message) || error?.status === 409) throw duplicate();
    throw Object.assign(new Error('Could not create the sign-in account.'), { statusCode: 400 });
  }

  const supabaseUserId = data.user.id;
  let appUser;
  try {
    appUser = await prisma.$transaction(async tx => {
      const created = await tx.appUser.create({
        data: { supabaseUserId, email: cleanEmail, name: cleanName, role, status: 'ACTIVE' }
      });
      await tx.systemAuditLog.create({ data: {
        actorId: adminAppUser.id, actorRole: adminAppUser.role,
        action: 'CREATE_EVALUATOR', targetType: 'APP_USER', targetId: created.id,
        metadata: JSON.stringify({ role })
      } });
      return created;
    });
  } catch (dbErr) {
    // Never delete a linked identity if the database commit acknowledgement was lost.
    const linked = await prisma.appUser.findUnique({ where: { supabaseUserId } });
    if (!linked) await supabaseAdmin.auth.admin.deleteUser(supabaseUserId).catch(() => {});
    if (dbErr.code === 'P2002') throw duplicate();
    throw Object.assign(new Error('Failed to persist evaluator account in database.'), { statusCode: 500 });
  }

  const targetRound = EVALUATOR_ROLE_TO_ROUND[role];
  return {
    id: appUser.id,
    email: appUser.email,
    name: cleanName,
    role: appUser.role,
    status: appUser.status,
    round: targetRound,
    roundLabel: role === 'EVALUATOR_L1' ? 'Round 1 (Virtual)' : 'Round 2 (Final)',
    assignmentsCount: 0,
    assignments: []
  };
}

module.exports = {
  getEvaluatorProfile,
  getAssignedTeams,
  getTeamForEvaluation,
  saveEvaluation,
  listEvaluators,
  listAssignments,
  assignTeamsToEvaluator,
  removeAssignment,
  createEvaluator
};
