const path = require('path');
const { supabaseAdmin } = require('../config/supabase');

const STORAGE_BUCKET = 'student-id-cards';
const UNASSIGNED_FOLDER = 'unassigned';

/**
 * Extracts relative storage object key without bucket name prefix
 * e.g., 'student-id-cards/team-1/user-1/doc.pdf' -> 'team-1/user-1/doc.pdf'
 * @param {string} storagePath 
 * @returns {string}
 */
function extractObjectKey(storagePath) {
  if (!storagePath) return '';
  const trimmed = String(storagePath).trim();
  if (trimmed.startsWith(`${STORAGE_BUCKET}/`)) {
    return trimmed.slice(`${STORAGE_BUCKET}/`.length);
  }
  return trimmed;
}

/**
 * Move student ID card in Supabase Storage between team/unassigned folders
 * @param {Object} params
 * @param {string} params.currentStoragePath - Current DB path or relative object key
 * @param {string} params.targetFolder - Destination team UUID or 'unassigned'
 * @param {string} params.supabaseUserId - Authenticated Supabase user ID (UUID)
 * @returns {Promise<{ success: boolean, moved: boolean, newStoragePath: string, currentKey: string, newKey: string, error?: any }>}
 */
async function moveIdCard({ currentStoragePath, targetFolder, supabaseUserId }) {
  if (!currentStoragePath || !targetFolder || !supabaseUserId) {
    return {
      success: false,
      moved: false,
      error: new Error('Missing required parameters for storage move')
    };
  }

  const currentKey = extractObjectKey(currentStoragePath);
  const filename = path.basename(currentKey);

  if (!filename || filename === '.' || filename === '/') {
    return {
      success: false,
      moved: false,
      error: new Error('Invalid filename in current storage path')
    };
  }

  const newKey = `${targetFolder}/${supabaseUserId}/${filename}`;
  const newStoragePath = `${STORAGE_BUCKET}/${newKey}`;

  // If already at the destination path, no-op
  if (currentKey === newKey) {
    return {
      success: true,
      moved: false,
      newStoragePath,
      currentKey,
      newKey
    };
  }

  // Attempt move operation via Supabase Service-Role Admin client
  try {
    const { data, error } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .move(currentKey, newKey);

    if (error) {
      const errorMsg = String(error.message || error.error || error.statusCode || '').toLowerCase();
      const isNotFound =
        error.statusCode === '404' ||
        error.status === 404 ||
        errorMsg.includes('not found') ||
        errorMsg.includes('object not found');

      if (isNotFound) {
        return {
          success: true,
          moved: false,
          isMissingObject: true,
          currentStoragePath,
          currentKey,
          newKey,
          warning: `Storage object "${currentKey}" was not found in bucket.`
        };
      }

      return {
        success: false,
        moved: false,
        newStoragePath,
        currentKey,
        newKey,
        error
      };
    }

    return {
      success: true,
      moved: true,
      newStoragePath,
      currentKey,
      newKey,
      data
    };
  } catch (err) {
    return {
      success: false,
      moved: false,
      newStoragePath,
      currentKey,
      newKey,
      error: err
    };
  }
}

/**
 * Compensating transaction: roll back a previous move operation
 * @param {Object} params
 * @param {string} params.currentKey - Original location before move
 * @param {string} params.newKey - Target location where file was moved to
 * @returns {Promise<boolean>} - True if rollback succeeded
 */
async function rollbackMove({ currentKey, newKey }) {
  if (!currentKey || !newKey || currentKey === newKey) {
    return true;
  }

  try {
    const { error } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .move(newKey, currentKey);

    if (error) {
      console.error(
        `[CRITICAL STORAGE ROLLBACK FAILURE] Could not move object back from "${newKey}" to "${currentKey}":`,
        error
      );
      return false;
    }
    return true;
  } catch (err) {
    console.error(
      `[CRITICAL STORAGE ROLLBACK EXCEPTION] Exception restoring object from "${newKey}" to "${currentKey}":`,
      err
    );
    return false;
  }
}

/**
 * Move ID card into team folder: student-id-cards/{teamId}/{supabaseUserId}/{filename}
 */
async function moveToTeam({ currentStoragePath, teamId, supabaseUserId }) {
  return moveIdCard({
    currentStoragePath,
    targetFolder: teamId,
    supabaseUserId
  });
}

/**
 * Move ID card into neutral unassigned folder: student-id-cards/unassigned/{supabaseUserId}/{filename}
 */
async function moveToUnassigned({ currentStoragePath, supabaseUserId }) {
  return moveIdCard({
    currentStoragePath,
    targetFolder: UNASSIGNED_FOLDER,
    supabaseUserId
  });
}

/**
 * Permanently removes all ID cards and objects associated with a Supabase user ID.
 * Safely handles missing objects without failing.
 * @param {Object} params
 * @param {string} [params.supabaseUserId]
 * @param {string} [params.currentStoragePath]
 * @param {string} [params.teamId]
 * @returns {Promise<{ success: boolean, deletedKeys: string[] }>}
 */
function isMissingStorageObject(error) {
  const message = String(error?.message || error?.error || '').toLowerCase();
  if (message.includes('bucket not found')) return false;
  const status = error?.status || error?.statusCode;
  return String(status || '') === '404' || message.includes('not found');
}

async function deleteUserStorageObjects({ supabaseUserId, currentStoragePath, teamId }) {
  const keysToDelete = new Set();

  if (currentStoragePath) {
    const k = extractObjectKey(currentStoragePath);
    if (k) keysToDelete.add(k);
  }

  if (supabaseUserId) {
    const foldersToCheck = [UNASSIGNED_FOLDER];
    if (teamId) foldersToCheck.push(teamId);

    for (const folder of foldersToCheck) {
      let result;
      try {
        result = await supabaseAdmin.storage
          .from(STORAGE_BUCKET)
          .list(`${folder}/${supabaseUserId}`);
      } catch (err) {
        if (isMissingStorageObject(err)) continue;
        throw err;
      }

      if (!result) {
        throw new Error('Failed to list ID card storage objects: storage service returned no response.');
      }

      if (result.error) {
        if (isMissingStorageObject(result.error)) continue;
        throw new Error(`Failed to list ID card storage objects: ${result.error.message || result.error}`);
      }

      if (!Array.isArray(result.data)) {
        throw new Error('Failed to list ID card storage objects: storage service returned an invalid response.');
      }

      for (const file of result.data) {
        if (file && file.name) {
          keysToDelete.add(`${folder}/${supabaseUserId}/${file.name}`);
        }
      }
    }
  }

  const keysArray = Array.from(keysToDelete);
  for (const key of keysArray) {
    let result;
    try {
      result = await supabaseAdmin.storage
        .from(STORAGE_BUCKET)
        .remove([key]);
    } catch (err) {
      if (isMissingStorageObject(err)) continue;
      throw err;
    }

    if (!result) {
      throw new Error('Failed to remove ID card storage object: storage service returned no response.');
    }

    if (result.error && !isMissingStorageObject(result.error)) {
      throw new Error(`Failed to remove ID card storage object: ${result.error.message || result.error}`);
    }
  }

  return { success: true, deletedKeys: keysArray };
}

/**
 * Upload problem statements PDF to Supabase Storage
 * @param {Object} params
 * @param {Buffer} params.fileBuffer
 * @param {string} params.originalName
 * @returns {Promise<{ storagePath: string, objectKey: string }>}
 */
async function uploadProblemStatementPdf({ fileBuffer, originalName }) {
  const sanitizeName = (originalName || 'Problem_Statements.pdf').replace(/[^a-zA-Z0-9_.-]/g, '_');
  const objectKey = `problem-statements/${require('node:crypto').randomUUID()}-${sanitizeName}`;
  const storagePath = `${STORAGE_BUCKET}/${objectKey}`;

  const { data, error } = await supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .upload(objectKey, fileBuffer, {
      contentType: 'application/pdf',
      upsert: false
    });

  if (error) {
    console.error('[STORAGE PDF UPLOAD ERROR]', error);
    throw new Error(`Failed to upload PDF to storage: ${error.message}`);
  }

  return {
    storagePath,
    objectKey
  };
}

/**
 * Gets a fresh signed URL for the problem statement PDF
 * @param {string} objectKey 
 * @returns {Promise<string|null>}
 */
async function getProblemStatementPdfUrl(objectKey) {
  if (!objectKey) return null;
  const key = extractObjectKey(objectKey);
  const { data, error } = await supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(key, 60 * 60);

  if (error || !data?.signedUrl) {
    const signingError = new Error(
      `Failed to generate signed problem statement PDF URL${error?.message ? `: ${error.message}` : '.'}`
    );
    signingError.statusCode = 500;
    throw signingError;
  }

  return data.signedUrl;
}

module.exports = {
  STORAGE_BUCKET,
  UNASSIGNED_FOLDER,
  extractObjectKey,
  moveIdCard,
  rollbackMove,
  moveToTeam,
  moveToUnassigned,
  deleteUserStorageObjects,
  uploadProblemStatementPdf,
  getProblemStatementPdfUrl
};

