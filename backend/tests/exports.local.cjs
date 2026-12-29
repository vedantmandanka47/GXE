// Run with node tests/exports.local.cjs <port> on a disposable local PostgreSQL cluster.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { readdirSync } = require('node:fs');
const request = require('supertest');

const port = Number(process.argv[2]);
assert(Number.isInteger(port) && port > 1024 && port <= 65535);
const db = 'exports_' + Date.now();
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
for (const name of readdirSync(root).filter(name => /^\d/.test(name)).sort()) {
  sql('-f', join(root, name, 'migration.sql'));
  if (name === '20261229120000_account_edits') break;
}
const app = require('../src/app');
const { prisma } = require('../src/config/db');
const { supabaseAdmin } = require('../src/config/supabase');
supabaseAdmin.auth.getUser = async id => ({ data: { user: { id, email: id + '@example.test' } } });
const api = (method, path, actor = 'boss') => request(app)[method]('/api/v1/' + path).set('Authorization', 'Bearer ' + actor);
async function test() {
  for (const role of ['ADMIN', 'USER', 'EVALUATOR_L1', 'EVALUATOR_L2']) {
    await prisma.appUser.create({ data: { id: role, supabaseUserId: role, role, email: role + '@example.test' } });
  }
  const fs = require('node:fs');
  const dir = fs.mkdtempSync(join(require('node:os').tmpdir(), 'exports-'));
  console.log(dir);
  const route = 'superadmin/exports/';
  const download = async (round, name) => {
    const res = await api('post', route + round).buffer(true).parse((stream, done) => {
      const parts = [];
      stream.on('data', part => parts.push(part));
      stream.on('end', () => done(null, Buffer.concat(parts)));
    }).expect(200);
    assert.match(res.type, /spreadsheetml.sheet/);
    assert.match(res.headers['cache-control'], /no-store/);
    assert.equal(res.body.subarray(0, 2).toString(), 'PK');
    fs.writeFileSync(join(dir, name + '.xlsx'), res.body);
  };
  for (const round of ['ROUND_1', 'ROUND_2']) {
    await request(app).post('/api/v1/' + route + round).expect(401);
    for (const role of ['ADMIN', 'USER', 'EVALUATOR_L1', 'EVALUATOR_L2']) {
      await api('post', route + round, role).expect(403);
    }
    await download(round, 'empty-' + round);
  }
  await api('post', route + 'bad').expect(400);
  for (const id of ['A', 'B', 'C', 'D']) {
    await prisma.registration.create({ data: {
      id, supabaseUserId: id, name: 'Sample', email: id + '@example.test',
      enrollmentNumber: id, mobileNumber: '000000000' + id, college: 'College', branch: 'CS',
      university: 'University', state: 'State', city: 'City', instituteIdCardPath: 'student-id-cards/PRIVATE_ID'
    } });
    await prisma.team.create({ data: { id, code: 'GCX-' + id, name: '=1+2', leaderId: id,
      finalSelected: id !== 'D', adminSelected: true, superAdminRejected: id === 'D' } });
  }
  const time = new Date('2027-01-01T20:00:00Z');
  for (const [round, evaluatorId] of [['ROUND_1','EVALUATOR_L1'], ['ROUND_2','EVALUATOR_L2']]) {
    if (round === 'ROUND_2') await prisma.evaluationCriteria.update({ where: { round },
      data: { items: [{ key: 'demo', label: 'Presentation', maxScore: 100 }] } });
    const { items } = await prisma.evaluationCriteria.findUniqueOrThrow({ where: { round } });
    await prisma.roundProblem.create({ data: { round, id: round, slot: 1, path: 'private/' + round, name: round + '.pdf' } });
    await prisma.teamSubmission.create({ data: { round, teamId: 'A', problemId: round, problemStatementId: round + '-01',
      githubUrl: 'https://github.com/demo/' + round, driveUrl: 'https://example.test/' + round + '?token=PRIVATE_TOKEN',
      submittedAt: time, submittedById: 'USER' } });
    for (const teamId of ['A','B','C']) {
      await prisma.teamEvaluatorAssignment.create({ data: { teamId, round, evaluatorId, assignedById: 'ADMIN' } });
      if (teamId === 'C') continue;
      const done = teamId === 'A';
      await prisma.teamEvaluation.create({ data: {
        teamId, round, evaluatorId, status: done ? 'SUBMITTED' : 'DRAFT',
        scores: done ? Object.fromEntries(items.map(c => [c.key, c.maxScore])) : { [items[0].key]: 0 },
        feedback: done ? '=SUM(1,2) ' + 'Demo & <test> '.repeat(1100) : 'https://example.test/student-id-cards/PRIVATE_ID',
        totalScore: done ? 100 : 0, submittedAt: done ? time : null
      } });
    }
    await download(round, round);
  }
  const logs = await prisma.systemAuditLog.findMany({ where: { action: 'EXPORT_RESULTS' } });
  assert.equal(logs.length, 4);
  assert(logs.every(log => log.actorRole === 'SUPER_ADMIN' && log.actorEmail === 'boss@example.test'));
  console.log('PASS permissions, empty data, both rounds, custom marks, missing work, long text and audit');
}
test().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
