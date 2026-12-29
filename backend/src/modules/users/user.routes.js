const { Router } = require('express');
const { authenticate } = require('../../middlewares/auth.middleware');
const userController = require('./user.controller');

const router = Router();

// GET /api/v1/me - Get current authenticated user profile and authoritative role
router.get('/me', authenticate, userController.getMe);

module.exports = router;
