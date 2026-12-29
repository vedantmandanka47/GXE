const { prisma } = require('../../config/db');
const storage = require('../../services/storage.service');

function fail(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}

function parseRound(value = 'ROUND_1') {
  if (!['ROUND_1', 'ROUND_2'].includes(value)) fail(400, 'Choose a valid round.');
  return value;
}

const configId = round => round === 'ROUND_1' ? 'global' : round;
const code = file => file.id === 'virtual-shared' ? 'Shared PDF' : (file.round === 'ROUND_1' ? 'V-0' : 'F-0') + file.slot;

// Concurrent teams share the lock. Publishing, replacing and closing need exclusive access.
async function withRound(round, actor, work) {
  const key = round === 'ROUND_1' ? 1 : 2;
  return prisma.$transaction(async tx => {
    if (actor) await tx.$executeRaw`SELECT pg_advisory_xact_lock(8421, ${key}::int)`;
    else await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(8421, ${key}::int)`;
    const id = configId(round);
    const config = await tx.systemConfig.findUnique({ where: { id } });
    return work(tx, config, id);
  });
}

async function getSubmissionConfig(value, admin = true) {
  const round = parseRound(value);
  const [config, files] = await Promise.all([
    prisma.systemConfig.findUnique({ where: { id: configId(round) } }),
    prisma.roundProblem.findMany({
      where: { round }, orderBy: { slot: 'asc' },
      ...(admin && { include: { _count: { select: { submissions: true } } } })
    })
  ]);
  const problemStatements = await Promise.all(files.map(async file => ({
    id: file.id, title: code(file), pdfName: file.name,
    pdfUrl: admin || config?.submissionOpen ? await storage.getProblemStatementPdfUrl(file.path) : null,
    ...(admin && { selected: file._count.submissions })
  })));
  return {
    round, submissionOpen: Boolean(config?.submissionOpen),
    submissionOpenedAt: config?.submissionOpenedAt || null, problemStatements
  };
}

function audit(tx, actor, round, action, details) {
  return tx.systemAuditLog.create({ data: {
    actorId: actor.id, actorRole: actor.role, actorEmail: actor.email,
    targetType: 'SYSTEM_CONFIG', targetId: configId(round), action,
    metadata: JSON.stringify({ round, ...details })
  } });
}

async function setOpen(actor, value, submissionOpen) {
  if (actor?.role !== 'SUPER_ADMIN') fail(403, 'Super admin access required.');
  const round = parseRound(value);
  await withRound(round, actor, async (tx, config, id) => {
    if (submissionOpen && !await tx.roundProblem.count({ where: { round } })) {
      fail(400, 'Upload a problem statement PDF before opening submissions.');
    }
    const update = { submissionOpen, ...(submissionOpen && {
      submissionOpenedAt: new Date(), submissionOpenedById: actor.id
    }) };
    await tx.systemConfig.upsert({ where: { id }, create: { id, ...update }, update });
    await audit(tx, actor, round, submissionOpen ? 'OPEN_SUBMISSIONS' : 'CLOSE_SUBMISSIONS', update);
  });
  return { round, submissionOpen };
}

async function changePdf(actor, value, previousId, file) {
  const round = parseRound(value);
  if (actor?.role !== 'SUPER_ADMIN') fail(403, 'Super admin access required.');
  if (!file?.buffer && !previousId) fail(400, 'Choose a PDF.');
  // Never hold a database connection or block submissions during object storage I/O.
  async function check(db, config) {
    const files = await db.roundProblem.findMany({
      where: { round }, include: { _count: { select: { submissions: true } } }
    });
    const previous = files.find(item => item.id === previousId);
    if (previousId && !previous) fail(409, 'This PDF has changed. Refresh the list.');
    if (previous?._count.submissions) fail(409, 'A team has selected this PDF. It cannot be replaced or removed.');
    if (!file && config?.submissionOpen && files.length === 1) fail(409, 'Close submissions before removing the last PDF.');
    const slot = previous?.slot || [1, 2, 3].find(n => !files.some(item => item.slot === n));
    if (!slot) fail(409, 'Each round supports up to three PDFs.');
    return slot;
  }

  let path;
  if (file) {
    await check(prisma);
    const result = await storage.uploadProblemStatementPdf({ fileBuffer: file.buffer, originalName: file.originalname });
    path = result.objectKey;
  }
  return withRound(round, actor, async (tx, config) => {
    const slot = await check(tx, config);
    if (previousId) await tx.roundProblem.delete({ where: { id: previousId } });
    const created = file && await tx.roundProblem.create({
      data: { round, slot, path, name: file.originalname, uploadedById: actor.id }
    });
    await audit(tx, actor, round, file ? 'UPLOAD_PROBLEM_STATEMENT_PDF' : 'REMOVE_PROBLEM_STATEMENT_PDF',
      { previousId, id: created?.id, slot, path });
    return { round, slot, id: created?.id };
  });
}

module.exports = {
  parseRound, code, fail, withRound, getSubmissionConfig,
  openSubmissions: (actor, value) => setOpen(actor, value, true),
  closeSubmissions: (actor, value) => setOpen(actor, value, false),
  uploadProblemStatementPdf(file, actor, body) {
    if (!file?.buffer) fail(400, 'Choose a PDF.');
    return changePdf(actor, body.round, body.replaceId, file);
  },
  removeProblemStatementPdf: (actor, round, id) => changePdf(actor, round, id, null)
};
