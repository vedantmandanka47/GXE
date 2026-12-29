const crypto = require('crypto');
const path = require('path');
const { prisma } = require('../../config/db');
const { supabaseAdmin } = require('../../config/supabase');
const registrationService = require('./registration.service');
const draftService = require('./registration.draft.service');
const { STORAGE_BUCKET, UNASSIGNED_FOLDER, extractObjectKey } = require('../../services/storage.service');

/**
 * Draft ID cards are stored under the existing neutral prefix:
 *   student-id-cards/unassigned/{supabaseUserId}/{uuid}.{ext}
 *
 * This is the same bucket and folder convention already used for candidates who
 * are not yet attached to a team, so no second storage mechanism is introduced.
 * The path shape (3 segments, userId at index 1) also satisfies the ownership
 * check performed in registration.controller.js when the draft is submitted.
 */

function requireAuth(req, res) {
  const supabaseUserId = req.user?.id;
  if (!supabaseUserId) {
    res.status(401).json({
      success: false,
      message: 'Authentication required'
    });
    return null;
  }
  return supabaseUserId;
}

/**
 * GET /api/v1/registration/draft
 * Returns the caller's in-progress wizard state, including whether an ID card
 * has already been uploaded.
 */
async function handleGetDraft(req, res, next) {
  try {
    const supabaseUserId = requireAuth(req, res);
    if (!supabaseUserId) return;

    const draft = await draftService.getDraft(supabaseUserId);

    if (!draft) {
      return res.status(200).json({
        success: true,
        data: null,
        message: 'No registration draft found for this account'
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        name: draft.name,
        email: draft.email,
        mobileNumber: draft.mobileNumber,
        college: draft.college,
        branch: draft.branch,
        university: draft.university,
        state: draft.state,
        city: draft.city,
        enrollmentNumber: draft.enrollmentNumber,
        hasIdCard: Boolean(draft.idCardPath),
        // Returned so the client can submit by reference instead of re-uploading
        // the bytes. This is not an authorization decision: the path is owned by
        // the caller's own draft, and handleRegister re-verifies path ownership
        // server-side before persisting it.
        idCardPath: draft.idCardPath || null,
        teamRole: draft.teamRole,
        teamName: draft.teamName,
        teamCode: draft.teamCode,
        updatedAt: draft.updatedAt
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/v1/registration/draft
 * Persists wizard text fields. Validation is intentionally lenient - the draft
 * is partial state, and full rules run again at final submission.
 */
async function handleUpsertDraft(req, res, next) {
  try {
    const supabaseUserId = requireAuth(req, res);
    if (!supabaseUserId) return;

    // Never accept a client-supplied user id or storage path on this endpoint.
    delete req.body.supabaseUserId;
    delete req.body.idCardPath;

    const draft = await draftService.upsertDraft(supabaseUserId, req.body);

    return res.status(200).json({
      success: true,
      message: 'Registration draft saved',
      data: { updatedAt: draft.updatedAt }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/registration/draft/id-card
 * Uploads the ID card to Supabase Storage immediately and records the object
 * path on the draft, so the candidate never has to re-select the file after
 * navigating away from the wizard.
 */
async function handleUploadDraftIdCard(req, res, next) {
  let uploadedKey = null;
  try {
    const supabaseUserId = requireAuth(req, res);
    if (!supabaseUserId) return;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded. Please attach your institute ID card.'
      });
    }

    // A completed registration supersedes any draft; do not accept more uploads.
    const existingRegistration = await registrationService.getRegistrationByUserId(supabaseUserId);
    if (existingRegistration) {
      return res.status(409).json({
        success: false,
        message: 'A registration already exists for this account.'
      });
    }

    const existingDraft = await draftService.getDraft(supabaseUserId);

    const ext = path.extname(req.file.originalname).toLowerCase() || '.jpg';
    const objectKey = `${UNASSIGNED_FOLDER}/${supabaseUserId}/${crypto.randomUUID()}${ext}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .upload(objectKey, req.file.buffer, {
        contentType: req.file.mimetype,
        upsert: false
      });

    if (uploadError) {
      return res.status(500).json({
        success: false,
        message: `Storage upload failed: ${uploadError.message}`
      });
    }

    // Read the superseded path BEFORE overwriting it, so cleanup targets the
    // previous object rather than the one just written.
    const previousKey = existingDraft?.idCardPath
      ? extractObjectKey(existingDraft.idCardPath)
      : null;

    uploadedKey = objectKey;
    const storagePath = `${STORAGE_BUCKET}/${objectKey}`;
    await draftService.setDraftIdCardPath(supabaseUserId, storagePath);

    // Compensation: remove the superseded draft object only after the new path
    // is durably recorded, so a failure here can never orphan the live object.
    if (previousKey && previousKey !== objectKey) {
      supabaseAdmin.storage
        .from(STORAGE_BUCKET)
        .remove([previousKey])
        .catch((cleanupErr) => {
          console.error('Non-critical: failed to remove superseded draft ID card:', cleanupErr);
        });
    }

    return res.status(201).json({
      success: true,
      message: 'ID card uploaded and saved to your draft.',
      data: {
        hasIdCard: true,
        fileName: req.file.originalname
      }
    });
  } catch (error) {
    if (uploadedKey) {
      supabaseAdmin.storage
        .from(STORAGE_BUCKET)
        .remove([uploadedKey])
        .catch((rollbackErr) => {
          console.error('Failed to rollback draft ID card upload:', rollbackErr);
        });
    }
    next(error);
  }
}

/**
 * DELETE /api/v1/registration/draft/id-card
 * Detaches the stored ID card from the draft and removes its storage object,
 * without discarding the rest of the wizard state.
 */
async function handleDeleteDraftIdCard(req, res, next) {
  try {
    const supabaseUserId = requireAuth(req, res);
    if (!supabaseUserId) return;

    const draft = await draftService.getDraft(supabaseUserId);
    if (draft?.idCardPath) {
      await draftService.setDraftIdCardPath(supabaseUserId, null);

      const objectKey = extractObjectKey(draft.idCardPath);
      if (objectKey) {
        supabaseAdmin.storage
          .from(STORAGE_BUCKET)
          .remove([objectKey])
          .catch((cleanupErr) => {
            console.error('Non-critical: failed to remove draft ID card object:', cleanupErr);
          });
      }
    }

    return res.status(200).json({
      success: true,
      message: 'ID card removed from draft'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/v1/registration/draft
 * Clears wizard state and removes the draft's storage object. Called after a
 * successful registration, or when the candidate explicitly starts over.
 */
async function handleDeleteDraft(req, res, next) {
  try {
    const supabaseUserId = requireAuth(req, res);
    if (!supabaseUserId) return;

    const draft = await draftService.getDraft(supabaseUserId);
    await draftService.deleteDraft(supabaseUserId);

    const objectKey = draft?.idCardPath ? extractObjectKey(draft.idCardPath) : null;
    if (objectKey) {
      supabaseAdmin.storage
        .from(STORAGE_BUCKET)
        .remove([objectKey])
        .catch((cleanupErr) => {
          console.error('Non-critical: failed to remove draft ID card object:', cleanupErr);
        });
    }

    return res.status(200).json({
      success: true,
      message: 'Registration draft cleared'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Moves a draft ID card into the team folder after a successful registration so
 * the stored path matches the {teamId}/{userId}/{file} convention.
 *
 * Runs after the registration transaction has committed. If the move fails the
 * object is left in place under the draft prefix; it is still owned by the same
 * user and still resolvable, so this is safe to run best-effort.
 */
async function promoteDraftIdCard({ registration, supabaseUserId, teamId }) {
  if (!registration?.instituteIdCardPath || !teamId) return;

  const currentKey = extractObjectKey(registration.instituteIdCardPath);
  const prefix = `${UNASSIGNED_FOLDER}/${supabaseUserId}/`;
  if (!currentKey.startsWith(prefix)) return;

  const filename = path.basename(currentKey);
  const targetKey = `${teamId}/${supabaseUserId}/${filename}`;
  if (targetKey === currentKey) return;

  const { error: moveError } = await supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .move(currentKey, targetKey);

  if (moveError) {
    console.error('Non-critical: failed to promote draft ID card into team folder:', moveError);
    return;
  }

  await prisma.registration
    .update({
      where: { id: registration.id },
      data: { instituteIdCardPath: `${STORAGE_BUCKET}/${targetKey}` }
    })
    .catch((dbErr) => {
      console.error('Non-critical: failed to update promoted ID card path:', dbErr);
    });
}

module.exports = {
  handleGetDraft,
  handleUpsertDraft,
  handleUploadDraftIdCard,
  handleDeleteDraftIdCard,
  handleDeleteDraft,
  promoteDraftIdCard
};
