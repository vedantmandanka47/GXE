const { Router } = require('express');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');
const adminController = require('./admin.controller');

const router = Router();

// All routes here require authentication and at least ADMIN role (SUPER_ADMIN included)
router.use(authenticate, requireRole('ADMIN'));

// GET /api/v1/admin/members/search - Search candidates/students by name, email, or enrollment number
router.get('/members/search', adminController.searchMembers);

// GET /api/v1/admin/teams/search - Search destination teams by team name or code
router.get('/teams/search', adminController.searchDestinationTeams);

// GET /api/v1/admin/teams - List assigned teams with verification stats
router.get('/teams', adminController.getAssignedTeams);

// GET /api/v1/admin/teams/:teamId - Get single team details, members, and verification audit trail
router.get('/teams/:teamId', adminController.getTeamDetails);

// POST /api/v1/admin/registrations/:registrationId/verify - Verify student ID card
router.post('/registrations/:registrationId/verify', adminController.verifyMember);

// POST /api/v1/admin/registrations/:registrationId/reject - Reject student ID card with reason
router.post('/registrations/:registrationId/reject', adminController.rejectMember);

// GET /api/v1/admin/registrations/:registrationId/id-card - Get short-lived signed URL for assigned ID card
router.get('/registrations/:registrationId/id-card', adminController.getMemberIdCard);

// POST /api/v1/admin/teams/:teamId/reject - Reject entire team with reason
router.post('/teams/:teamId/reject', adminController.rejectTeam);

// POST /api/v1/admin/teams/:teamId/select - Toggle or set admin team selection (shortlisting)
router.post('/teams/:teamId/select', adminController.toggleTeamSelection);

// POST /api/v1/admin/teams/move-member - Forcibly move a team member to a target team
router.post('/teams/move-member', adminController.moveMember);

// POST /api/v1/admin/teams/remove-member - Remove a member from a team (unassigning them)
router.post('/teams/remove-member', adminController.removeMember);

// POST /api/v1/admin/teams/:teamId/reassign-leader - Reassign team leadership
router.post('/teams/:teamId/reassign-leader', adminController.reassignTeamLeader);

module.exports = router;
