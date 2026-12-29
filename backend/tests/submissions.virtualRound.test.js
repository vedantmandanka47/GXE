/**
 * API-01 regression suite: Virtual Round submission flow.
 *
 * Covers three defects that made the feature entirely unreachable:
 *   1. The frontend calls /api/v1/teams/submission, but the submission router was
 *      only mounted at /team and /submissions -> 404 for every candidate.
 *   2. req.appUser was undefined on submission routes (it is only populated as a
 *      side effect of requireRole), so every mounted submission route 500'd with
 *      "Cannot read properties of undefined".
 *   3. There was no close-submission endpoint, so an opened phase could never be
 *      reverted.
 *
 * Prisma and Supabase are mocked; no database or network access is required.
 */

const request = require('supertest');

jest.mock('../src/config/db', () => {
  const appUser = {
    id: 'app-user-1',
    supabaseUserId: 'supabase-user-1',
    email: 'leader@example.com',
    role: 'USER',
    status: 'ACTIVE'
  };
  return {
    prisma: {
      $transaction: jest.fn(async work => work(require('../src/config/db').prisma)),
      $executeRaw: jest.fn(),
      roundProblem: {
        findUnique: jest.fn(async () => ({ id: 'PS-01', slot: 1, round: 'ROUND_1' })),
        findMany: jest.fn(async () => [{ id: 'PS-01', slot: 1, name: 'ps.pdf', path: 'ps.pdf', _count: { submissions: 0 } }]),
        count: jest.fn(async () => globalThis.__systemConfigState.problemStatementPdfPath ? 1 : 0)
      },
      appUser: {
        findUnique: jest.fn(async () => appUser),
        findFirst: jest.fn(async () => appUser),
        create: jest.fn(async ({ data }) => ({ ...appUser, ...data })),
        update: jest.fn(async ({ data }) => ({ ...appUser, ...data }))
      },
      registration: {
        findUnique: jest.fn(async () => null),
        findFirst: jest.fn(async () => ({ id: 'reg-1', email: 'leader@example.com' }))
      },
      teamMember: { findFirst: jest.fn(async () => null) },
      team: {
        findUnique: jest.fn(async () => null),
        findFirst: jest.fn(async () => ({ id: 'team-1', name: 'TEAM CULT', leaderId: 'reg-1' }))
      },
      teamSubmission: {
        findUnique: jest.fn(async () => null),
        upsert: jest.fn(async ({ create, update }) => ({ id: 'sub-1', ...(create || update) }))
      },
      systemConfig: {
        // Stored on globalThis because jest.mock factories are hoisted above
        // module-scope declarations and may not close over them.
        findUnique: jest.fn(async () => globalThis.__systemConfigState),
        upsert: jest.fn(async ({ create, update }) => {
          // Write-through so a subsequent findUnique reflects the change, which
          // is what closeSubmissions relies on when it returns the new config.
          globalThis.__systemConfigState = {
            id: 'global',
            ...(globalThis.__systemConfigState || {}),
            ...(create || {}),
            ...(update || {})
          };
          return globalThis.__systemConfigState;
        })
      },
      systemAuditLog: { create: jest.fn(async () => ({ id: 'audit-1' })) }
    }
  };
});

jest.mock('../src/config/supabase', () => ({
  supabaseAdmin: {
    auth: {
      getUser: jest.fn(),
      admin: { listUsers: jest.fn(), createUser: jest.fn(), deleteUser: jest.fn() }
    },
    storage: { from: jest.fn(() => ({ move: jest.fn(), remove: jest.fn(), upload: jest.fn(), list: jest.fn() })) }
  }
}));

jest.mock('../src/services/storage.service', () => ({
  ...jest.requireActual('../src/services/storage.service'),
  getProblemStatementPdfUrl: jest.fn(async () => 'https://example.test/problem.pdf')
}));

const app = require('../src/app');
const { prisma } = require('../src/config/db');
const { supabaseAdmin } = require('../src/config/supabase');

const CANDIDATE = { id: 'supabase-user-1', email: 'leader@example.com' };
const SUPERADMIN = { id: 'supabase-super', email: 'boss@example.com' };

// Stateful stand-in for the single global SystemConfig row (see mock factory).
globalThis.__systemConfigState = { id: 'global', submissionOpen: true };

function mockTokenUser(user) {
  supabaseAdmin.auth.getUser.mockResolvedValue({
    data: { user: { ...user, phone: null, user_metadata: {}, app_metadata: {} } },
    error: null
  });
}

beforeEach(() => {
  // Re-apply every stub explicitly rather than relying on factory defaults,
  // so no mockResolvedValue override from a previous test can leak forward.
  jest.clearAllMocks();
  globalThis.__systemConfigState = { id: 'global', submissionOpen: true };
  prisma.appUser.findUnique.mockResolvedValue({
    id: 'app-user-1',
    supabaseUserId: 'supabase-user-1',
    email: 'leader@example.com',
    role: 'USER',
    status: 'ACTIVE'
  });
  prisma.registration.findFirst.mockResolvedValue({ id: 'reg-1', email: 'leader@example.com' });
  prisma.teamMember.findFirst.mockResolvedValue(null);
  prisma.team.findFirst.mockResolvedValue({ id: 'team-1', name: 'TEAM CULT', leaderId: 'reg-1' });
  prisma.teamSubmission.findUnique.mockResolvedValue(null);
  // Restore the stateful SystemConfig behaviour that a previous test may have
  // replaced with a one-shot mockResolvedValue.
  prisma.systemConfig.findUnique.mockImplementation(async () => globalThis.__systemConfigState);
  prisma.systemConfig.upsert.mockImplementation(async ({ create, update }) => {
    globalThis.__systemConfigState = {
      id: 'global',
      ...(globalThis.__systemConfigState || {}),
      ...(create || {}),
      ...(update || {})
    };
    return globalThis.__systemConfigState;
  });
  // SystemConfig is intentionally NOT stubbed here: the jest.mock factory
  // installs a stateful implementation backed by globalThis.__systemConfigState
  // so that upsert -> findUnique round-trips behave like the real single row.
  mockTokenUser(CANDIDATE);
});

const VALID_BODY = {
  problemStatementId: 'PS-01',
  githubUrl: 'https://github.com/gcet/team-cult',
  driveUrl: 'https://drive.google.com/file/d/abc123/view'
};

describe('9. the canonical /api/v1/teams/submission contract resolves', () => {
  it('GET /api/v1/teams/submission is routed (not 404)', async () => {
    const res = await request(app)
      .get('/api/v1/teams/submission')
      .set('Authorization', 'Bearer token');

    expect(res.status).not.toBe(404);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('POST /api/v1/teams/submission is routed and succeeds for a team leader', async () => {
    const res = await request(app)
      .post('/api/v1/teams/submission')
      .set('Authorization', 'Bearer token')
      .send(VALID_BODY);

    expect(res.status).not.toBe(404);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.githubUrl).toBe(VALID_BODY.githubUrl);
  });

  it('keeps the removed legacy submission routes unavailable', async () => {
    for (const path of ['/api/v1/team/submission', '/api/v1/submissions/submission']) {
      const res = await request(app)
        .get(path)
        .set('Authorization', 'Bearer token');
      expect(res.status).toBe(404);
    }
  });

  it('does NOT shadow existing team routes (createTeam / join / my-team)', async () => {
    // Regression guard: mounting submissionRoutes at '/teams' would have
    // captured POST /api/v1/teams and POST /api/v1/teams/join.
    const join = await request(app)
      .post('/api/v1/teams/join')
      .set('Authorization', 'Bearer token')
      .send({ teamCode: 'GCX-ABC123' });
    expect(join.status).not.toBe(200);
    expect(join.body.success).toBe(false);

    const create = await request(app)
      .post('/api/v1/teams')
      .set('Authorization', 'Bearer token')
      .send({ name: 'New Team' });
    expect(create.status).not.toBe(200);

    const myTeam = await request(app)
      .get('/api/v1/teams/my-team')
      .set('Authorization', 'Bearer token');
    expect(myTeam.status).not.toBe(404);
  });
});

describe('2. unauthenticated submission is rejected', () => {
  it('GET /api/v1/teams/submission without a token returns 401', async () => {
    const res = await request(app).get('/api/v1/teams/submission');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('POST /api/v1/teams/submission without a token returns 401', async () => {
    const res = await request(app).post('/api/v1/teams/submission').send(VALID_BODY);
    expect(res.status).toBe(401);
  });

  it('rejects a malformed Authorization header', async () => {
    const res = await request(app)
      .get('/api/v1/teams/submission')
      .set('Authorization', 'NotBearer token');
    expect(res.status).toBe(401);
  });
});

describe('8. req.appUser is available to the submission handler', () => {
  it('resolves the AppUser so the handler does not 500 on undefined appUser', async () => {
    const res = await request(app)
      .get('/api/v1/teams/submission')
      .set('Authorization', 'Bearer token');

    // The pre-fix failure was a 500 containing
    // "Cannot read properties of undefined (reading 'supabaseUserId')".
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/supabaseUserId'\)/);
    expect(prisma.appUser.findUnique).toHaveBeenCalled();
  });

  it('never derives the candidate from a client-supplied user id', async () => {
    await request(app)
      .post('/api/v1/teams/submission')
      .set('Authorization', 'Bearer token')
      .send({ ...VALID_BODY, supabaseUserId: 'attacker-supabase-id', userId: 'attacker-app-id' });

    // The AppUser lookup must still be keyed on the verified JWT identity.
    const lookupArg = prisma.appUser.findUnique.mock.calls[0][0];
    expect(lookupArg.where.supabaseUserId).toBe('supabase-user-1');
  });
});

describe('existing authorization rules are enforced', () => {
  it('6. a non-leader team member cannot submit (403)', async () => {
    prisma.teamMember.findFirst.mockResolvedValue({
      id: 'tm-1',
      registrationId: 'reg-1',
      team: { id: 'team-1', name: 'Other', leaderId: 'someone-else' }
    });
    prisma.team.findFirst.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/v1/teams/submission')
      .set('Authorization', 'Bearer token')
      .send(VALID_BODY);

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/leader/i);
  });

  it('rejects a candidate with no team (404)', async () => {
    prisma.teamMember.findFirst.mockResolvedValue(null);
    prisma.team.findFirst.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/v1/teams/submission')
      .set('Authorization', 'Bearer token')
      .send(VALID_BODY);

    expect(res.status).toBe(404);
  });

  it('rejects submissions while the phase is closed (400)', async () => {
    prisma.systemConfig.findUnique.mockResolvedValue({ id: 'global', submissionOpen: false });

    const res = await request(app)
      .post('/api/v1/teams/submission')
      .set('Authorization', 'Bearer token')
      .send(VALID_BODY);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/closed/i);
  });

  it('rejects a non-HTTPS / non-GitHub repository URL (400)', async () => {
    const res = await request(app)
      .post('/api/v1/teams/submission')
      .set('Authorization', 'Bearer token')
      .send({ ...VALID_BODY, githubUrl: 'http://evil.example.com/repo' });

    expect(res.status).toBe(400);
  });

  it('requires a problem statement id (400)', async () => {
    const res = await request(app)
      .post('/api/v1/teams/submission')
      .set('Authorization', 'Bearer token')
      .send({ ...VALID_BODY, problemStatementId: '' });

    expect(res.status).toBe(400);
  });
});

describe('6. submission state is correctly returned to the dashboard', () => {
  it('returns the phase state, PDF metadata and existing submission', async () => {
    prisma.systemConfig.findUnique.mockResolvedValue({
      id: 'global',
      submissionOpen: true,
      problemStatementPdfPath: 'problem-statements/ps.pdf',
      problemStatementPdfName: 'ps.pdf'
    });
    prisma.teamSubmission.findUnique.mockResolvedValue({
      id: 'sub-1', problemStatementId: 'PS-01',
      githubUrl: VALID_BODY.githubUrl, driveUrl: VALID_BODY.driveUrl
    });

    const res = await request(app)
      .get('/api/v1/teams/submission')
      .set('Authorization', 'Bearer token');

    expect(res.status).toBe(200);
    expect(res.body.data.submissionOpen).toBe(true);
    expect(res.body.data.problemStatements[0].pdfName).toBe('ps.pdf');
    expect(res.body.data.submission.problemStatementId).toBe('PS-01');
  });

  it('reports submissionOpen false when the phase is closed', async () => {
    prisma.systemConfig.findUnique.mockResolvedValue({ id: 'global', submissionOpen: false });

    const res = await request(app)
      .get('/api/v1/teams/submission')
      .set('Authorization', 'Bearer token');

    expect(res.body.data.submissionOpen).toBe(false);
  });

  it('reports an unregistered candidate without erroring', async () => {
    prisma.registration.findFirst.mockResolvedValue(null);

    const res = await request(app)
      .get('/api/v1/teams/submission')
      .set('Authorization', 'Bearer token');

    expect(res.status).toBe(200);
    expect(res.body.data.isRegistered).toBe(false);
  });
});

describe('4/5. SUPER_ADMIN submission configuration: open and close', () => {
  // NOTE: These tests drive the stateful SystemConfig mock declared in the
  // jest.mock factory above. Individual tests must NOT call
  // prisma.systemConfig.findUnique.mockResolvedValue(...) - that would replace
  // the write-through implementation permanently for every later test. Use
  // globalThis.__systemConfigState instead.

  function asSuperAdmin() {
    prisma.appUser.findUnique.mockResolvedValue({
      id: 'app-super-1',
      supabaseUserId: 'supabase-super',
      email: 'boss@example.com',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE'
    });
    mockTokenUser(SUPERADMIN);
    // Opening requires an uploaded Problem Statement PDF.
    globalThis.__systemConfigState = {
      ...globalThis.__systemConfigState,
      problemStatementPdfPath: 'problem-statements/ps.pdf'
    };
  }

  // No describe-level beforeEach: asSuperAdmin() sets the PDF prerequisite it
  // needs, and tests that require a different state set it explicitly. That
  // avoids depending on hook ordering.

  it('3. an unauthorized USER cannot perform submission configuration', async () => {
    const open = await request(app)
      .post('/api/v1/superadmin/submission-config/open')
      .set('Authorization', 'Bearer token');
    expect(open.status).toBe(403);

    const close = await request(app)
      .post('/api/v1/superadmin/submission-config/close')
      .set('Authorization', 'Bearer token');
    expect(close.status).toBe(403);

    const config = await request(app)
      .get('/api/v1/superadmin/submission-config')
      .set('Authorization', 'Bearer token');
    expect(config.status).toBe(403);
  });

  it('3b. an ADMIN is also denied (SUPER_ADMIN only)', async () => {
    prisma.appUser.findUnique.mockResolvedValue({
      id: 'app-admin-1',
      supabaseUserId: 'supabase-admin',
      email: 'admin@example.com',
      role: 'ADMIN',
      status: 'ACTIVE'
    });
    mockTokenUser({ id: 'supabase-admin', email: 'admin@example.com' });

    const res = await request(app)
      .post('/api/v1/superadmin/submission-config/close')
      .set('Authorization', 'Bearer token');

    expect(res.status).toBe(403);
  });

  it('3c. an unauthenticated caller is denied', async () => {
    const res = await request(app).post('/api/v1/superadmin/submission-config/close');
    expect(res.status).toBe(401);
  });

  it('4. SUPER_ADMIN can open submissions', async () => {
    asSuperAdmin();

    const res = await request(app)
      .post('/api/v1/superadmin/submission-config/open')
      .set('Authorization', 'Bearer token');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.submissionOpen).toBe(true);
    expect(prisma.systemAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'OPEN_SUBMISSIONS' })
      })
    );
  });

  it('open still refuses when no problem statement PDF is uploaded', async () => {
    asSuperAdmin();
    globalThis.__systemConfigState = { id: 'global', submissionOpen: false };

    const res = await request(app)
      .post('/api/v1/superadmin/submission-config/open')
      .set('Authorization', 'Bearer token');

    expect(res.status).toBe(400);
  });

  it('5. SUPER_ADMIN can close submissions', async () => {
    asSuperAdmin();

    const res = await request(app)
      .post('/api/v1/superadmin/submission-config/close')
      .set('Authorization', 'Bearer token');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.submissionOpen).toBe(false);
    expect(prisma.systemAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'CLOSE_SUBMISSIONS' })
      })
    );
  });

  it('closing writes submissionOpen false without requiring a PDF', async () => {
    asSuperAdmin();
    globalThis.__systemConfigState = { id: 'global', submissionOpen: true };

    const res = await request(app)
      .post('/api/v1/superadmin/submission-config/close')
      .set('Authorization', 'Bearer token');

    expect(res.status).toBe(200);
    const upsertArg = prisma.systemConfig.upsert.mock.calls[0][0];
    expect(upsertArg.update.submissionOpen).toBe(false);
  });

  it('closing does not delete existing team submissions', async () => {
    asSuperAdmin();

    await request(app)
      .post('/api/v1/superadmin/submission-config/close')
      .set('Authorization', 'Bearer token');

    expect(prisma.teamSubmission.upsert).not.toHaveBeenCalled();
  });

  it('SUPER_ADMIN can read the submission configuration', async () => {
    asSuperAdmin();

    const res = await request(app)
      .get('/api/v1/superadmin/submission-config')
      .set('Authorization', 'Bearer token');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('submissionOpen');
  });
});

describe('7. frontend surfaces submission failures instead of swallowing them', () => {
  const fs = require('fs');
  const path = require('path');
  const teamSource = fs.readFileSync(
    path.join(__dirname, '../../frontend/src/pages/TeamDashboard.jsx'),
    'utf8'
  );

  it('TeamDashboard calls the canonical route', () => {
    expect(teamSource).toContain("request('/teams/submission?round=' + round");
    expect(teamSource).toContain("save('/teams/submission'");
  });

  it('surfaces submission status failures and clears the previous error on retry', () => {
    expect(teamSource).toContain("setPhaseError('Could not load submission status. ");
    expect(teamSource).toContain("setPhaseError('')");
  });

  it('distinguishes expired sessions from permission errors', () => {
    expect(teamSource).toMatch(/res.status === 401.*sign in again/i);
    expect(teamSource).toContain('res.status < 500');
  });

  it('provides the close action and sends the selected round', () => {
    const source = fs.readFileSync(path.join(__dirname, '../../frontend/src/pages/SuperAdminDashboard.jsx'), 'utf8');
    expect(source).toContain("config + 'close'");
    expect(source).toContain('Close submissions');
    expect(source).toContain('{ round: t.round }');
  });
});
