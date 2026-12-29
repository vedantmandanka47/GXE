/**
 * Registration wizard persistence and Team Leader flow regressions.
 *
 * These cover the two reported bugs:
 *   A. An existing draft with an uploaded ID card reopens as "Attached"
 *   B. LEADER registration does not require teamCode
 *   C. MEMBER registration still requires teamCode
 *   D. LEADER receives the generated teamCode in the success response
 *   E. A 404 route error is never surfaced as "Team code not found"
 *
 * Database access is mocked, so no live PostgreSQL or Supabase call is made.
 */

const request = require('supertest');

// --- Mocks (declared before app import so modules pick them up) --------------
jest.mock('../src/config/db', () => ({
  prisma: {
    appUser: { findUnique: jest.fn() },
    registrationDraft: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn()
    },
    registration: {
      findUnique: jest.fn(),
      update: jest.fn()
    },
    deletedAccount: {
      findUnique: jest.fn().mockResolvedValue(null)
    },
    team: {
      findUnique: jest.fn()
    },
    teamMember: {
      count: jest.fn()
    }
  }
}));

jest.mock('../src/config/supabase', () => {
  const storageFrom = {
    upload: jest.fn(),
    move: jest.fn(),
    remove: jest.fn()
  };
  return {
    supabaseAdmin: {
      auth: { getUser: jest.fn(), admin: { deleteUser: jest.fn() } },
      storage: { from: jest.fn(() => storageFrom) }
    },
    __storageFrom: storageFrom
  };
});

// Only createRegistration is faked; the other service functions stay real so the
// draft endpoints exercise genuine behaviour.
jest.mock('../src/modules/registration/registration.service', () => {
  const actual = jest.requireActual('../src/modules/registration/registration.service');
  return {
    ...actual,
    createRegistration: jest.fn()
  };
});

const app = require('../src/app');
const registrationService = require('../src/modules/registration/registration.service');
const { prisma } = require('../src/config/db');
const { supabaseAdmin, __storageFrom } = require('../src/config/supabase');
const { registrationSchema } = require('../src/modules/registration/registration.schema');

const USER_ID = 'supabase-user-draft-test';
const USER_EMAIL = 'leader@example.com';

// 3-segment path: {teamId|unassigned}/{userId}/{filename} - matches the
// ownership rule enforced in registration.controller.js
const DRAFT_ID_CARD_PATH = `student-id-cards/unassigned/${USER_ID}/abc123.pdf`;

function mockDraft(overrides = {}) {
  return {
    id: 'draft-1',
    supabaseUserId: USER_ID,
    name: 'Test Candidate',
    email: USER_EMAIL,
    mobileNumber: '+919876543210',
    college: 'GCET',
    branch: 'CSE',
    university: 'GTU',
    state: 'Gujarat',
    city: 'Anand',
    enrollmentNumber: '21BCS1234',
    idCardPath: DRAFT_ID_CARD_PATH,
    teamRole: 'LEADER',
    teamName: 'TEAM CULT',
    teamCode: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  prisma.appUser.findUnique.mockResolvedValue({
    id: 'draft-candidate', supabaseUserId: USER_ID, email: USER_EMAIL, role: 'USER', status: 'ACTIVE'
  });
  jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
    data: { user: { id: USER_ID, email: USER_EMAIL, phone: null } },
    error: null
  });
  __storageFrom.upload.mockResolvedValue({ data: {}, error: null });
  __storageFrom.move.mockResolvedValue({ data: {}, error: null });
  __storageFrom.remove.mockResolvedValue({ data: [], error: null });
});

// ===========================================================================
// A. Existing registration with an ID card reopens with it marked Attached
// ===========================================================================
describe('A. Wizard rehydration from a persisted draft', () => {
  it('GET /api/v1/registration/draft reports hasIdCard and returns the path', async () => {
    prisma.registrationDraft.findUnique.mockResolvedValue(mockDraft());

    const res = await request(app)
      .get('/api/v1/registration/draft')
      .set('Authorization', `Bearer ${USER_ID}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.hasIdCard).toBe(true);
    expect(res.body.data.idCardPath).toBe(DRAFT_ID_CARD_PATH);
  });

  it('restores previously entered personal, academic and team details', async () => {
    prisma.registrationDraft.findUnique.mockResolvedValue(mockDraft());

    const res = await request(app)
      .get('/api/v1/registration/draft')
      .set('Authorization', `Bearer ${USER_ID}`);

    expect(res.body.data.name).toBe('Test Candidate');
    expect(res.body.data.college).toBe('GCET');
    expect(res.body.data.enrollmentNumber).toBe('21BCS1234');
    expect(res.body.data.teamRole).toBe('LEADER');
    expect(res.body.data.teamName).toBe('TEAM CULT');
  });

  it('reports no ID card when the draft has no stored object', async () => {
    prisma.registrationDraft.findUnique.mockResolvedValue(mockDraft({ idCardPath: null }));

    const res = await request(app)
      .get('/api/v1/registration/draft')
      .set('Authorization', `Bearer ${USER_ID}`);

    expect(res.body.data.hasIdCard).toBe(false);
    expect(res.body.data.idCardPath).toBeNull();
  });

  it('returns data:null for a user with no draft, so the wizard starts empty', async () => {
    prisma.registrationDraft.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get('/api/v1/registration/draft')
      .set('Authorization', `Bearer ${USER_ID}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeNull();
  });

  it('requires authentication', async () => {
    const res = await request(app).get('/api/v1/registration/draft');
    expect(res.status).toBe(401);
  });

  it('uploads an ID card to Supabase Storage under the unassigned prefix', async () => {
    prisma.registration.findUnique.mockResolvedValue(null);
    prisma.registrationDraft.findUnique.mockResolvedValue(mockDraft({ idCardPath: null }));
    prisma.registrationDraft.upsert.mockResolvedValue(mockDraft());

    const pngHeader = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(64, 0)
    ]);

    const res = await request(app)
      .post('/api/v1/registration/draft/id-card')
      .set('Authorization', `Bearer ${USER_ID}`)
      .attach('idCard', pngHeader, { filename: 'id.png', contentType: 'image/png' });

    expect(res.status).toBe(201);
    expect(res.body.data.hasIdCard).toBe(true);

    // Reuses the existing bucket and neutral folder - no second storage mechanism.
    expect(supabaseAdmin.storage.from).toHaveBeenCalledWith('student-id-cards');
    const uploadArgs = __storageFrom.upload.mock.calls[0];
    expect(uploadArgs[0]).toMatch(new RegExp(`^unassigned/${USER_ID}/`));
    expect(uploadArgs[0]).toMatch(/\.png$/);
  });

  it('rejects an unsupported file type', async () => {
    prisma.registration.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/v1/registration/draft/id-card')
      .set('Authorization', `Bearer ${USER_ID}`)
      .attach('idCard', Buffer.from('not-an-image'), {
        filename: 'evil.exe',
        contentType: 'application/octet-stream'
      });

    expect(res.status).toBe(415);
    expect(__storageFrom.upload).not.toHaveBeenCalled();
  });

  it('refuses a draft upload once a registration exists', async () => {
    prisma.registration.findUnique.mockResolvedValue({ id: 'reg-1', supabaseUserId: USER_ID });

    const pngHeader = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(64, 0)
    ]);

    const res = await request(app)
      .post('/api/v1/registration/draft/id-card')
      .set('Authorization', `Bearer ${USER_ID}`)
      .attach('idCard', pngHeader, { filename: 'id.png', contentType: 'image/png' });

    expect(res.status).toBe(409);
    expect(__storageFrom.upload).not.toHaveBeenCalled();
  });

  it('detaching the ID card clears the path but keeps other draft fields', async () => {
    prisma.registrationDraft.findUnique.mockResolvedValue(mockDraft());
    prisma.registrationDraft.upsert.mockResolvedValue(mockDraft({ idCardPath: null }));

    const res = await request(app)
      .delete('/api/v1/registration/draft/id-card')
      .set('Authorization', `Bearer ${USER_ID}`);

    expect(res.status).toBe(200);
    expect(prisma.registrationDraft.deleteMany).not.toHaveBeenCalled();
    const upsertArgs = prisma.registrationDraft.upsert.mock.calls[0][0];
    expect(upsertArgs.update.idCardPath).toBeNull();
    expect(upsertArgs.update.name).toBeUndefined();
  });

  it('rejects a client-supplied supabaseUserId at the schema boundary', async () => {
    prisma.registrationDraft.upsert.mockResolvedValue(mockDraft());

    const res = await request(app)
      .put('/api/v1/registration/draft')
      .set('Authorization', `Bearer ${USER_ID}`)
      .send({ name: 'Test Candidate', supabaseUserId: 'attacker-id' });

    // draftSchema is .strict(), so an injected user id never reaches the service.
    expect(res.status).toBe(400);
    expect(prisma.registrationDraft.upsert).not.toHaveBeenCalled();
  });

  it('rejects a client-supplied idCardPath at the schema boundary', async () => {
    const res = await request(app)
      .put('/api/v1/registration/draft')
      .set('Authorization', `Bearer ${USER_ID}`)
      .send({ name: 'Test Candidate', idCardPath: 'somewhere/else/x.pdf' });

    expect(res.status).toBe(400);
    expect(prisma.registrationDraft.upsert).not.toHaveBeenCalled();
  });

  it('scopes a legitimate draft save to the authenticated user', async () => {
    prisma.registrationDraft.upsert.mockResolvedValue(mockDraft());

    await request(app)
      .put('/api/v1/registration/draft')
      .set('Authorization', `Bearer ${USER_ID}`)
      .send({ name: 'Test Candidate', teamRole: 'LEADER', teamName: 'TEAM CULT' });

    const upsertArgs = prisma.registrationDraft.upsert.mock.calls[0][0];
    expect(upsertArgs.where.supabaseUserId).toBe(USER_ID);
    expect(upsertArgs.create.supabaseUserId).toBe(USER_ID);
    expect(upsertArgs.create.name).toBe('Test Candidate');
    expect(upsertArgs.create.idCardPath).toBeUndefined();
  });
});

// ===========================================================================
// B & C. Team role validation (LEADER vs MEMBER)
// ===========================================================================
describe('B/C. Team role validation rules are unchanged', () => {
  const base = {
    name: 'Test Candidate',
    enrollmentNumber: '21BCS1234',
    mobileNumber: '+919876543210',
    email: USER_EMAIL,
    college: 'GCET',
    branch: 'CSE',
    university: 'GTU',
    state: 'Gujarat',
    city: 'Anand',
    instituteIdCardPath: DRAFT_ID_CARD_PATH
  };

  it('B: a LEADER with a team name and no teamCode is accepted', () => {
    const result = registrationSchema.safeParse({
      ...base,
      teamRole: 'LEADER',
      teamName: 'TEAM CULT'
    });
    expect(result.success).toBe(true);
    expect(result.data.teamCode).toBeUndefined();
  });

  it('B: a LEADER must still supply a team name', () => {
    const result = registrationSchema.safeParse({ ...base, teamRole: 'LEADER' });
    expect(result.success).toBe(false);
    const messages = result.error.issues.map((i) => i.message);
    expect(messages.some((m) => m.includes('Team name is required'))).toBe(true);
  });

  it('B: a LEADER supplying a teamCode is still rejected', () => {
    const result = registrationSchema.safeParse({
      ...base,
      teamRole: 'LEADER',
      teamName: 'TEAM CULT',
      teamCode: 'GCX-ABC123'
    });
    expect(result.success).toBe(false);
  });

  it('C: a MEMBER without a teamCode is still rejected', () => {
    const result = registrationSchema.safeParse({ ...base, teamRole: 'MEMBER' });
    expect(result.success).toBe(false);
    const messages = result.error.issues.map((i) => i.message);
    expect(messages.some((m) => m.includes('Team code is required'))).toBe(true);
  });

  it('C: a MEMBER with a well-formed teamCode is accepted', () => {
    const result = registrationSchema.safeParse({
      ...base,
      teamRole: 'MEMBER',
      teamCode: 'GCX-ABC123'
    });
    expect(result.success).toBe(true);
    // Codes are normalized to uppercase by the schema.
    expect(result.data.teamCode).toBe('GCX-ABC123');
  });

  it('C: a MEMBER with a malformed teamCode is rejected', () => {
    const result = registrationSchema.safeParse({
      ...base,
      teamRole: 'MEMBER',
      teamCode: 'NOPE'
    });
    expect(result.success).toBe(false);
  });

  it('a draft ID card path satisfies the required ID card field', () => {
    const result = registrationSchema.safeParse({
      ...base,
      teamRole: 'LEADER',
      teamName: 'TEAM CULT'
    });
    expect(result.success).toBe(true);
  });

  it('registration allows missing ID card reference and defaults to pending-upload', () => {
    const { instituteIdCardPath, ...withoutCard } = base;
    const result = registrationSchema.safeParse({
      ...withoutCard,
      teamRole: 'LEADER',
      teamName: 'TEAM CULT'
    });
    expect(result.success).toBe(true);
    expect(result.data.instituteIdCardPath).toBe('pending-upload');
  });
});

// ===========================================================================
// D. LEADER receives the generated team code
// ===========================================================================
describe('D. Generated team code is returned to a LEADER', () => {
  it('POST /registration for a LEADER returns the server-generated code', async () => {
    const GENERATED_CODE = 'GCX-ZK7Q2M';

    registrationService.createRegistration.mockResolvedValue({
      id: 'reg-leader-1',
      email: USER_EMAIL,
      name: 'Test Candidate',
      team: { id: 'team-1', name: 'TEAM CULT', code: GENERATED_CODE, role: 'LEADER' }
    });

    const { handleRegister } = require('../src/modules/registration/registration.controller');

    const mockRes = {
      statusCode: null,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; return this; }
    };
    const mockReq = {
      user: { id: USER_ID, email: USER_EMAIL, phone: null },
      body: {
        name: 'Test Candidate',
        email: USER_EMAIL,
        mobileNumber: '+919876543210',
        college: 'GCET',
        branch: 'CSE',
        university: 'GTU',
        state: 'Gujarat',
        city: 'Anand',
        enrollmentNumber: '21BCS1234',
        instituteIdCardPath: DRAFT_ID_CARD_PATH,
        teamRole: 'LEADER',
        teamName: 'TEAM CULT'
      },
      file: null
    };

    await handleRegister(mockReq, mockRes, (err) => {
      throw err;
    });

    expect(mockRes.statusCode).toBe(201);
    expect(mockRes.body.success).toBe(true);
    // Authoritative code from the service, exposed for the UI to display.
    expect(mockRes.body.data.teamCode).toBe(GENERATED_CODE);
    expect(mockRes.body.data.team.code).toBe(GENERATED_CODE);
    // The leader never sent a team code.
    expect(mockReq.body.teamCode).toBeUndefined();
  });

  it('a MEMBER response echoes the code it joined with, never a generated one', async () => {
    registrationService.createRegistration.mockResolvedValue({
      id: 'reg-member-1',
      email: USER_EMAIL,
      name: 'Test Candidate',
      team: { id: 'team-2', name: 'Other Team', code: 'GCX-ABC123', role: 'MEMBER' }
    });

    const { handleRegister } = require('../src/modules/registration/registration.controller');

    const mockRes = {
      statusCode: null,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; return this; }
    };

    await handleRegister({
      user: { id: USER_ID, email: USER_EMAIL, phone: null },
      body: {
        name: 'Test Candidate',
        email: USER_EMAIL,
        mobileNumber: '+919876543210',
        college: 'GCET',
        branch: 'CSE',
        university: 'GTU',
        state: 'Gujarat',
        city: 'Anand',
        enrollmentNumber: '21BCS1234',
        instituteIdCardPath: DRAFT_ID_CARD_PATH,
        teamRole: 'MEMBER',
        teamCode: 'GCX-ABC123'
      },
      file: null
    }, mockRes, () => {});

    expect(mockRes.statusCode).toBe(201);
    expect(mockRes.body.data.teamCode).toBe('GCX-ABC123');
  });
});

// ===========================================================================
// E. A 404 route error must never be shown as "Team code not found"
// ===========================================================================
describe('E. 404 route errors are not team-code errors', () => {
  it('an unprefixed /registration path returns a route-not-found 404', async () => {
    const res = await request(app).post('/registration');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    // This exact body is what the frontend must distinguish from a real
    // team lookup failure.
    expect(res.body.message).toMatch(/^Route not found: POST \/registration$/);
    expect(res.body.message.toLowerCase()).not.toContain('team');
  });

  it('the prefixed route exists, proving the 404 above was a base-URL error', async () => {
    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', `Bearer ${USER_ID}`)
      .send({});

    // Reaches validation/auth rather than 404.
    expect(res.status).not.toBe(404);
    expect(res.body.message).not.toMatch(/^Route not found/);
  });

  it('GET /api/v1/registration/draft/id-card is registered', async () => {
    prisma.registrationDraft.findUnique.mockResolvedValue(mockDraft());
    const res = await request(app)
      .delete('/api/v1/registration/draft/id-card')
      .set('Authorization', `Bearer ${USER_ID}`);
    expect(res.status).not.toBe(404);
  });
});
