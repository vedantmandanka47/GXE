const crypto = require('crypto');
const path = require('path');
const { env } = require('../../config/env');
const { sendRegistrationConfirmationEmail } = require('../../services/email.service');
const registrationService = require('./registration.service');
const draftService = require('./registration.draft.service');
const draftController = require('./registration.draft.controller');
const { supabaseAdmin } = require('../../config/supabase');

const STORAGE_BUCKET = 'student-id-cards';

const { normalizePhone } = require('./phone');

/**
 * HTTP controller to handle student registration
 */
async function handleRegister(req, res, next) {
  let uploadedObjectKey = null;
  try {
    const supabaseUserId = req.user?.id;
    if (!supabaseUserId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    // Email OTP Requirement: authenticated email must be present in token
    if (!req.user?.email) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Authenticated email address missing from token.'
      });
    }

    // Cryptographic binding: registration email must strictly match verified email from token
    const normalizedTokenEmail = String(req.user.email).trim().toLowerCase();
    const normalizedBodyEmail = String(req.body.email || '').trim().toLowerCase();
    if (normalizedTokenEmail !== normalizedBodyEmail) {
      return res.status(400).json({
        success: false,
        message: 'Registration email does not match authenticated email address.'
      });
    }

    // Check if email is permanently blocked (tombstone)
    if (await registrationService.isEmailBlocked(normalizedBodyEmail)) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(supabaseUserId);
      } catch (authErr) {
        console.error('[Registration] Failed to cleanup orphaned auth user for blocked email:', authErr);
      }
      return res.status(403).json({
        success: false,
        message: 'Registration with this email address is not permitted.'
      });
    }

    // Optional email domain restriction
    if (env.ALLOWED_EMAIL_DOMAINS && env.ALLOWED_EMAIL_DOMAINS.length > 0) {
      const emailDomain = normalizedBodyEmail.split('@')[1];
      if (!env.ALLOWED_EMAIL_DOMAINS.includes(emailDomain)) {
        return res.status(400).json({
          success: false,
          message: `Email domain '@${emailDomain}' is not allowed. Permitted domains: ${env.ALLOWED_EMAIL_DOMAINS.join(', ')}`
        });
      }
    }

    // Security check & path derivation for ID card storage
    if (req.file) {
      // Multipart registration: ID card file attached directly
      let teamId = null;

      if (req.body.teamRole === 'LEADER') {
        if (!req.body.teamName || req.body.teamName.trim().length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Team name is required when registering as a team leader'
          });
        }
        // Generate authoritative teamId UUID server-side
        teamId = crypto.randomUUID();
        req.body.teamId = teamId;
      } else if (req.body.teamRole === 'MEMBER') {
        if (!req.body.teamCode || req.body.teamCode.trim().length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Team code is required when registering as a team member'
          });
        }
        // Authoritative database check for team before uploading
        const targetTeam = await registrationService.getTeamByCode(req.body.teamCode);
        if (!targetTeam) {
          return res.status(404).json({
            success: false,
            message: 'Team not found with the provided code'
          });
        }
        if (targetTeam.members && targetTeam.members.length >= 6) {
          return res.status(409).json({
            success: false,
            message: 'Team has reached maximum capacity of 6 members'
          });
        }
        teamId = targetTeam.id;
      } else {
        return res.status(400).json({
          success: false,
          message: 'Team selection (LEADER or MEMBER) is required to register with an ID card.'
        });
      }

      const ext = path.extname(req.file.originalname).toLowerCase() || '.jpg';
      const randomName = crypto.randomUUID();
      const objectKey = `${teamId}/${supabaseUserId}/${randomName}${ext}`;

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

      uploadedObjectKey = objectKey;
      req.body.instituteIdCardPath = `${STORAGE_BUCKET}/${objectKey}`;
    } else {
      // JSON registration payload: ID card path provided or optional
      let cardPath = (req.body.instituteIdCardPath || req.body.instituteIdCard || '').trim();
      if (!cardPath || cardPath === 'pending-upload') {
        const existingDraft = await draftService.getDraft(supabaseUserId).catch(() => null);
        if (existingDraft?.idCardPath) {
          cardPath = existingDraft.idCardPath;
        }
      }

      if (cardPath && cardPath !== 'pending-upload') {
        let relPath = cardPath;
        if (relPath.startsWith(`${STORAGE_BUCKET}/`)) {
          relPath = relPath.slice(`${STORAGE_BUCKET}/`.length);
        }
        const segs = relPath.split('/');
        let isOwner = false;
        if (segs.length === 3 && segs[1] === supabaseUserId) {
          isOwner = true; // Team-aware: {teamId}/{userId}/{filename}
        } else if (segs.length === 2 && segs[0] === supabaseUserId) {
          isOwner = true; // Legacy: {userId}/{filename}
        }

        if (!isOwner) {
          return res.status(403).json({
            success: false,
            message: 'Unauthorized access to storage object. ID card path does not belong to authenticated user.'
          });
        }
        req.body.instituteIdCardPath = cardPath;
      } else {
        req.body.instituteIdCardPath = 'pending-upload';
      }
    }

    const normalizedCardPath = req.body.instituteIdCardPath
      ? (req.body.instituteIdCardPath.startsWith(`${STORAGE_BUCKET}/`) || req.body.instituteIdCardPath === 'pending-upload'
          ? req.body.instituteIdCardPath
          : `${STORAGE_BUCKET}/${req.body.instituteIdCardPath}`)
      : 'pending-upload';

    // Authoritative E.164 phone normalization
    const normalizedMobile = normalizePhone(req.body.mobileNumber);

    // Verify phone match if user phone is present in token (backward compatibility)
    if (req.user?.phone) {
      const normalizedUserPhone = normalizePhone(req.user.phone);
      if (normalizedUserPhone && normalizedUserPhone !== normalizedMobile) {
        return res.status(400).json({
          success: false,
          message: 'Mobile number in registration does not match authenticated phone number'
        });
      }
    }

    // Never trust supabaseUserId from request body; always derived from req.user.id
    const payload = {
      ...req.body,
      mobileNumber: normalizedMobile,
      email: normalizedBodyEmail,
      instituteIdCardPath: normalizedCardPath
    };
    delete payload.supabaseUserId;

    const registration = await registrationService.createRegistration(payload, supabaseUserId);

    // Await the confirmation email so the request cannot finish (or the serverless
    // function be frozen/terminated) before the Resend call completes.
    // The dispatch stays wrapped in .catch() so an email problem can never fail an
    // otherwise successful registration, but failures are now logged rather than
    // being silently discarded.
    await sendRegistrationConfirmationEmail({
      email: registration.email,
      name: registration.name,
      registrationId: registration.id
    }).catch((emailErr) => {
      console.error('[Registration] Confirmation email dispatch failed:', emailErr);
    });

    // Registration succeeded: the draft has served its purpose. Clear it and, if
    // the ID card was uploaded earlier as a draft object, relocate it into the
    // team folder so the stored path follows the standard convention.
    // Both steps are best-effort and cannot fail an already-successful registration.
    draftController
      .promoteDraftIdCard({
        registration,
        supabaseUserId,
        teamId: registration.team?.id || null
      })
      .catch((promoteErr) => {
        console.error('Non-critical: draft ID card promotion failed:', promoteErr);
      });

    // Drop only the draft row. The stored object itself is intentionally left
    // alone here: promoteDraftIdCard may still be moving it, and the registration
    // now references it as the authoritative ID card.
    draftService
      .deleteDraft(supabaseUserId)
      .catch((draftErr) => {
        console.error('Non-critical: failed to clear registration draft:', draftErr);
      });

    const responseData = {
      registrationId: registration.id
    };
    if (registration.team) {
      responseData.team = registration.team;
      // Authoritative generated team code for a LEADER. The client displays this
      // verbatim; it must never be inferred from client-supplied input. Only sent
      // when a team exists, so a team-less registration response is unchanged.
      responseData.teamCode = registration.team.code;
    }

    return res.status(201).json({
      success: true,
      message: 'Registration successful',
      data: responseData
    });
  } catch (error) {
    // If registration fails after ID card was uploaded, attempt best-effort cleanup of orphaned object
    const supabaseUserId = req.user?.id;
    let cleanupKey = uploadedObjectKey;
    if (!cleanupKey && supabaseUserId) {
      const cardPath = (req.body?.instituteIdCardPath || req.body?.instituteIdCard || '').trim();
      let objectKey = cardPath;
      if (objectKey.startsWith(`${STORAGE_BUCKET}/`)) {
        objectKey = objectKey.slice(`${STORAGE_BUCKET}/`.length);
      }
      const segs = objectKey.split('/');
      if ((segs.length === 3 && segs[1] === supabaseUserId) || (segs.length === 2 && segs[0] === supabaseUserId)) {
        cleanupKey = objectKey;
      }
    }

    if (cleanupKey) {
      supabaseAdmin.storage
        .from(STORAGE_BUCKET)
        .remove([cleanupKey])
        .catch(() => {});
    }

    // Draft text state is intentionally retained on failure so the candidate can
    // retry without re-entering the form. A new ID card, however, may have been
    // uploaded before this attempt, so re-point the draft at the live object.
    if (uploadedObjectKey) {
      draftService
        .setDraftIdCardPath(supabaseUserId, `${STORAGE_BUCKET}/${uploadedObjectKey}`)
        .catch((draftErr) => {
          console.error('Non-critical: failed to re-point draft ID card path:', draftErr);
        });
    }

    next(error);
  }
}

/**
 * HTTP controller to securely upload institute ID card to Supabase Storage
 * Target path: student-id-cards/{teamId}/{userId}/{uuid}.{extension}
 * Authoritative team is derived strictly from DB, never trusted from client
 */
async function handleUploadIdCard(req, res, next) {
  let uploadedKey = null;
  try {
    const supabaseUserId = req.user?.id;
    if (!supabaseUserId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded'
      });
    }

    // Authoritative team determination from database - NEVER trust client-provided teamId or teamCode
    const teamInfo = await registrationService.getUserTeamInfo(supabaseUserId);
    const teamId = teamInfo?.teamId;

    if (!teamInfo || !teamId || !teamInfo.registration) {
      return res.status(400).json({
        success: false,
        message: 'User is not associated with any team. An active team membership is required to upload an ID card.'
      });
    }

    const oldStoragePath = teamInfo.registration.instituteIdCardPath;
    const ext = path.extname(req.file.originalname).toLowerCase() || '.jpg';
    const randomName = crypto.randomUUID();
    const objectKey = `${teamId}/${supabaseUserId}/${randomName}${ext}`;
    uploadedKey = objectKey;

    // 1. Upload new file directly to private Supabase Storage bucket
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

    const storagePath = `${STORAGE_BUCKET}/${objectKey}`;

    // 2. Update database record: new path, reset verification status to PENDING, clear rejection reason, log system audit
    await registrationService.reuploadRegistrationIdCard(
      teamInfo.registration.id,
      storagePath,
      req.user.id,
      teamInfo.registration.name,
      teamInfo.registration.email
    );

    // 3. Compensation / cleanup: safely delete old file only after DB update succeeds
    if (oldStoragePath && oldStoragePath.startsWith(`${STORAGE_BUCKET}/`)) {
      const oldKey = oldStoragePath.slice(`${STORAGE_BUCKET}/`.length);
      if (oldKey !== objectKey) {
        supabaseAdmin.storage
          .from(STORAGE_BUCKET)
          .remove([oldKey])
          .catch((err) => {
            console.error('Non-critical: Failed to remove old ID card storage object:', err);
          });
      }
    }

    return res.status(200).json({
      success: true,
      message: 'ID card uploaded successfully and queued for verification.',
      data: {
        storagePath,
        verificationStatus: 'PENDING'
      }
    });
  } catch (error) {
    // If DB update or processing failed after new file was uploaded, rollback the newly uploaded file
    if (uploadedKey) {
      supabaseAdmin.storage
        .from(STORAGE_BUCKET)
        .remove([uploadedKey])
        .catch((rollbackErr) => {
          console.error('Failed to rollback newly uploaded ID card:', rollbackErr);
        });
    }
    next(error);
  }
}

/**
 * HTTP controller to generate short-lived signed URL for applicant's own ID card
 * Supports both team-aware paths ({teamId}/{userId}/{file}) and legacy paths ({userId}/{file})
 */
async function handleGetIdCardSignedUrl(req, res, next) {
  try {
    const supabaseUserId = req.user?.id;
    if (!supabaseUserId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    const registration = await registrationService.getRegistrationByUserId(supabaseUserId);

    if (!registration || !registration.instituteIdCardPath) {
      return res.status(404).json({
        success: false,
        message: 'No registration or ID card found for this account'
      });
    }

    // Strip bucket prefix if present to obtain object key
    let objectKey = registration.instituteIdCardPath.trim();
    if (objectKey.startsWith(`${STORAGE_BUCKET}/`)) {
      objectKey = objectKey.slice(`${STORAGE_BUCKET}/`.length);
    }

    // Strict ownership verification:
    // Team-aware path: {teamId}/{userId}/{filename} -> segments[1] must equal supabaseUserId
    // Legacy path: {userId}/{filename} -> segments[0] must equal supabaseUserId
    const segments = objectKey.split('/');
    let isAuthorized = false;

    if (segments.length === 3) {
      if (segments[1] === supabaseUserId) {
        isAuthorized = true;
      }
    } else if (segments.length === 2) {
      if (segments[0] === supabaseUserId) {
        isAuthorized = true;
      }
    }

    if (!isAuthorized) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized access to storage object'
      });
    }

    // Generate short-lived signed URL (15 minutes / 900 seconds)
    const { data, error } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(objectKey, 900);

    if (error || !data?.signedUrl) {
      return res.status(500).json({
        success: false,
        message: 'Failed to generate secure access URL'
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        signedUrl: data.signedUrl
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * HTTP controller to retrieve the authenticated caller's registration record
 */
async function handleGetMyRegistration(req, res, next) {
  try {
    const supabaseUserId = req.user?.id;
    if (!supabaseUserId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    const registration = await registrationService.getRegistrationByUserId(supabaseUserId);

    if (!registration) {
      return res.status(200).json({
        success: true,
        data: null,
        message: 'No registration record found for this account'
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        id: registration.id,
        name: registration.name,
        email: registration.email,
        mobileNumber: registration.mobileNumber,
        college: registration.college,
        branch: registration.branch,
        university: registration.university,
        state: registration.state,
        city: registration.city,
        enrollmentNumber: registration.enrollmentNumber,
        hasIdCard: Boolean(registration.instituteIdCardPath),
        verificationStatus: registration.verificationStatus,
        rejectionReason: registration.rejectionReason,
        verifiedAt: registration.verifiedAt,
        verifiedBy: registration.verifiedBy,
        createdAt: registration.createdAt,
        updatedAt: registration.updatedAt
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Public check to verify if an email address is permitted to register
 * (Blocks previously deleted accounts from proceeding with signup)
 */
async function handleCheckEmail(req, res) {
  try {
    const email = req.body?.email || req.query?.email;
    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email address is required.'
      });
    }
    const blocked = await registrationService.isEmailBlocked(email);
    if (blocked) {
      return res.status(403).json({
        success: false,
        message: 'Registration with this email address is not permitted.'
      });
    }
    return res.status(200).json({
      success: true,
      message: 'Email is eligible for registration.'
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to verify email eligibility.'
    });
  }
}

module.exports = {
  handleRegister,
  handleUploadIdCard,
  handleGetIdCardSignedUrl,
  handleGetMyRegistration,
  handleCheckEmail
};
