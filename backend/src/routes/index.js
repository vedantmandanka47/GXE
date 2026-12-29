const { Router } = require('express');
const registrationRoutes = require('../modules/registration/registration.routes');
const teamRoutes = require('../modules/teams/team.routes');
const userRoutes = require('../modules/users/user.routes');
const adminRoutes = require('../modules/admin/admin.routes');
const superadminRoutes = require('../modules/superadmin/superadmin.routes');
const { evaluatorRouter, adminEvaluatorRouter } = require('../modules/evaluators/evaluator.routes');

const submissionRoutes = require('../modules/submissions/submission.routes');

const router = Router();

// GET /api/v1/health
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Backend is healthy'
  });
});

// User identity & application profile endpoints (/api/v1/me)
router.use('/', userRoutes);

// Registration module endpoints (/api/v1/registration)
router.use('/registration', registrationRoutes);

// Teams module endpoints (/api/v1/teams)
router.use('/teams', teamRoutes);

// Team submission module endpoints (Virtual Round)
//
// Canonical candidate route is /api/v1/teams/submission, matching the existing
// /api/v1/teams/* contract used by the team dashboard.
//
// NOTE: mounted as router.use('/teams/submission', ...) rather than
// router.use('/teams', ...). submissionRoutes also defines '/', and mounting it
// at '/teams' would shadow teamRoutes' POST /teams (createTeam) and
// POST /teams/join. Mounting the full sub-path keeps both modules isolated.
router.use('/teams/submission', submissionRoutes);

// Admin ID verification & team inspection (/api/v1/admin)
router.use('/admin', adminRoutes);

// Admin evaluator assignment & evaluation management (/api/v1/admin)
router.use('/admin', adminEvaluatorRouter);

// Evaluator workflow endpoints (/api/v1/evaluator)
router.use('/evaluator', evaluatorRouter);

// SuperAdmin global administration & assignments (/api/v1/superadmin)
router.use('/superadmin', superadminRoutes);

module.exports = router;

