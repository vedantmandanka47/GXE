const { randomUUID } = require('node:crypto');
const { z } = require('zod');
const { prisma } = require('../../config/db');
const { env } = require('../../config/env');
const { supabaseAdmin } = require('../../config/supabase');
const { registrationFields } = require('../registration/registration.schema');
const { normalizePhone } = require('../registration/phone');

const registration = {
  mobileNumber: true, enrollmentNumber: true, college: true, university: true,
  branch: true, city: true, state: true
};
const fields = registrationFields.pick({ name: true, ...registration }).partial().strict();
const edits = {
  details: fields,
  email: registrationFields.pick({ email: true }).strict(),
  password: z.object({
    password: z.string().min(8).regex(/[A-Z]/).regex(/[0-9]/),
    confirmation: z.string()
  }).strict()
};

class AccountError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function fail(status, message) { throw new AccountError(status, message); }
const reserved = email => env.SUPER_ADMIN_EMAILS.includes(email.toLowerCase());
function authorize(actor, target) {
  if (actor?.role !== 'SUPER_ADMIN') fail(403, 'Super admin access required.');
  if (!target) fail(404, 'Account not found.');
  if (actor.id === target.id || target.role === 'SUPER_ADMIN' || reserved(target.email)) {
    fail(403, 'Super admin accounts cannot be edited here.');
  }
  if (target.pendingEditId) fail(409, 'An update is pending for this account. Contact the website head if it stays pending.');
}

async function listAccounts(query) {
  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 255) : '';
  const page = Number(query.page || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) fail(400, 'Invalid page.');
  const rows = await prisma.$queryRaw`
    SELECT u.id, u.email, u.role, u.status, COALESCE(r.name, u.name) AS name,
      (u."pendingEditId" IS NOT NULL) AS pending
    FROM app_users u LEFT JOIN registrations r ON r."supabaseUserId" = u."supabaseUserId"
    WHERE u.role <> 'SUPER_ADMIN' AND (
      strpos(lower(u.email), lower(${search})) > 0 OR
      strpos(lower(COALESCE(r.name, u.name, '')), lower(${search})) > 0)
    ORDER BY lower(u.email), u.id LIMIT 11 OFFSET ${(page - 1) * 10}`;
  return { items: rows.slice(0, 10).map(row => ({ ...row, protected: reserved(row.email) })), page, more: rows.length > 10 };
}

async function authUser(uid) {
  const result = await supabaseAdmin.auth.admin.getUserById(uid);
  if (result.error || result.data?.user?.id !== uid) fail(502, 'Could not verify the sign-in account. No changes were made.');
  return result.data.user;
}

async function load(actor, id) {
  const target = await prisma.appUser.findUnique({ where: { id } });
  authorize(actor, target);
  const [record, auth] = await Promise.all([
    prisma.registration.findUnique({ where: { supabaseUserId: target.supabaseUserId }, select: { name: true, email: true, ...registration } }),
    authUser(target.supabaseUserId)
  ]);
  if (auth.email?.toLowerCase() !== target.email.toLowerCase() || (record && record.email.toLowerCase() !== target.email.toLowerCase())) {
    fail(409, 'The sign-in and registration addresses do not match. Ask the website head to reconcile this account.');
  }
  return { target, record, auth };
}

async function getAccount(actor, id) {
  const { target, record, auth } = await load(actor, id);
  const metadata = auth.user_metadata || {};
  const name = record?.name || target.name || [metadata.full_name, metadata.name].find(v => typeof v === 'string' && v.trim()) || '';
  return {
    id, version: target.editVersion, role: target.role, email: target.email, name,
    registration: record && Object.fromEntries(Object.keys(registration).map(key => [key, record[key]]))
  };
}

async function validateEmail(email, target) {
  if (reserved(email)) fail(403, 'This address is reserved for a super admin.');
  if (env.ALLOWED_EMAIL_DOMAINS.length && !env.ALLOWED_EMAIL_DOMAINS.includes(email.split('@')[1])) {
    fail(400, 'This email domain is not allowed for registration.');
  }
  const where = { email: { equals: email, mode: 'insensitive' }, supabaseUserId: { not: target.supabaseUserId } };
  if (await prisma.appUser.findFirst({ where }) || await prisma.registration.findFirst({ where }) ||
      await prisma.deletedAccount.findUnique({ where: { normalizedEmail: email } })) {
    fail(409, 'This email address is already in use or unavailable.');
  }
}

async function prepare(kind, input, target, record, auth) {
  if (!Object.hasOwn(edits, kind)) fail(400, 'Invalid account change.');
  const parsed = edits[kind].safeParse(input);
  if (!parsed.success) {
    if (kind === 'password') fail(400, 'Use at least 8 characters, an uppercase letter and a number.');
    const issue = parsed.error.issues[0];
    fail(400, issue.code === 'unrecognized_keys' ? 'Only personal and registration details can be edited.' : issue.message);
  }
  const changes = parsed.data;
  if (kind === 'password') {
    if (changes.password !== changes.confirmation) fail(400, 'Passwords do not match.');
    return { patch: { password: changes.password }, keys: ['password'], personal: {} };
  }
  if (kind === 'email') {
    const email = changes.email.toLowerCase();
    if (email === target.email.toLowerCase()) fail(400, 'Enter a different email address.');
    await validateEmail(email, target);
    return { personal: { email }, keys: ['email'], patch: { email, email_confirm: true } };
  }
  if (!record && Object.keys(changes).some(key => key !== 'name')) fail(400, 'This account has no registration.');
  if (changes.mobileNumber) {
    const number = changes.mobileNumber.replace(/^\+91/, '');
    if (!/^[6-9]\d{9}$/.test(number)) fail(400, 'Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.');
    changes.mobileNumber = normalizePhone(number);
    if (auth.phone && normalizePhone(auth.phone) !== changes.mobileNumber) fail(400, 'The number must match the sign-in phone.');
  }
  const keys = Object.keys(changes).filter(key => changes[key] !== (record || target)[key]);
  if (!keys.length) fail(400, 'Change at least one field.');
  const personal = Object.fromEntries(keys.map(key => [key, changes[key]]));
  const patch = personal.name ? { user_metadata: { name: personal.name, full_name: personal.name } } : null;
  return { personal, patch, keys };
}

const needsReview = 'Could not confirm account recovery. Account access is paused. Ask the website head to check Auth and the database before retrying.';

async function recoverAuth(uid, auth, patch) {
  const current = await authUser(uid);
  let restore;
  if (patch.email) {
    if (current.email === auth.email) return;
    if (current.email !== patch.email) throw new Error();
    restore = { email: auth.email, email_confirm: Boolean(auth.email_confirmed_at) };
  } else {
    const prior = auth.user_metadata || {};
    const now = current.user_metadata || {};
    if (now.name === prior.name && now.full_name === prior.full_name) return;
    if (now.name !== patch.user_metadata.name) throw new Error();
    restore = { user_metadata: { name: prior.name ?? null, full_name: prior.full_name ?? null } };
  }
  const result = await supabaseAdmin.auth.admin.updateUserById(uid, restore);
  if (result.error) throw new Error();
  const restored = await authUser(uid);
  if (restored.email !== auth.email || Boolean(restored.email_confirmed_at) !== Boolean(auth.email_confirmed_at)) throw new Error();
  if (restore.user_metadata && ['name', 'full_name'].some(key =>
    (restored.user_metadata?.[key] ?? null) !== restore.user_metadata[key])) throw new Error();
}

async function editAccount(actor, id, body) {
  const { target, record, auth } = await load(actor, id);
  const { version, kind, values } = body || {};
  if (Object.keys(body || {}).some(key => !['version', 'kind', 'values'].includes(key))) fail(400, 'Unexpected account field.');
  if (version !== target.editVersion) fail(409, 'This account changed. Reload it before editing.');
  const { personal, keys, patch } = await prepare(kind, values, target, record, auth);
  const uid = target.supabaseUserId;
  const operation = randomUUID();
  const where = { id, pendingEditId: operation, role: target.role, supabaseUserId: uid };
  // Commit a reservation before crossing the Auth boundary. A crash leaves a visible
  // pending operation instead of letting a second edit or a mismatched identity through.
  await prisma.$transaction(async tx => {
    const claim = await tx.appUser.updateMany({
      where: { ...where, pendingEditId: null, editVersion: version, email: target.email },
      data: { pendingEditId: operation }
    });
    if (!claim.count) fail(409, 'This account changed or is being updated. Reload before editing.');
    await tx.systemAuditLog.create({ data: {
      id: operation, actorId: actor.id, actorRole: actor.role, targetId: id, targetType: 'APP_USER',
      action: 'ACCOUNT_EDIT_PENDING', metadata: JSON.stringify({ fields: keys })
    } });
  });

  let attempted = false;
  let accepted = false;
  try {
    await prisma.$transaction(async tx => {
      const updated = await tx.appUser.updateMany({ where, data: {
        name: personal.name, email: personal.email, emailVerifiedAt: personal.email ? new Date() : undefined,
        editVersion: { increment: 1 }, pendingEditId: null
      } });
      if (!updated.count) fail(409, 'This account changed. Reload before editing.');
      if (record && kind !== 'password') {
        await tx.registration.update({ where: { supabaseUserId: uid }, data: personal });
      }
      if (kind !== 'password') await tx.registrationDraft.updateMany({ where: { supabaseUserId: uid }, data: personal });
      await tx.systemAuditLog.update({ where: { id: operation }, data: { action: 'UPDATE_ACCOUNT' } });
      if (!patch) return;
      attempted = true;
      const result = await supabaseAdmin.auth.admin.updateUserById(uid, patch);
      if (result.error) {
        const { status, code } = result.error;
        if (status >= 400 && status < 500) attempted = false;
        if (['email_exists', 'user_already_exists'].includes(code) || status === 409) fail(409, 'This email address is already in use.');
        fail(502, 'The sign-in provider rejected the change.');
      }
      accepted = true;
      const user = result.data?.user;
      if (user?.id !== uid || (personal.name && user.user_metadata?.name !== personal.name) ||
          (personal.email && (user.email?.toLowerCase() !== personal.email || !user.email_confirmed_at))) {
        fail(502, 'Could not confirm the sign-in update.');
      }
    }, { timeout: 15000 });
  } catch (err) {
    let outcome = 'ACCOUNT_EDIT_FAILED';
    try {
      // A lost database acknowledgement is not proof that COMMIT failed.
      const log = await prisma.systemAuditLog.findUniqueOrThrow({ where: { id: operation } });
      if (log.action === 'UPDATE_ACCOUNT') return { saved: true };
      if (attempted && kind === 'password') outcome = accepted ? 'UPDATE_ACCOUNT' : 'PASSWORD_UPDATE_UNCONFIRMED';
      else if (attempted) await recoverAuth(uid, auth, patch);
      await prisma.$transaction(async tx => {
        await tx.systemAuditLog.update({ where: { id: operation }, data: { action: outcome } });
        await tx.appUser.update({ where: { id, pendingEditId: operation }, data: {
          pendingEditId: null, editVersion: attempted && kind === 'password' ? { increment: 1 } : undefined
        } });
      });
    } catch {
      fail(503, needsReview);
    }
    if (outcome === 'UPDATE_ACCOUNT') return { saved: true };
    if (outcome === 'PASSWORD_UPDATE_UNCONFIRMED') fail(502, 'The password change could not be confirmed. Reload the account before setting a new password.');
    if (err.code === 'P2002') fail(409, 'The email, enrollment number or mobile number is already in use.');
    if (err instanceof AccountError && err.status < 500) throw err;
    fail(502, 'Update failed. The original account details were retained. Please try again.');
  }
  return { saved: true };
}

module.exports = { AccountError, listAccounts, getAccount, editAccount };
