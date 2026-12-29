const { prisma } = require('../../config/db');

/**
 * Draft persistence for the registration wizard.
 *
 * The wizard spans five steps and the candidate may leave and return at any
 * point. The ID card binary is stored in Supabase Storage; this table records
 * only the object path so the wizard can be rehydrated without re-uploading.
 *
 * Every function is scoped by the authenticated Supabase user id, which is
 * always derived from the verified JWT - never from the request body.
 */

const DRAFT_FIELDS = [
  'name',
  'email',
  'mobileNumber',
  'college',
  'branch',
  'university',
  'state',
  'city',
  'enrollmentNumber',
  'teamRole',
  'teamName',
  'teamCode'
];

/**
 * Remove undefined entries so a partial PATCH-style save does not null out
 * fields the client simply did not send.
 */
function pickDefinedFields(data) {
  const payload = {};
  for (const field of DRAFT_FIELDS) {
    if (data[field] !== undefined) {
      payload[field] = data[field];
    }
  }
  return payload;
}

/**
 * Fetch the caller's draft, or null when none exists.
 */
async function getDraft(supabaseUserId) {
  return prisma.registrationDraft.findUnique({
    where: { supabaseUserId }
  });
}

/**
 * Create or update the caller's draft.
 */
async function upsertDraft(supabaseUserId, data) {
  const payload = pickDefinedFields(data);
  return prisma.registrationDraft.upsert({
    where: { supabaseUserId },
    create: { supabaseUserId, ...payload },
    update: payload
  });
}

/**
 * Record the Supabase Storage object path of an already-uploaded ID card.
 */
async function setDraftIdCardPath(supabaseUserId, idCardPath) {
  return prisma.registrationDraft.upsert({
    where: { supabaseUserId },
    create: { supabaseUserId, idCardPath },
    update: { idCardPath }
  });
}

/**
 * Permanently remove the caller's draft row.
 */
async function deleteDraft(supabaseUserId) {
  if (!prisma.registrationDraft) return { count: 0 };
  return prisma.registrationDraft.deleteMany({
    where: { supabaseUserId }
  });
}

module.exports = {
  DRAFT_FIELDS,
  getDraft,
  upsertDraft,
  setDraftIdCardPath,
  deleteDraft
};
