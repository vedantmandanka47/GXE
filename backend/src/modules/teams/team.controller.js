const teamService = require('./team.service');
const registrationService = require('../registration/registration.service');

/**
 * Helper to retrieve candidate registration from authenticated user ID
 */
async function getCallerRegistration(req) {
  const supabaseUserId = req.user?.id;
  if (!supabaseUserId) {
    return null;
  }
  return await registrationService.getRegistrationByUserId(supabaseUserId);
}

/**
 * POST /api/v1/teams
 * Create a new team with caller as LEADER
 */
async function handleCreateTeam(req, res, next) {
  try {
    const registration = await getCallerRegistration(req);
    if (!registration) {
      return res.status(403).json({
        success: false,
        message: 'Completed student registration required before creating a team'
      });
    }

    const team = await teamService.createTeam(registration.id, req.body);

    return res.status(201).json({
      success: true,
      message: 'Team created successfully',
      data: team
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/teams/join
 * Join an existing team using its team code
 */
async function handleJoinTeam(req, res, next) {
  try {
    const registration = await getCallerRegistration(req);
    if (!registration) {
      return res.status(403).json({
        success: false,
        message: 'Completed student registration required before joining a team'
      });
    }

    const result = await teamService.joinTeam(registration.id, req.body.teamCode);

    return res.status(200).json({
      success: true,
      message: 'Successfully joined team',
      data: result
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/v1/teams/my-team
 * View current team information, code, and members
 */
async function handleGetMyTeam(req, res, next) {
  try {
    const registration = await getCallerRegistration(req);
    if (!registration) {
      return res.status(403).json({
        success: false,
        message: 'Completed student registration required to view team details'
      });
    }

    const team = await teamService.getMyTeam(registration.id);

    return res.status(200).json({
      success: true,
      data: team
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/v1/teams/:teamId/members/:memberId
 * Team membership is locked. Leaders and normal users cannot remove members.
 */
async function handleRemoveMember(req, res) {
  return res.status(403).json({
    success: false,
    message: 'Team membership is locked. Contact an administrator to change your team.'
  });
}

/**
 * POST /api/v1/teams/:teamId/leave
 * Team membership is locked. Regular members and leaders cannot leave.
 */
async function handleLeaveTeam(req, res) {
  return res.status(403).json({
    success: false,
    message: 'Team membership is locked. Contact an administrator to change your team.'
  });
}

module.exports = {
  handleCreateTeam,
  handleJoinTeam,
  handleGetMyTeam,
  handleRemoveMember,
  handleLeaveTeam
};
