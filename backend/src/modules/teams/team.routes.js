const { Router } = require('express');
const { authenticate } = require('../../middlewares/auth.middleware');
const { validate } = require('../../middlewares/validate.middleware');
const { createTeamSchema, joinTeamSchema } = require('./team.schema');
const {
  handleCreateTeam,
  handleJoinTeam,
  handleGetMyTeam,
  handleRemoveMember,
  handleLeaveTeam
} = require('./team.controller');

const router = Router();

// All team routes require an authenticated candidate session
router.use(authenticate);

// POST /api/v1/teams - Create a team (caller becomes LEADER)
router.post('/', validate(createTeamSchema), handleCreateTeam);

// POST /api/v1/teams/join - Join team via unique code
router.post('/join', validate(joinTeamSchema), handleJoinTeam);

// GET /api/v1/teams/my-team - Get caller's active team details
router.get('/my-team', handleGetMyTeam);

// DELETE /api/v1/teams/:teamId/members/:memberId - Leader removes a team member
router.delete('/:teamId/members/:memberId', handleRemoveMember);

// POST /api/v1/teams/:teamId/leave - Regular member voluntarily leaves team
router.post('/:teamId/leave', handleLeaveTeam);

module.exports = router;
