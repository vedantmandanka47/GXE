const { Router } = require('express');
const { authenticate, requireRole } = require('../../middlewares/auth.middleware');
const superadminController = require('./superadmin.controller');

const router = Router();

// All routes here strictly require authentication and SUPER_ADMIN application role
router.use(authenticate, requireRole('SUPER_ADMIN'));

router.post('/exports/:round', require('./export.service').exportResults);

const accounts = require('./account.service');
router.get('/accounts', accountRequest);
router.get('/accounts/:id', accountRequest);
router.patch('/accounts/:id', accountRequest);

async function accountRequest(req, res) {
  res.set('Cache-Control', 'no-store');
  try {
    const { id } = req.params;
    const data = req.method === 'PATCH'
      ? await accounts.editAccount(req.appUser, id, req.body)
      : id ? await accounts.getAccount(req.appUser, id) : await accounts.listAccounts(req.query);
    res.json({ success: true, data });
  } catch (err) {
    const known = err instanceof accounts.AccountError;
    res.status(known ? err.status : 503).json({
      success: false, message: known ? err.message : 'Account service unavailable. Reload the account to check its status.'
    });
  }
}

const criteria = require('../evaluators/criteria.service');
router.route('/evaluation-criteria/:round')
  .get(handleCriteria)
  .put(handleCriteria);

async function handleCriteria(req, res, next) {
  try {
    const data = req.method === 'PUT'
      ? await criteria.saveCriteria(req.appUser, req.params.round, req.body)
      : await criteria.getCriteria(req.params.round);
    res.json({ success: true, data });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
    next(err);
  }
}

const periods = require('../evaluators/period.service');
router.route('/evaluation-periods/:round')
  .all((req, res, next) => {
    if (!['ROUND_1', 'ROUND_2'].includes(req.params.round)) {
      return res.status(400).json({ success: false, message: 'Choose a valid round.' });
    }
    next();
  })
  .get(async (req, res, next) => {
    try {
      res.json({ success: true, data: await periods.readPeriod(req.params.round) });
    } catch (err) { next(err); }
  })
  .put(async (req, res, next) => {
    try {
      const data = await periods.setPeriod(req.appUser, req.params.round, req.body);
      res.json({ success: true, data });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  });

// GET /api/v1/superadmin/users - List staff accounts (ADMIN and SUPER_ADMIN)
router.get('/users', superadminController.getUsers);

// POST /api/v1/superadmin/admins - Create a new admin account
router.post('/admins', superadminController.createAdmin);

// PATCH /api/v1/superadmin/users/:userId/role - Promote/demote user application role
router.patch('/users/:userId/role', superadminController.updateUserRole);

// PATCH /api/v1/superadmin/users/:userId/status - Activate or deactivate user account
router.patch('/users/:userId/status', superadminController.updateUserStatus);

// DELETE /api/v1/superadmin/users/:userId - Permanently delete member account
router.delete('/users/:userId', superadminController.deleteUserAccount);

// GET /api/v1/superadmin/teams - Global team overview with selection status
router.get('/teams', superadminController.getAllTeams);

// POST /api/v1/superadmin/teams/:teamId/final-select - Final round team selection
router.post('/teams/:teamId/final-select', superadminController.toggleFinalSelection);

// POST /api/v1/superadmin/teams/:teamId/reject - Final round team rejection
router.post('/teams/:teamId/reject', superadminController.rejectTeam);

const { uploadPdfMiddleware } = require('../../middlewares/upload.middleware');

// GET /api/v1/superadmin/submission-config - Get round team submission configuration
router.get('/submission-config', superadminController.getSubmissionConfig);

// POST /api/v1/superadmin/submission-config/pdf - Upload/replace Problem Statement PDF
router.post('/submission-config/pdf', uploadPdfMiddleware, superadminController.uploadProblemStatementPdf);

router.delete('/submission-config/pdf/:id', superadminController.removeProblemStatementPdf);

// POST /api/v1/superadmin/submission-config/open - Open round submission phase
router.post('/submission-config/open', superadminController.openSubmissions);

// POST /api/v1/superadmin/submission-config/close - Close round submission phase
router.post('/submission-config/close', superadminController.closeSubmissions);

// GET /api/v1/superadmin/audit-logs - Global verification audit history
router.get('/audit-logs', superadminController.getAuditLogs);

// GET /api/v1/superadmin/system-audit-logs - Administrative action history
router.get('/system-audit-logs', superadminController.getSystemAuditLogs);

module.exports = router;
