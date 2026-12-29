// node tests/accounts.local.cjs <port> on a disposable local PostgreSQL cluster.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { readdirSync } = require('node:fs');
const request = require('supertest');

const port = Number(process.argv[2]);
assert(Number.isInteger(port) && port > 1024 && port <= 65535);
const db = 'account_test_' + Date.now();
const url = 'postgresql://postgres@127.0.0.1:' + port + '/' + db;
Object.assign(process.env, {
  NODE_ENV: 'test', DATABASE_URL: url, DIRECT_URL: url, SUPER_ADMIN_EMAILS: 'boss@example.test,reserved@example.test',
  SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_SERVICE_ROLE_KEY: 'local-only', ALLOWED_EMAIL_DOMAINS: 'example.test'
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
const users = new Map();
let attempts = 0;
let fault = '';
const auth = supabaseAdmin.auth.admin;
supabaseAdmin.auth.getUser = async id => ({ data: { user: users.get(id) } });
auth.getUserById = async id => ({ data: { user: structuredClone(users.get(id)) } });
auth.createUser = async ({ email }) => {
  if ([...users.values()].some(user => user.email === email)) return { error: { code: 'email_exists', status: 422 } };
  const user = { id: randomUUID(), email };
  users.set(user.id, user);
  return { data: { user } };
};
auth.updateUserById = async (id, changes) => {
  attempts++;
  const user = users.get(id);
  if (changes.email && [...users.values()].some(other => other.email === changes.email)) {
    return { error: { code: 'email_exists', status: 422 } };
  }
  if (fault === 'reject') return { error: { status: 422, message: changes.password || 'sensitive' } };
  if (fault === 'unrecoverable' && changes.email === user.original) throw new Error('unavailable');
  if (changes.user_metadata) Object.assign(user.user_metadata, changes.user_metadata);
  if (changes.email) {
    assert.equal(changes.email_confirm, true);
    user.email = changes.email;
    if (fault === 'lost' || fault === 'unrecoverable') {
      if (fault === 'lost') fault = '';
      throw new Error('Simulated response loss');
    }
  }
  return { data: { user: structuredClone(user) } };
};
const api = (method, path, actor = 'boss') => request(app)[method]('/api/v1/' + path).set('Authorization', 'Bearer ' + actor);
const base = 'superadmin/accounts';
const get = async (id = 'student') => (await api('get', base + '/' + id).expect(200)).body.data;
const patch = (version, kind, values, actor, target = 'student') =>
  api('patch', base + '/' + target, actor).send({ version, kind, values });
const row = (id = 'student') => prisma.appUser.findUnique({ where: { id } });
const reg = () => prisma.registration.findUnique({ where: { id: 'reg' } });
async function setup() {
  for (const [id, role] of Object.entries({ boss: 'SUPER_ADMIN', peer: 'SUPER_ADMIN', admin: 'ADMIN', judge: 'EVALUATOR_L1', student: 'USER', other: 'USER', disabled: 'USER' })) {
    const email = id + '@example.test';
    users.set(id, { id, email, original: email, email_confirmed_at: new Date().toISOString(), user_metadata: { name: 'Sample ' + id } });
    await prisma.appUser.create({ data: { id, email, supabaseUserId: id, role, status: id === 'disabled' ? 'DISABLED' : 'ACTIVE' } });
  }
  users.set('auth-only', { id: 'auth-only', email: 'auth-only@example.test' });
  await prisma.registration.create({ data: {
    id: 'reg', supabaseUserId: 'student', name: 'Anika Shah', email: 'student@example.test',
    enrollmentNumber: '24CE103', mobileNumber: '+919876543210', college: 'Example Institute',
    branch: 'Computer Engineering', university: 'Example University', state: 'Gujarat', city: 'Anand',
    instituteIdCardPath: 'identity.pdf', verificationStatus: 'VERIFIED'
  } });
  await prisma.registrationDraft.create({ data: { supabaseUserId: 'student', email: 'student@example.test' } });
  await prisma.team.create({ data: { id: 'team', name: 'Meridian', code: 'GCX-123', leaderId: 'reg' } });
  await prisma.teamMember.create({ data: { teamId: 'team', registrationId: 'reg', role: 'LEADER' } });
  await prisma.teamSubmission.create({ data: { teamId: 'team', round: 'ROUND_1', submittedById: 'reg', problemStatementId: 'V-01', githubUrl: 'https://github.com/example/team', driveUrl: 'https://example.test/demo' } });
  await prisma.teamEvaluation.create({ data: { evaluatorId: 'judge', teamId: 'team', round: 'ROUND_1', scores: { innovation: 28 }, totalScore: 28 } });
}
async function test() {
  await setup();
  if (process.argv[3] === 'fixture') return;
  const snapshot = () => Promise.all([prisma.team.findMany(), prisma.teamMember.findMany(), prisma.teamSubmission.findMany(), prisma.teamEvaluation.findMany()]);
  const original = await snapshot();
  const secret = 'Q9' + randomUUID();
  const password = { password: secret, confirmation: secret };
  const email = { email: 'updated@example.test' };
  const account = await get();
  assert.equal(account.name, 'Anika Shah');
  const results = (await api('get', base + '?q=anika').expect(200)).body.data.items;
  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'student');
  await request(app).get('/api/v1/' + base).expect(401);
  for (const actor of ['admin', 'student', 'judge']) {
    await api('get', base, actor).expect(403);
    await patch(0, 'password', password, actor).expect(403);
  }
  for (const target of ['peer', 'boss']) {
    await api('get', base + '/' + target).expect(403);
    await patch(0, 'email', email, 'boss', target).expect(403);
  }
  for (const bad of [{ name: 'X' }, { role: 'ADMIN' }, { verificationStatus: 'REJECTED' }, { mobileNumber: '1234567890' }, { enrollmentNumber: '***' }, { college: '' }]) {
    await patch(0, 'details', bad).expect(400);
  }
  for (const bad of ['Short1','abcdefgh9','NoDigitsHere']) await patch(0, 'password', { password: bad, confirmation: bad }).expect(400);
  await patch(0, 'password', { ...password, confirmation: 'different' }).expect(400);
  await patch(0, 'email', { email: 'invalid' }).expect(400);
  await patch(0, 'email', { email: 'other@external.test' }).expect(400);
  await patch(0, 'email', { email: 'reserved@example.test' }).expect(403);
  await patch(0, 'email', { email: 'OTHER@example.test' }).expect(409);
  assert.equal(attempts, 0);
  await patch(0, 'email', { email: 'auth-only@example.test' }).expect(409);
  assert.equal((await row()).pendingEditId, null);
  const provision = address => api('post', 'admin/evaluators', 'admin').send({ role: 'EVALUATOR_L2', email: address, password: secret });
  const count = attempts;
  for (const id of ['student','disabled','boss','auth-only']) await provision(id + '@example.test').expect(409);
  assert.equal(attempts, count);
  assert.equal((await row()).role, 'USER');
  await provision('fresh@example.test').expect(201);
  console.log('PASS permissions, protected users, registration and password validation, duplicates, evaluator creation');
  fault = 'reject';
  const rejected = await patch(0, 'password', password).expect(502);
  assert(!rejected.text.includes(secret));
  await patch(0, 'email', email).expect(502);
  fault = 'lost';
  await patch(0, 'email', email).expect(502);
  assert.equal(users.get('student').email, account.email);
  assert.equal((await row()).email, account.email);
  assert.equal((await reg()).email, account.email);
  // Fail COMMIT after a successful Auth update to test compensation.
  sql('-c', `CREATE FUNCTION simulate_failure() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.email = 'updated@example.test' THEN RAISE EXCEPTION 'test failure'; END IF; RETURN NEW; END $$;
    CREATE CONSTRAINT TRIGGER fail_commit AFTER UPDATE ON app_users DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION simulate_failure();`);
  await patch(0, 'email', email).expect(502);
  assert.equal(users.get('student').email, account.email);
  assert.equal((await reg()).email, account.email);
  sql('-c', 'DROP TRIGGER fail_commit ON app_users');
  await patch(0, 'email', email).expect(200);
  assert.equal(users.get('student').email, email.email);
  assert.equal((await row()).email, email.email);
  assert.equal((await reg()).email, email.email);
  assert.equal((await prisma.registrationDraft.findFirst()).email, email.email);
  await patch(1, 'details', { name: 'Anika Patel', mobileNumber: '9876543201', college: 'Updated Institute', city: 'Vadodara' }).expect(200);
  assert.equal((await reg()).mobileNumber, '+919876543201');
  assert.equal((await reg()).verificationStatus, 'VERIFIED');
  assert.equal((await get()).name, 'Anika Patel');
  await patch(0, 'details', { name: 'Dr Sample' }, 'boss', 'judge').expect(200);
  assert.equal((await get('judge')).name, 'Dr Sample');
  const before = attempts;
  const twice = await Promise.all([patch(2, 'password', password), patch(2, 'password', password)]);
  assert.deepEqual(twice.map(r => r.status).sort(), [200, 409]);
  assert(twice.every(r => !r.text.includes(secret)));
  assert.equal(attempts, before + 1);
  assert.deepEqual(await snapshot(), original);
  const logs = await prisma.systemAuditLog.findMany({ where: { targetId: 'student' } });
  assert.equal(logs.filter(l => l.action === 'UPDATE_ACCOUNT').length, 3);
  assert(logs.every(l => l.actorId === 'boss' && l.createdAt && l.metadata));
  for (const value of [secret, account.email, email.email, 'Anika', '9876543201']) assert(!JSON.stringify(logs).includes(value));
  fault = 'unrecoverable';
  await patch(0, 'email', { email: 'uncertain@example.test' }, 'boss', 'other').expect(503);
  assert((await row('other')).pendingEditId);
  await api('get', 'me', 'other').expect(503);
  await patch(0, 'email', { email: 'next@example.test' }, 'boss', 'other').expect(409);
  console.log('PASS Auth rejection, lost response, failed database commit, recovery, pending lock, email sync, double submission, audit redaction and preserved relationships');
}
test().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
