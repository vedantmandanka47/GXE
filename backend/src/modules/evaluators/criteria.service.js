const { randomUUID } = require('node:crypto');
const { prisma } = require('../../config/db');

function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}

function validateRound(round) {
  if (!['ROUND_1', 'ROUND_2'].includes(round)) fail(400, 'Choose a valid round.');
}

function validateItems(items, previous) {
  if (!Array.isArray(items) || !items.length || items.length > 100) {
    fail(400, 'Use 1 to 100 criteria worth 100 marks in total.');
  }
  const names = new Set();
  const keys = new Set(previous.map(item => item.key));
  let total = 0;
  const result = items.map(item => {
    const label = typeof item?.label === 'string' && item.label.trim();
    const description = typeof item?.description === 'string' && item.description.trim();
    if (!label || !description) fail(400, 'Enter a name and description for each criterion.');
    const name = label.normalize('NFKC').replace(/\s+/g, ' ').toLowerCase();
    if (names.has(name)) fail(400, 'Each criterion needs a unique name.');
    names.add(name);
    if (!Number.isInteger(item.maxScore) || item.maxScore < 1 || item.maxScore > 100) {
      fail(400, 'Maximum marks must be a positive whole number up to 100.');
    }
    total += item.maxScore;
    if (item.key !== undefined && !keys.delete(item.key)) fail(400, 'Invalid or repeated criterion ID.');
    return { key: item.key ?? randomUUID(), label, description, maxScore: item.maxScore };
  });
  if (total !== 100) fail(400, 'Maximum marks must add up to exactly 100.');
  return result;
}

async function getCriteria(round, db = prisma) {
  validateRound(round);
  const [row] = await db.$queryRaw`
    SELECT c.round, c.items, c.revision, p."startsAt",
      (c.locked OR COALESCE(p."startsAt" <= clock_timestamp(), false)) AS locked
    FROM evaluation_criteria c LEFT JOIN evaluation_periods p ON p.round = c.round
    WHERE c.round = ${round}::"EvaluationRound"`;
  if (!row) fail(503, 'Criteria are unavailable for this round.');
  return row;
}

async function saveCriteria(actor, round, body) {
  if (actor.role !== 'SUPER_ADMIN') fail(403, 'Super admin access required.');
  validateRound(round);
  return prisma.$transaction(async tx => {
    // Use the period editor's round lock so a schedule change cannot race a criteria save.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(8422, ${round === 'ROUND_1' ? 1 : 2}::int)`;
    const current = await getCriteria(round, tx);
    const locked = () => fail(423, 'Evaluation has started or a score has been saved. These criteria are permanently locked.');
    if (current.locked) locked();
    if (body?.revision !== current.revision) fail(409, 'The criteria changed in another session. Refresh before editing again.');
    const items = validateItems(body.items, current.items);
    const updated = await tx.evaluationCriteria.updateMany({
      where: { round, locked: false, revision: current.revision },
      data: { items, revision: { increment: 1 } }
    });
    if (!updated.count) locked();
    await tx.systemAuditLog.create({ data: {
      actorId: actor.id, actorRole: actor.role, actorEmail: actor.email,
      targetType: 'EVALUATION_CRITERIA', targetId: round,
      targetName: round === 'ROUND_1' ? 'Virtual round' : 'Final round',
      action: 'UPDATE_EVALUATION_CRITERIA',
      metadata: JSON.stringify({ revision: current.revision + 1, before: current.items, after: items })
    } });
    const result = await getCriteria(round, tx);
    if (result.locked) locked();
    return result;
  });
}

module.exports = { getCriteria, saveCriteria };
