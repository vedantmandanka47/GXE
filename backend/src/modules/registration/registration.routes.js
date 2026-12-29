const { Router } = require('express');
const { authenticate } = require('../../middlewares/auth.middleware');
const { validate } = require('../../middlewares/validate.middleware');
const { registrationLimiter, uploadLimiter } = require('../../middlewares/rateLimit.middleware');
const { uploadIdCardMiddleware } = require('../../middlewares/upload.middleware');
const { registrationSchema } = require('./registration.schema');
const { draftSchema } = require('./registration.draft.schema');
const {
  handleGetDraft,
  handleUpsertDraft,
  handleUploadDraftIdCard,
  handleDeleteDraftIdCard,
  handleDeleteDraft
} = require('./registration.draft.controller');
const {
  handleRegister,
  handleUploadIdCard,
  handleGetIdCardSignedUrl,
  handleGetMyRegistration,
  handleCheckEmail
} = require('./registration.controller');

const router = Router();

// POST /api/v1/registration/check-email - Check if email is eligible for registration (public)
router.post('/check-email', registrationLimiter, handleCheckEmail);

// Middleware to conditionally process multipart ID card upload during registration
function optionalUploadIdCard(req, res, next) {
  const contentType = req.headers['content-type'] || '';
  if (contentType.includes('multipart/form-data')) {
    return uploadIdCardMiddleware(req, res, (err) => {
      if (err) return next(err);
      if (req.file) {
        req.body.instituteIdCardPath = 'pending-upload';
      }
      next();
    });
  }
  next();
}

// GET /api/v1/registration/me - Get current user's registration details
router.get('/me', authenticate, handleGetMyRegistration);

// GET /api/v1/registration - Get current user's registration details (root resource endpoint)
router.get('/', authenticate, handleGetMyRegistration);

// --- Registration wizard draft persistence ---------------------------------
// The wizard spans five steps; these endpoints let a candidate leave and return
// without losing an already-uploaded ID card.

// GET /api/v1/registration/draft - Load in-progress wizard state
router.get('/draft', authenticate, handleGetDraft);

// PUT /api/v1/registration/draft - Persist in-progress wizard text fields
router.put('/draft', authenticate, validate(draftSchema), handleUpsertDraft);

// POST /api/v1/registration/draft/id-card - Upload ID card and record its path
router.post(
  '/draft/id-card',
  authenticate,
  uploadLimiter,
  uploadIdCardMiddleware,
  handleUploadDraftIdCard
);

// DELETE /api/v1/registration/draft/id-card - Detach stored ID card, keep rest
router.delete('/draft/id-card', authenticate, handleDeleteDraftIdCard);

// DELETE /api/v1/registration/draft - Discard draft state and stored object
router.delete('/draft', authenticate, handleDeleteDraft);

// POST /api/v1/registration/upload - Secure ID card upload
router.post('/upload', authenticate, uploadLimiter, uploadIdCardMiddleware, handleUploadIdCard);

// GET /api/v1/registration/id-card - Short-lived signed download URL for user's own ID card
router.get('/id-card', authenticate, handleGetIdCardSignedUrl);

// POST /api/v1/registration - Create registration mapped to authenticated user
router.post('/', authenticate, registrationLimiter, optionalUploadIdCard, validate(registrationSchema), handleRegister);

module.exports = router;

