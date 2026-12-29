const writeExcel = require('write-excel-file/universal-single-thread');
const { prisma } = require('../../config/db');

const rounds = { ROUND_1: 'virtual', ROUND_2: 'final' };
const clock = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Kolkata'
});
const ist = time => time ? clock.format(time) : null;
const evaluator = { select: { name: true, email: true } };

// Never turn supplied text into formulas or external workbook relationships.
function cleanText(value) {
  return value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replace(/https?:\/\/[^\s<>"']+/gi, raw => {
      try {
        const url = new URL(raw);
        const decoded = decodeURIComponent(raw);
        if (url.username || url.password || /student-id-cards|\/id-card\b|\/storage\/v1\/object\/sign\/|\/(?:token|password|secret)\//i.test(decoded)) return '[link withheld]';
        if (url.hash || [...url.searchParams.keys()].some(key =>
          /token|password|secret|signature|credential|auth|api.?key|^sig$|^key$|^code$|^jwt$/i.test(key))) {
          return raw.split(/[?#]/)[0] + ' [private parameters removed]';
        }
        return raw;
      } catch { return '[link withheld]'; }
    })
    .replace(/\bBearer\s+\S+|\beyJ[\w-]+\.[\w-]+\.[\w-]+|\b(?:password|token|access_token|refresh_token)\s*[:=]\s*\S+/gi, '[redacted]');
}

function sheet(name, headers, rows) {
  const columns = headers.map(([, width]) => ({ width }));
  const heading = headers.map(([value]) => ({
    value: cleanText(value), type: String, fontWeight: 'bold', color: '#FFFFFF',
    backgroundColor: '#342362', wrap: true, height: 48
  }));
  const data = rows.map(row => row.map(value => {
    if (value == null) return null;
    if (typeof value === 'number') return { value, type: Number };
    const text = cleanText(value);
    return { type: String, value: text.length > 32767 ? text.slice(0, 32750) + '… [truncated]' : text, wrap: true };
  }));
  return { sheet: name, columns, data: [heading, ...data], stickyRowsCount: 1, stickyColumnsCount: 2 };
}

function workbook(teams, criteria) {
  const submissions = [], evaluations = [], results = [];
  for (const team of teams) {
    const identity = [team.code, team.name];
    const sub = team.submissions[0];
    const state = sub ? 'Submitted' : 'Missing submission';
    submissions.push([...identity, state, sub?.problemStatementId, sub?.problem?.name,
      sub?.githubUrl, sub?.driveUrl, ist(sub?.submittedAt), ist(sub?.updatedAt)]);

    // Preserve saved reviews even when the evaluator is no longer assigned.
    const reviews = new Map(team.evaluatorAssignments.map(a => [a.evaluatorId, a]));
    for (const review of team.evaluations) reviews.set(review.evaluatorId, review);
    const finalized = [];
    for (const review of reviews.size ? reviews.values() : [null]) {
      const complete = review?.status === 'SUBMITTED';
      const status = complete ? 'Finalized' : review?.status === 'DRAFT' ? 'Draft' : review ? 'Not started' : 'Unassigned';
      const person = review?.evaluator;
      if (complete) finalized.push(review.totalScore);
      evaluations.push([...identity, person?.name || person?.email, status,
        ...criteria.flatMap(c => [review?.scores?.[c.key], c.maxScore]),
        review?.totalScore, review?.feedback, ist(review?.updatedAt), ist(review?.submittedAt)]);
    }
    const progress = !reviews.size ? 'Unassigned' : finalized.length === reviews.size ? 'Complete' : 'Unfinished';
    const decision = team.finalSelected ? 'Selected' : team.superAdminRejected ? 'Rejected' : 'Pending';
    results.push([...identity, state, progress, finalized.length, reviews.size,
      finalized.length === 1 ? finalized[0] : finalized.join(', '),
      team.adminSelected ? 'Shortlisted' : 'Not shortlisted', decision]);
  }

  const base = [['Team code', 17], ['Team name', 30]];
  return writeExcel([
    sheet('Submissions', [...base, ['Submission', 23], ['Problem ID', 18], ['Problem file', 32],
      ['GitHub', 48], ['Demo video', 48], ['Submitted (IST)', 26], ['Updated (IST)', 26]], submissions),
    sheet('Evaluations', [...base, ['Evaluator', 32], ['Review status', 19],
      ...criteria.flatMap(c => [[c.label + ' — marks', 29], [c.label + ' — maximum', 29]]),
      ['Total / 100', 16], ['Feedback', 60], ['Updated (IST)', 26], ['Finalized (IST)', 26]], evaluations),
    sheet('Results', [...base, ['Submission', 23], ['Evaluation', 18], ['Finalized', 14],
      ['Reviews', 14], ['Finalized scores / 100', 28], ['Shortlist', 22], ['Final round selection', 24]], results)
  ]).toArrayBuffer();
}

async function exportResults(req, res) {
  const { round } = req.params;
  if (!Object.hasOwn(rounds, round)) return res.status(400).json({ success: false, message: 'Choose a valid round.' });
  try {
    const where = { round };
    const [criteria, teams] = await prisma.$transaction([
      prisma.evaluationCriteria.findUniqueOrThrow({ where, select: { items: true, revision: true } }),
      prisma.team.findMany({
        where: round === 'ROUND_2' ? { OR: [
          { finalSelected: true }, { submissions: { some: where } },
          { evaluatorAssignments: { some: where } }, { evaluations: { some: where } }
        ] } : {},
        orderBy: { code: 'asc' },
        select: {
          code: true, name: true, adminSelected: true, finalSelected: true, superAdminRejected: true,
          submissions: { where, select: { problemStatementId: true, problem: { select: { name: true } },
            githubUrl: true, driveUrl: true, submittedAt: true, updatedAt: true } },
          evaluatorAssignments: { where, orderBy: { evaluatorId: 'asc' }, select: { evaluatorId: true, evaluator } },
          evaluations: { where, orderBy: { evaluatorId: 'asc' }, select: { evaluatorId: true, evaluator,
            status: true, totalScore: true, scores: true, feedback: true, submittedAt: true, updatedAt: true } }
        }
      })
    ], { isolationLevel: 'RepeatableRead' });
    const bytes = Buffer.from(await workbook(teams, criteria.items));
    const actor = req.appUser;
    await prisma.systemAuditLog.create({ data: {
      action: 'EXPORT_RESULTS', actorId: actor.id, actorRole: actor.role, actorEmail: actor.email,
      targetType: 'EvaluationRound', targetId: round,
      metadata: JSON.stringify({ round, teams: teams.length, criteriaRevision: criteria.revision })
    } });
    res.set('Cache-Control', 'private, no-store').attachment('hackathon-' + rounds[round] + '.xlsx').send(bytes);
  } catch {
    res.status(503).json({ success: false, message: 'Could not create the workbook. Please try again.' });
  }
}

module.exports = { exportResults };
