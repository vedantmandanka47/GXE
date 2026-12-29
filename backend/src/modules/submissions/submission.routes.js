const { Router } = require('express');
const { authenticate, attachAppUser } = require('../../middlewares/auth.middleware');
const submissionController = require('./submission.controller');

const router = Router();

// Candidate endpoints require authentication.
//
// attachAppUser resolves the authoritative AppUser (supabaseUserId, email,
// role) onto req.appUser. Without it req.appUser was undefined here, because it
// is otherwise only populated as a side effect of requireRole - which these
// candidate routes deliberately do not use. Attach it before the handlers.
router.use(authenticate, attachAppUser);

// GET /api/v1/teams/submission - Read submission phase state and team submission
router.get('/', submissionController.getSubmission);

// POST/PUT/PATCH /api/v1/teams/submission - Create or update the team submission
router.post('/', submissionController.createOrUpdateSubmission);
router.put('/', submissionController.createOrUpdateSubmission);
router.patch('/', submissionController.createOrUpdateSubmission);

module.exports = router;
