const { Router } = require('express');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');
const evaluatorController = require('./evaluator.controller');

const router = Router();

// ============================================================================
// EVALUATOR WORKFLOW ROUTES (EVALUATOR_L1 & EVALUATOR_L2)
// ============================================================================

const evaluatorRouter = Router();
evaluatorRouter.use(authenticate, requireRole('EVALUATOR_L1', 'EVALUATOR_L2'));

// GET /api/v1/evaluator/profile
evaluatorRouter.get('/profile', evaluatorController.getProfile);

// GET /api/v1/evaluator/teams - Assigned teams only
evaluatorRouter.get('/teams', evaluatorController.getAssignedTeams);

// GET /api/v1/evaluator/teams/:teamId - Assigned team details & submission
evaluatorRouter.get('/teams/:teamId', evaluatorController.getTeamForEvaluation);

// POST /api/v1/evaluator/teams/:teamId/draft - Save evaluation draft
evaluatorRouter.post('/teams/:teamId/draft', evaluatorController.saveEvaluationDraft);

// POST /api/v1/evaluator/teams/:teamId/finalize - Authoritatively finalize evaluation
evaluatorRouter.post('/teams/:teamId/finalize', evaluatorController.finalizeEvaluation);

// ============================================================================
// ADMINISTRATIVE EVALUATOR ASSIGNMENT ROUTES (ADMIN & SUPER_ADMIN)
// ============================================================================

const adminEvaluatorRouter = Router();
adminEvaluatorRouter.use(authenticate, requireRole('ADMIN'));

// GET /api/v1/admin/evaluators - List evaluators
adminEvaluatorRouter.get('/evaluators', evaluatorController.getEvaluators);

// POST /api/v1/admin/evaluators - Provision new evaluator account
adminEvaluatorRouter.post('/evaluators', evaluatorController.createEvaluator);

// GET /api/v1/admin/evaluator-assignments - List assignments
adminEvaluatorRouter.get('/evaluator-assignments', evaluatorController.getAssignments);

// POST /api/v1/admin/evaluator-assignments - Assign teams to evaluator
adminEvaluatorRouter.post('/evaluator-assignments', evaluatorController.assignTeams);

// DELETE /api/v1/admin/evaluator-assignments/:assignmentId - Remove assignment
adminEvaluatorRouter.delete('/evaluator-assignments/:assignmentId', evaluatorController.deleteAssignment);

module.exports = {
  evaluatorRouter,
  adminEvaluatorRouter
};
