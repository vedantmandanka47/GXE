// Run with node tests/rounds.local.cjs <local PostgreSQL port> on a disposable cluster.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const request = require('supertest');
const port = Number(process.argv[2]);
assert(Number.isInteger(port) && port > 1024 && port <= 65535);
const db = 'roundtest_' + Date.now();
const url = 'postgresql://postgres@127.0.0.1:' + port + '/' + db;
Object.assign(process.env, {
  NODE_ENV: 'test', DATABASE_URL: url, DIRECT_URL: url,
  SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_SERVICE_ROLE_KEY: 'local-only',
  SUPER_ADMIN_EMAILS: 'boss@example.test'
});
const run = (cmd, ...args) => execFileSync(cmd, ['-h', '127.0.0.1', '-p', String(port), '-U', 'postgres', ...args],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
run('createdb', db);
const sql = (...args) => run('psql', '-X', '-v', 'ON_ERROR_STOP=1', '-d', db, ...args);
const migrations = join(__dirname, '../prisma/migrations');
const step = '20261229000000_round_problems';
const up = join(migrations, step, 'migration.sql');
const down = join(migrations, step, 'rollback.sql');
for (const dir of readdirSync(migrations).filter(name => /^[0-9]/.test(name)).sort()) {
  if (dir === step) break;
  sql('-f', join(migrations, dir, 'migration.sql'));
}
sql('-f', join(__dirname, 'roundSeed.sql'));
const backup = join(tmpdir(), db + '.dump');
run('pg_dump', '-Fc', '-f', backup, db);
const snapshot = () => ['app_users','teams','team_members','registrations','team_submissions','team_evaluations','system_configs']
  .map(table => sql('-Atc', 'SELECT row_to_json(t) FROM ' + table + ' t ORDER BY id'));
const original = snapshot();
console.log(db, backup, 'Backed up 2 submissions and 1 shared PDF');
sql('-f', up);
assert.equal(sql('-Atc', "SELECT count(*) FROM team_submissions WHERE round='ROUND_1' AND \"problemId\"='virtual-shared'").trim(), '2');
sql('-f', down);
assert.deepEqual(snapshot(), original);
sql('-f', up);

const periodMigration = join(migrations, '20261229010000_evaluation_periods');
const scoresBefore = () => sql('-Atc', 'SELECT row_to_json(t) FROM team_evaluations t ORDER BY id');
const originalScores = scoresBefore();
sql('-f', join(periodMigration, 'migration.sql'));
assert.equal(scoresBefore(), originalScores);
sql('-f', join(periodMigration, 'rollback.sql'));
assert.equal(scoresBefore(), originalScores);
sql('-f', join(periodMigration, 'migration.sql'));
assert.equal(scoresBefore(), originalScores);
console.log('PASS period migration, rollback and reapply preserve original score rows');

const criteriaMigration = join(migrations, '20261229110000_evaluation_criteria');
sql('-f', join(criteriaMigration, 'migration.sql'));
assert.equal(scoresBefore(), originalScores);
sql('-f', join(migrations, '20261229120000_account_edits', 'migration.sql'));
const app = require('../src/app');
const { prisma } = require('../src/config/db');
const { supabaseAdmin } = require('../src/config/supabase');
const { getTeamForEvaluation } = require('../src/modules/evaluators/evaluator.service');
supabaseAdmin.auth.getUser = async id => ({ data: { user: { id, email: id + '@example.test' } } });
const paths = new Set();
supabaseAdmin.storage.from = () => ({
  upload: async (key, bytes, opts) => {
    assert(!paths.has(key) && !opts.upsert);
    paths.add(key);
    return { data: { path: key } };
  },
  createSignedUrl: async key => ({ data: { signedUrl: 'https://example.test/' + key } })
});
const config = '/api/v1/superadmin/submission-config';
const team = '/api/v1/teams/submission';
const api = (method, path, id = 'boss') => request(app)[method](path).set('Authorization', 'Bearer ' + id);
const final = 'ROUND_2';
const virtual = 'ROUND_1';
const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF');
const upload = (round, name = 'Transit.pdf', replaceId = '', bytes = pdf, id) =>
  api('post', config + '/pdf', id).field('round', round).field('replaceId', replaceId).attach('pdf', bytes, name);
const submit = (round, problemStatementId, id = 'user1') => api('post', team, id).send({
  round, problemStatementId, githubUrl: 'https://github.com/example/final', driveUrl: 'https://drive.google.com/final'
});
const get = async round => (await api('get', team + '?round=' + round, 'user1').expect(200)).body.data;
async function test() {
  await prisma.appUser.create({ data: { id: 'admin', supabaseUserId: 'admin', email: 'admin@example.test', role: 'ADMIN' } });
  const legacy = await prisma.appUser.findUnique({ where: { id: 'judge' } });
  await prisma.teamEvaluatorAssignment.create({ data: { teamId: '1', evaluatorId: legacy.id, assignedById: 'admin', round: virtual } });
  const historic = await getTeamForEvaluation(legacy, '1');
  assert.equal(historic.evaluation.scores.innovation, 30);
  assert.deepEqual(historic.criteria, require('../src/modules/evaluators/evaluator.constants').ROUND_1_CRITERIA);
  const existing = (await api('get', '/api/v1/superadmin/evaluation-criteria/' + virtual).expect(200)).body.data;
  assert(existing.locked);
  await api('put', '/api/v1/superadmin/evaluation-criteria/' + virtual).send(existing).expect(423);
  await prisma.teamEvaluatorAssignment.delete({ where: { id: historic.assignmentId } });
  const saved = (await get(virtual)).submission;
  assert.equal(saved.problemStatementId, 'PS-01');
  assert.equal((await get(final)).submission, null);
  await api('get', team + '?round=' + final, 'user2').expect(403);
  await api('post', config + '/open', 'admin').send({ round: final }).expect(403);
  await upload(final, 'a.pdf', '', pdf, 'user1').expect(403);
  await api('delete', config + '/pdf/virtual-shared', 'admin').expect(403);
  await api('post', config + '/open').send({ round: final }).expect(400);
  await upload(final, 'test.txt').expect(415);
  await upload(final, 'fake.pdf', '', Buffer.from('not a pdf')).expect(415);
  await upload(final, 'truncated.pdf', '', Buffer.from('%PDF-1.7')).expect(415);
  await upload(final, 'large.pdf', '', Buffer.alloc(15 * 1024 * 1024 + 1)).expect(413);
  await upload('invalid').expect(400);
  await upload(virtual, 'new.pdf', 'virtual-shared').expect(409);
  await api('delete', config + '/pdf/virtual-shared').expect(409);
  const stale = (await upload(final).expect(200)).body.data.id;
  const first = (await upload(final, 'Transit.pdf', stale).expect(200)).body.data.id;
  assert.notEqual(stale, first);
  await api('post', config + '/open').send({ round: final }).expect(200);
  await api('delete', config + '/pdf/' + first + '?round=' + final).expect(409);
  const second = (await upload(final, 'Food waste.pdf').expect(200)).body.data.id;
  const race = await Promise.all([upload(final, 'Campus mobility.pdf'), upload(final, 'Water use.pdf')]);
  assert.deepEqual(race.map(r => r.status).sort(), [200, 409]);
  await upload(final).expect(409);
  const files = (await get(final)).problemStatements;
  assert.equal(new Set(files.map(f => f.pdfUrl)).size, 3);
  await submit(final, first, 'user3').expect(403);
  await submit(final, first, 'user2').expect(403);
  for (const id of ['virtual-shared', 'unknown', stale, '']) await submit(final, id).expect(400);
  await submit(virtual, 'virtual-shared').expect(400);
  await submit(final, first).expect(200);
  await upload(final, 'other.pdf', first).expect(409);
  await api('delete', config + '/pdf/' + first + '?round=' + final).expect(409);
  await submit(final, second).expect(200);
  assert.equal((await get(final)).submission.problemId, second);
  assert.deepEqual((await get(virtual)).submission, saved);
  await api('post', config + '/close').send({ round: final }).expect(200);
  await submit(final, first).expect(400);
  assert.equal((await get(final)).submission.problemId, second);
  await api('delete', config + '/pdf/' + first + '?round=' + final).expect(200);
  await api('post', config + '/open').send({ round: virtual }).expect(200);
  await upload(virtual, 'Accessible transport.pdf').expect(200);
  await upload(virtual, 'Energy use.pdf').expect(200);
  await upload(virtual).expect(409);
  for (const [round, role, expected] of [[virtual, 'EVALUATOR_L1', saved.githubUrl], [final, 'EVALUATOR_L2', 'https://github.com/example/final']]) {
    const actor = await prisma.appUser.create({ data: { supabaseUserId: role, role, email: role + '@example.test' } });
    await prisma.teamEvaluatorAssignment.create({ data: { teamId: '1', evaluatorId: actor.id, assignedById: 'admin', round } });
    assert.equal((await getTeamForEvaluation(actor, '1')).team.submission.githubUrl, expected);
  }
  assert.throws(() => sql('-f', down), /cannot be downgraded safely/);
  assert.deepEqual((await get(virtual)).submission, saved);
  assert.equal((await get(final)).submission.problemId, second);
  assert.equal((await prisma.teamEvaluation.findUnique({ where: { id: 'score' } })).totalScore, 30);
  const videos = {
    ROUND_1: 'https://www.youtube.com/watch?v=demoVirtual&t=25',
    ROUND_2: 'https://video.example.test/team/final?share=abc%20xyz#demo'
  };
  const originalFetch = global.fetch;
  const requests = [];
  global.fetch = async url => { requests.push(url); throw new Error('Unexpected external fetch'); };
  try {
    for (const round of [virtual, final]) {
      const previous = (await get(round)).submission;
      const other = round === virtual ? final : virtual;
      const untouched = (await get(other)).submission;
      const save = (driveUrl, githubUrl = previous.githubUrl) => api('post', team, 'user1').send({
        round, problemStatementId: previous.problemId, githubUrl, driveUrl
      });
      await api('post', config + '/open').send({ round }).expect(200);
      for (const link of [videos.ROUND_1, videos.ROUND_2, 'https://youtu.be/demoUnlisted?si=abc',
        'https://drive.google.com/file/d/demo/view?usp=sharing', videos[round]]) {
        await save(link).expect(200);
        assert.equal((await get(round)).submission.driveUrl, link);
      }
      const savedVideo = (await get(round)).submission;
      for (const bad of [undefined, null, [], [videos[round]], '', ' ', 'video', 'https://', 'https:///demo',
        'https://bad host/video', 'https://host:99999/video', 'https://bad..host/', 'https://user@host/demo',
        'http://example.test/demo', 'javascript:alert(1)', 'data:video/mp4;base64,AAAA']) {
        await save(bad).expect(400);
      }
      await save(videos[round], 'https://example.test/repo').expect(400);
      await api('post', config + '/close').send({ round }).expect(200);
      await save(videos[other]).expect(400);
      assert.deepEqual((await get(round)).submission, savedVideo);
      assert.deepEqual((await get(other)).submission, untouched);
      const actor = await prisma.appUser.findUnique({ where: { supabaseUserId: round === virtual ? 'EVALUATOR_L1' : 'EVALUATOR_L2' } });
      assert.equal((await getTeamForEvaluation(actor, '1')).team.submission.driveUrl, videos[round]);
    }
    assert.deepEqual(requests, []);
  } finally {
    global.fetch = originalFetch;
  }
  await require('./periods.local.cjs')({ api, prisma, originalScores, scoresBefore });
  const beforeRollback = scoresBefore();
  const periods = () => sql('-Atc', 'SELECT row_to_json(p) FROM evaluation_periods p ORDER BY round');
  const schedule = periods();
  sql('-f', join(criteriaMigration, 'rollback.sql'));
  sql('-f', join(periodMigration, 'rollback.sql'));
  assert.equal(scoresBefore(), beforeRollback);
  sql('-f', join(periodMigration, 'migration.sql'));
  sql('-f', join(criteriaMigration, 'migration.sql'));
  assert.equal(periods(), schedule);
  assert.equal(scoresBefore(), beforeRollback);
  console.log('PASS HTTPS video links, invalid input, round isolation, closed edits, evaluator links and no fetch');
  console.log('PASS migration, rollback, preservation, permissions, uploads, concurrency, selection, locks and evaluator separation');
}
test().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
