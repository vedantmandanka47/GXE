const assert = require('node:assert/strict');
const { CRITERIA_BY_ROUND } = require('../src/modules/evaluators/evaluator.constants');

module.exports = async function checkPeriods({ api, prisma, originalScores, scoresBefore }) {
  const base = '/api/v1/superadmin/evaluation-periods/';
  const [{ now }] = await prisma.$queryRaw`SELECT clock_timestamp() AS now`;
  const ist = minutes => new Date(+now + (330 + minutes) * 60000).toISOString().slice(0, 16);
  const interval = (start, end) => ({ startsAt: ist(start), endsAt: ist(end) });
  await api('put', base + 'ROUND_3').send(interval(-10, 10)).expect(400);
  for (const [round, actor, team] of [['ROUND_1', 'EVALUATOR_L1', '2'], ['ROUND_2', 'EVALUATOR_L2', '1']]) {
    const evaluator = await prisma.appUser.findUnique({ where: { supabaseUserId: actor } });
    if (team === '2') await prisma.teamEvaluatorAssignment.create({
      data: { teamId: team, evaluatorId: evaluator.id, assignedById: 'admin', round }
    });
    const schedule = (start, end, id) => api('put', base + round, id).send(interval(start, end));
    const sheet = '/api/v1/evaluator/teams/' + team;
    const scores = Object.fromEntries(CRITERIA_BY_ROUND[round].map(c => [c.key, 10]));
    const save = (mode = 'draft', feedback = 'Original') => api('post', sheet + '/' + mode, actor)
      .send({ scores, feedback, serverTime: ist(-100), evaluatorId: 'judge' });
    const read = async () => (await api('get', sheet, actor).expect(200)).body.data;
    assert.equal((await read()).period.status, 'UNSET');
    await save().expect(423);
    await save('finalize').expect(423);
    for (const id of ['admin', 'user1', actor]) await schedule(-5, 5, id).expect(403);
    await schedule(10, 10).expect(400);
    await schedule(10, 5).expect(400);
    await api('put', base + round).send({ startsAt: '2027-02-30T12:30', endsAt: ist(5) }).expect(400);
    await schedule(10, 20).expect(200);
    assert.equal((await read()).period.status, 'BEFORE');
    await save().expect(423);
    await save('finalize').expect(423);
    await schedule(-10, 10).expect(200);
    const active = (await read()).period;
    assert.equal(active.status, 'OPEN');
    assert.equal(active.startsAt, new Date(ist(-10) + ':00+05:30').toISOString());
    await api('post', sheet + '/draft', 'judge').send({ scores }).expect(403);
    if (round === 'ROUND_1') {
      await api('post', '/api/v1/admin/teams/2/select', 'admin').send({ selected: true }).expect(200);
      assert.equal((await read()).period.status, 'OPEN');
    }
    await save().expect(200);
    const draft = (await read()).evaluation;
    assert.equal(draft.status, 'DRAFT');
    await schedule(-10, -1).expect(200);
    await save('draft', 'Late').expect(423);
    await save('finalize').expect(423);
    assert.deepEqual((await read()).evaluation, draft);
    await schedule(-10, 20, 'admin').expect(403);
    await schedule(-10, 20).expect(200);
    await save('finalize').expect(200);
    await schedule(-10, 30).expect(200);
    scores[Object.keys(scores)[0]] = 9;
    await save('finalize', 'Revised').expect(200);
    const revised = (await read()).evaluation;
    assert.equal(revised.feedback, 'Revised');
    assert.equal(revised.totalScore, Object.keys(scores).length * 10 - 1);
    await schedule(-10, -2).expect(200);
    await save('finalize', 'Late').expect(423);
    await api('post', '/api/v1/admin/evaluations/' + revised.id + '/reopen', 'admin').send({}).expect(404);
    assert.deepEqual((await read()).evaluation, revised);
    await schedule(-10, 60).expect(200);
    const changes = await prisma.systemAuditLog.findMany({ where: { targetType: 'EVALUATION_PERIOD', targetId: round } });
    assert.equal(changes.length, 7);
    assert(changes.every(c => c.actorRole === 'SUPER_ADMIN' && JSON.parse(c.metadata).endsAt));
    for (const kind of ['SET', 'UPDATE', 'EXTEND', 'REOPEN']) assert(changes.some(c => c.action === kind + '_EVALUATION_PERIOD'));
    if (round === 'ROUND_1') {
      await api('post', '/api/v1/evaluator/teams/1/draft', actor).send({ scores }).expect(423);
      for (const selected of [true, false]) {
        await api('post', '/api/v1/superadmin/teams/2/final-select').send({ selected }).expect(200);
        assert.equal((await read()).period.status, 'SELECTED');
        await save().expect(423);
        await save('finalize').expect(423);
      }
      await schedule(-10, 90).expect(200);
      await save().expect(423);
      assert.deepEqual((await read()).evaluation, revised);
    }
  }
  assert(scoresBefore().split(/\r?\n/).includes(originalScores.trim()));
  console.log('PASS both periods, IST, unset, before, open, revisions, closed drafts, permissions, audit, extension, reopening and permanent selection locks');
};
