// Run with node tests/criteria.local.cjs <port> on a disposable local PostgreSQL cluster.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { readdirSync } = require('node:fs');
const request = require('supertest');
const { CRITERIA_BY_ROUND } = require('../src/modules/evaluators/evaluator.constants');

const port = Number(process.argv[2]);
assert(Number.isInteger(port) && port > 1024 && port <= 65535);
const db = 'criteria_' + Date.now();
const url = 'postgresql://postgres@127.0.0.1:' + port + '/' + db;
Object.assign(process.env, {
  NODE_ENV: 'test', DATABASE_URL: url, DIRECT_URL: url, SUPER_ADMIN_EMAILS: 'boss@example.test',
  SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_SERVICE_ROLE_KEY: 'local-only'
});
const run = (cmd, ...args) => execFileSync(cmd, ['-h', '127.0.0.1', '-p', String(port), '-U', 'postgres', ...args],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
run('createdb', db);
console.log(db);
const sql = (...args) => run('psql', '-X', '-v', 'ON_ERROR_STOP=1', '-d', db, ...args);
const root = join(__dirname, '../prisma/migrations');
const step = '20261229110000_evaluation_criteria';
for (const name of readdirSync(root).filter(name => /^\d/.test(name)).sort()) {
  sql('-f', join(root, name, 'migration.sql'));
  if (name === '20261229120000_account_edits') break;
}
const down = () => sql('-f', join(root, step, 'rollback.sql'));
const up = () => sql('-f', join(root, step, 'migration.sql'));
const app = require('../src/app');
const { prisma } = require('../src/config/db');
const { supabaseAdmin } = require('../src/config/supabase');
supabaseAdmin.auth.getUser = async id => ({ data: { user: { id, email: id + '@example.test' } } });
const api = (method, path, actor = 'boss') => request(app)[method]('/api/v1/' + path).set('Authorization', 'Bearer ' + actor);
async function test() {
  for (const role of ['ADMIN', 'USER', 'EVALUATOR_L1', 'EVALUATOR_L2']) {
    await prisma.appUser.create({ data: { id: role, supabaseUserId: role, role, email: role + '@example.test' } });
  }
  await prisma.registration.create({ data: {
    id: 'leader', supabaseUserId: 'leader', name: 'Sample', email: 'leader@example.test',
    enrollmentNumber: 'demo', mobileNumber: '0000000000', college: 'College', branch: 'CS',
    university: 'University', state: 'State', city: 'City', instituteIdCardPath: 'demo'
  } });
  await prisma.team.create({ data: { id: 'team', code: 'GCX-123', name: 'Meridian', leaderId: 'leader' } });
  const [{ now }] = await prisma.$queryRaw`SELECT clock_timestamp() AS now`;
  const ist = mins => new Date(+now + (330 + mins) * 60000).toISOString().slice(0, 16);
  for (const [round, role] of [['ROUND_1','EVALUATOR_L1'], ['ROUND_2','EVALUATOR_L2']]) {
    const path = 'superadmin/evaluation-criteria/' + round;
    const get = async () => (await api('get', path).expect(200)).body.data;
    const put = (items, revision = 1, actor) => api('put', path, actor).send({ items, revision });
    const period = (start, end) => api('put', 'superadmin/evaluation-periods/' + round)
      .send({ startsAt: ist(start), endsAt: ist(end) }).expect(200);
    const { items, locked } = await get();
    assert.equal(locked, false);
    assert.deepEqual(items, CRITERIA_BY_ROUND[round]);
    for (const actor of ['ADMIN','USER',role]) {
      await api('get', path, actor).expect(403);
      await put(items, 1, actor).expect(403);
    }
    const first = changes => [{ ...items[0], ...changes }, ...items.slice(1)];
    for (const maxScore of [items[0].maxScore - 1, items[0].maxScore + 1, 0, -1, 2.5, '20']) {
      await put(first({ maxScore })).expect(400);
    }
    await put(first({ label: '  ' + items[1].label.toUpperCase() + ' ' })).expect(400);
    await put(first({ label: ' ' })).expect(400);
    await put(first({ key: items[1].key })).expect(400);
    await put([]).expect(400);
    await period(30, 60);
    const next = [{ label: 'Accessibility', description: 'Inclusive operation.', maxScore: 10 },
      ...items.slice(1).reverse(), { ...items[0], label: 'Originality', maxScore: items[0].maxScore - 10 }];
    await put(next).expect(200);
    await put(items).expect(409);
    const updated = await get();
    assert.deepEqual(updated.items.slice(1), next.slice(1));
    assert(updated.items[0].key);
    const edited = updated.items.slice(0, -1);
    edited[0].maxScore += next.at(-1).maxScore;
    await put(edited, 2).expect(200);
    const history = await prisma.systemAuditLog.findMany({ where: { targetId: round, targetType: 'EVALUATION_CRITERIA' } });
    assert.equal(history.length, 2);
    assert(history.every(entry => entry.actorEmail === 'boss@example.test' && entry.createdAt && JSON.parse(entry.metadata).before));
    const config = await get();
    assert.deepEqual(config.items, edited);
    if (round === 'ROUND_1') {
      down();
      up();
      assert.deepEqual((await get()).items, edited);
    }
    await prisma.teamEvaluatorAssignment.create({ data: { teamId: 'team', evaluatorId: role, assignedById: 'ADMIN', round } });
    const review = 'evaluator/teams/team';
    const sheet = async () => (await api('get', review, role).expect(200)).body.data;
    assert.deepEqual((await sheet()).criteria, edited);
    const scores = Object.fromEntries(edited.map(item => [item.key, item.maxScore]));
    if (round === 'ROUND_2') {
      // Simulate an imported draft before the scheduled start.
      await prisma.teamEvaluation.create({ data: { teamId: 'team', evaluatorId: role, round, scores: { [edited[0].key]: 1 }, totalScore: 1 } });
      assert((await get()).locked);
      await put(items, 3).expect(423);
    }
    await period(-5, 60);
    await put(edited, 3).expect(423);
    await period(30, 90);
    await put(edited, 3).expect(423);
    await period(-10, -5);
    await period(-5, 120);
    await put(edited, 3).expect(423);
    const finalize = (values, criteriaRevision = 3) => api('post', review + '/finalize', role).send({ scores: values, criteriaRevision });
    await finalize(scores, 1).expect(409);
    await finalize({ ...scores, unknown: 1 }).expect(400);
    await finalize({ ...scores, [edited[0].key]: 101 }).expect(400);
    await finalize(scores).expect(200);
    const result = await sheet();
    assert.deepEqual(result.criteria, edited);
    assert.deepEqual(result.evaluation.scores, scores);
    assert.equal(result.evaluation.totalScore, 100);
    assert.throws(down, /Cannot downgrade scored custom criteria/);
    console.log(round, 'PASS defaults, permissions, validation, editing, ordering, stale revisions, audit, locks and evaluator totals');
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
