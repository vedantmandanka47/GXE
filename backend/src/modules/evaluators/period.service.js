const { prisma } = require('../../config/db');

const messages = {
  UNSET: 'Evaluation is closed. No evaluation period has been set for this round.',
  BEFORE: 'Evaluation has not started yet.',
  ENDED: 'The evaluation period has ended.',
  SELECTED: 'Virtual scores are permanently locked because this team was selected for the final round.'
};

function periodState(period, now, selected = false) {
  const status = selected ? 'SELECTED' : !period ? 'UNSET' :
    now < period.startsAt ? 'BEFORE' : now >= period.endsAt ? 'ENDED' : 'OPEN';
  return {
    startsAt: period?.startsAt ?? null, endsAt: period?.endsAt ?? null,
    serverTime: now, status, message: messages[status] || ''
  };
}

function assertOpen(period, now, selected) {
  const state = periodState(period, now, selected);
  if (state.status !== 'OPEN') {
    throw Object.assign(new Error(state.message), { statusCode: 423, period: state });
  }
}

async function clock(db) {
  const [row] = await db.$queryRaw`SELECT clock_timestamp() AS instant`;
  return row.instant;
}

async function readPeriod(round, selected = false) {
  const period = await prisma.evaluationPeriod.findUnique({ where: { round } });
  return periodState(period, await clock(prisma), selected);
}

function fromIST(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    const date = new Date(value + ':00+05:30');
    if (Number.isFinite(+date) && new Date(+date + 330 * 60000).toISOString().slice(0, 16) === value) return date;
  }
  throw Object.assign(new Error('Enter a valid date and time in IST.'), { statusCode: 400 });
}

async function setPeriod(actor, round, body) {
  if (actor.role !== 'SUPER_ADMIN') throw Object.assign(new Error('Super admin access required.'), { statusCode: 403 });
  const startsAt = fromIST(body?.startsAt);
  const endsAt = fromIST(body?.endsAt);
  if (endsAt <= startsAt) throw Object.assign(new Error('End time must be after start time.'), { statusCode: 400 });

  return prisma.$transaction(async tx => {
    // Serialize first-time creation as well as edits, so every audit entry has the correct previous period.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(8422, ${round === 'ROUND_1' ? 1 : 2}::int)`;
    const previous = await tx.evaluationPeriod.findUnique({ where: { round } });
    const next = await tx.evaluationPeriod.upsert({
      where: { round }, create: { round, startsAt, endsAt }, update: { startsAt, endsAt }
    });
    const now = await clock(tx);
    const action = !previous ? 'SET' : previous.endsAt <= now && endsAt > now ? 'REOPEN'
      : endsAt > previous.endsAt ? 'EXTEND' : 'UPDATE';
    await tx.systemAuditLog.create({ data: {
      actorId: actor.id, actorEmail: actor.email, actorRole: actor.role,
      action: action + '_EVALUATION_PERIOD', targetType: 'EVALUATION_PERIOD', targetId: round,
      targetName: round === 'ROUND_1' ? 'Virtual round' : 'Final round',
      metadata: JSON.stringify({ previousStart: previous?.startsAt, previousEnd: previous?.endsAt, startsAt, endsAt })
    } });
    return periodState(next, now);
  });
}

module.exports = { readPeriod, setPeriod, clock, assertOpen, periodState };
