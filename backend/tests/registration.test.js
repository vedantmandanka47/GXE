const request = require('supertest');
const app = require('../src/app');
const { registrationSchema } = require('../src/modules/registration/registration.schema');
const registrationService = require('../src/modules/registration/registration.service');
const { supabaseAdmin } = require('../src/config/supabase');

jest.mock('../src/services/email.service', () => ({
  sendRegistrationConfirmationEmail: jest.fn().mockResolvedValue({ success: true }),
  sendVerificationEmail: jest.fn().mockResolvedValue({ success: true })
}));

const validPayload = {
  name: 'John Doe',
  enrollmentNumber: 'GCET2026CS001',
  mobileNumber: '+919876543210',
  email: 'john.doe@example.com',
  college: 'G. H. Patel College of Engineering & Technology',
  branch: 'Computer Science and Engineering',
  university: 'Gujarat Technological University',
  state: 'Gujarat',
  city: 'Anand',
  instituteIdCardPath: 'student-id-cards/user-123/gcet2026cs001_id.pdf'
};

const mockAuthUser = {
  id: 'user-123',
  email: 'john.doe@example.com',
  phone: '+919876543210',
  phone_confirmed_at: '2026-09-20T00:00:00Z'
};

describe('Student Registration Schema Validation', () => {
  it('should accept valid registration payload', () => {
    const result = registrationSchema.safeParse(validPayload);
    expect(result.success).toBe(true);
    expect(result.data.instituteIdCardPath).toBe(validPayload.instituteIdCardPath);
  });

  it('should accept legacy instituteIdCard field and normalize it', () => {
    const { instituteIdCardPath, ...withoutNewField } = validPayload;
    const legacyPayload = {
      ...withoutNewField,
      instituteIdCard: 'private/uploads/id_cards/legacy.pdf'
    };
    const result = registrationSchema.safeParse(legacyPayload);
    expect(result.success).toBe(true);
    expect(result.data.instituteIdCardPath).toBe('private/uploads/id_cards/legacy.pdf');
  });

  it('should trim string values', () => {
    const payloadWithSpaces = {
      ...validPayload,
      name: '   John Doe   ',
      enrollmentNumber: '  GCET2026CS001  '
    };
    const result = registrationSchema.safeParse(payloadWithSpaces);
    expect(result.success).toBe(true);
    expect(result.data.name).toBe('John Doe');
    expect(result.data.enrollmentNumber).toBe('GCET2026CS001');
  });

  it('should fail when name is missing or too short', () => {
    const { name, ...missingName } = validPayload;
    expect(registrationSchema.safeParse(missingName).success).toBe(false);
    expect(registrationSchema.safeParse({ ...validPayload, name: 'A' }).success).toBe(false);
  });

  it('should fail when enrollmentNumber is missing or invalid', () => {
    const { enrollmentNumber, ...missingEnrollment } = validPayload;
    expect(registrationSchema.safeParse(missingEnrollment).success).toBe(false);
    expect(registrationSchema.safeParse({ ...validPayload, enrollmentNumber: 'AB' }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...validPayload, enrollmentNumber: 'ENROLL@!#' }).success).toBe(false);
  });

  it('should fail when email is missing or malformed', () => {
    const { email, ...missingEmail } = validPayload;
    expect(registrationSchema.safeParse(missingEmail).success).toBe(false);
    expect(registrationSchema.safeParse({ ...validPayload, email: 'not-an-email' }).success).toBe(false);
  });

  it('should fail when mobileNumber is invalid', () => {
    const { mobileNumber, ...missingMobile } = validPayload;
    expect(registrationSchema.safeParse(missingMobile).success).toBe(false);
    expect(registrationSchema.safeParse({ ...validPayload, mobileNumber: '123' }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...validPayload, mobileNumber: 'abcdefghij' }).success).toBe(false);
  });

  it('should fail when college, branch, university, state, or city is missing', () => {
    const requiredFields = ['college', 'branch', 'university', 'state', 'city'];
    for (const field of requiredFields) {
      const invalid = { ...validPayload };
      delete invalid[field];
      expect(registrationSchema.safeParse(invalid).success).toBe(false);
    }
  });

  it('should accept registration payload without instituteIdCardPath and default to pending-upload', () => {
    const { instituteIdCardPath, ...missingIdCard } = validPayload;
    const result = registrationSchema.safeParse(missingIdCard);
    expect(result.success).toBe(true);
    expect(result.data.instituteIdCardPath).toBe('pending-upload');
  });

  it('should fail when instituteIdCardPath reference is whitespace only or too short', () => {
    expect(registrationSchema.safeParse({ ...validPayload, instituteIdCardPath: '  ' }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...validPayload, instituteIdCardPath: 'ab' }).success).toBe(false);
  });

  describe('Exact Frontend Production Payloads (Step 5 Review & Submit)', () => {
    it('accepts exact LEADER payload from RegisterPage.jsx without instituteIdCardPath', () => {
      const frontendLeaderPayload = {
        name: 'Jane Doe',
        email: 'jane.doe@example.com',
        mobileNumber: '+919876543210',
        college: 'GCET Engineering College',
        university: 'CVM University',
        branch: 'Information Technology',
        enrollmentNumber: '21IT001',
        state: 'Gujarat',
        city: 'Vallabh Vidyanagar',
        teamRole: 'LEADER',
        teamName: 'Alpha Innovators'
      };

      const result = registrationSchema.safeParse(frontendLeaderPayload);
      expect(result.success).toBe(true);
      expect(result.data.instituteIdCardPath).toBe('pending-upload');
      expect(result.data.teamRole).toBe('LEADER');
      expect(result.data.teamName).toBe('Alpha Innovators');
      expect(result.data.teamCode).toBeUndefined();
    });

    it('accepts exact MEMBER payload from RegisterPage.jsx without instituteIdCardPath', () => {
      const frontendMemberPayload = {
        name: 'Bob Smith',
        email: 'bob.smith@example.com',
        mobileNumber: '+919876543211',
        college: 'GCET Engineering College',
        university: 'CVM University',
        branch: 'Computer Engineering',
        enrollmentNumber: '21CE002',
        state: 'Gujarat',
        city: 'Vallabh Vidyanagar',
        teamRole: 'MEMBER',
        teamCode: 'GCX-ALPHA1'
      };

      const result = registrationSchema.safeParse(frontendMemberPayload);
      expect(result.success).toBe(true);
      expect(result.data.instituteIdCardPath).toBe('pending-upload');
      expect(result.data.teamRole).toBe('MEMBER');
      expect(result.data.teamCode).toBe('GCX-ALPHA1');
      expect(result.data.teamName).toBeUndefined();
    });

    it('rejects genuinely invalid payload with missing required fields', () => {
      const invalidPayload = {
        name: 'Jane Doe',
        teamRole: 'LEADER'
      };
      const result = registrationSchema.safeParse(invalidPayload);
      expect(result.success).toBe(false);
    });
  });

  it('should reject client-provided supabaseUserId in request body via strict mode', () => {
    const payloadWithSpoofedId = {
      ...validPayload,
      supabaseUserId: 'spoofed-user-uuid'
    };
    const result = registrationSchema.safeParse(payloadWithSpoofedId);
    expect(result.success).toBe(false);
  });

  it('should accept valid LEADER registration payload with teamName', () => {
    const leaderPayload = {
      ...validPayload,
      teamRole: 'LEADER',
      teamName: 'Code Warriors'
    };
    const result = registrationSchema.safeParse(leaderPayload);
    expect(result.success).toBe(true);
    expect(result.data.teamRole).toBe('LEADER');
    expect(result.data.teamName).toBe('Code Warriors');
  });

  it('should accept valid MEMBER registration payload with teamCode and normalize uppercase', () => {
    const memberPayload = {
      ...validPayload,
      teamRole: 'MEMBER',
      teamCode: 'gcx-7f29kq'
    };
    const result = registrationSchema.safeParse(memberPayload);
    expect(result.success).toBe(true);
    expect(result.data.teamRole).toBe('MEMBER');
    expect(result.data.teamCode).toBe('GCX-7F29KQ');
  });

  it('should fail when teamRole is LEADER but teamName is missing or empty', () => {
    const invalidLeader = {
      ...validPayload,
      teamRole: 'LEADER'
    };
    const result = registrationSchema.safeParse(invalidLeader);
    expect(result.success).toBe(false);
    expect(result.error.issues.some((i) => i.path.includes('teamName'))).toBe(true);
  });

  it('should fail when teamRole is LEADER but teamCode is supplied', () => {
    const invalidLeader = {
      ...validPayload,
      teamRole: 'LEADER',
      teamName: 'Innovators',
      teamCode: 'GCX-7F29KQ'
    };
    const result = registrationSchema.safeParse(invalidLeader);
    expect(result.success).toBe(false);
    expect(result.error.issues.some((i) => i.path.includes('teamCode'))).toBe(true);
  });

  it('should fail when teamRole is MEMBER but teamCode is missing or empty', () => {
    const invalidMember = {
      ...validPayload,
      teamRole: 'MEMBER'
    };
    const result = registrationSchema.safeParse(invalidMember);
    expect(result.success).toBe(false);
    expect(result.error.issues.some((i) => i.path.includes('teamCode'))).toBe(true);
  });

  it('should fail when teamRole is MEMBER but teamName is supplied', () => {
    const invalidMember = {
      ...validPayload,
      teamRole: 'MEMBER',
      teamCode: 'GCX-7F29KQ',
      teamName: 'Hackers'
    };
    const result = registrationSchema.safeParse(invalidMember);
    expect(result.success).toBe(false);
    expect(result.error.issues.some((i) => i.path.includes('teamName'))).toBe(true);
  });

  it('should fail when teamName or teamCode is supplied without selecting a teamRole', () => {
    const withNameOnly = {
      ...validPayload,
      teamName: 'Lone Wolves'
    };
    expect(registrationSchema.safeParse(withNameOnly).success).toBe(false);

    const withCodeOnly = {
      ...validPayload,
      teamCode: 'GCX-7F29KQ'
    };
    expect(registrationSchema.safeParse(withCodeOnly).success).toBe(false);
  });
});

describe('POST /api/v1/registration API', () => {
  beforeEach(() => {
    jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
      data: { user: mockAuthUser },
      error: null
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should return 401 if unauthenticated', async () => {
    jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'No auth' }
    });

    const res = await request(app)
      .post('/api/v1/registration')
      .send(validPayload);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('should return 400 if required fields are missing', async () => {
    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation failed');
    expect(Array.isArray(res.body.errors)).toBe(true);
    expect(res.body.errors.length).toBeGreaterThan(0);
  });

  it('should return 400 if client attempts to send supabaseUserId in body', async () => {
    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send({ ...validPayload, supabaseUserId: 'hacker-supplied-uuid' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('should return 400 for invalid email format', async () => {
    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send({ ...validPayload, email: 'bad-email' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.errors.some((e) => e.field === 'email')).toBe(true);
  });

  it('should return 400 for invalid mobile number format', async () => {
    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send({ ...validPayload, mobileNumber: 'invalid-phone' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.errors.some((e) => e.field === 'mobileNumber')).toBe(true);
  });

  it('should return 201 with registrationId on successful authenticated registration', async () => {
    jest.spyOn(registrationService, 'createRegistration').mockResolvedValueOnce({
      id: 'reg-uuid-12345',
      supabaseUserId: mockAuthUser.id,
      name: validPayload.name,
      email: validPayload.email
    });

    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send(validPayload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('Registration successful');
    expect(res.body.data).toEqual({
      registrationId: 'reg-uuid-12345'
    });
    // Ensure sensitive internal fields are not leaked in response
    expect(res.body.data.instituteIdCard).toBeUndefined();
    expect(res.body.data.instituteIdCardPath).toBeUndefined();
  });

  it('should return 409 Conflict when duplicate email error is thrown', async () => {
    jest.spyOn(registrationService, 'createRegistration').mockRejectedValueOnce(
      new registrationService.ConflictError('A registration with this email already exists')
    );

    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send(validPayload);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('A registration with this email already exists');
  });

  it('should return 409 Conflict when user already registered (supabaseUserId conflict)', async () => {
    jest.spyOn(registrationService, 'createRegistration').mockRejectedValueOnce(
      new registrationService.ConflictError('A registration already exists for this authenticated account')
    );

    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send(validPayload);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/already exists for this authenticated account/i);
  });

  it('should return 401 if authenticated email is missing from JWT token', async () => {
    jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValueOnce({
      data: { user: { id: 'user-123', email: null } },
      error: null
    });

    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send(validPayload);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Authenticated email address missing from token/i);
  });

  it('should return 400 if registration email does not match authenticated token email', async () => {
    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send({ ...validPayload, email: 'different.person@example.com' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Registration email does not match authenticated email address/i);
  });

  it('should return 403 Forbidden if ID card path belongs to another user', async () => {
    const foreignPayload = {
      ...validPayload,
      instituteIdCardPath: 'student-id-cards/victim-user-999/victim_id.pdf'
    };

    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send(foreignPayload);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Unauthorized access to storage object/i);
  });

  it('should return 400 if email domain is not in ALLOWED_EMAIL_DOMAINS', async () => {
    const { env } = require('../src/config/env');
    const originalAllowed = env.ALLOWED_EMAIL_DOMAINS;
    env.ALLOWED_EMAIL_DOMAINS = ['gcet.ac.in'];

    try {
      const res = await request(app)
        .post('/api/v1/registration')
        .set('Authorization', 'Bearer mock-valid-token')
        .send(validPayload); // email is john.doe@example.com

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Email domain '@example.com' is not allowed/i);
    } finally {
      env.ALLOWED_EMAIL_DOMAINS = originalAllowed;
    }
  });

  it('should return 201 and create team atomically when registering as LEADER', async () => {
    const leaderPayload = {
      ...validPayload,
      teamRole: 'LEADER',
      teamName: 'Code Warriors'
    };

    jest.spyOn(registrationService, 'createRegistration').mockResolvedValueOnce({
      id: 'reg-leader-123',
      name: leaderPayload.name,
      email: leaderPayload.email,
      team: {
        id: 'team-uuid-1',
        name: 'Code Warriors',
        code: 'GCX-7F29KQ',
        role: 'LEADER'
      }
    });

    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send(leaderPayload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.registrationId).toBe('reg-leader-123');
    expect(res.body.data.team).toBeDefined();
    expect(res.body.data.team.name).toBe('Code Warriors');
    expect(res.body.data.team.code).toBe('GCX-7F29KQ');
    expect(res.body.data.team.role).toBe('LEADER');
  });

  it('should return 201 and join team atomically when registering as MEMBER', async () => {
    const memberPayload = {
      ...validPayload,
      teamRole: 'MEMBER',
      teamCode: 'GCX-7F29KQ'
    };

    jest.spyOn(registrationService, 'createRegistration').mockResolvedValueOnce({
      id: 'reg-member-456',
      name: memberPayload.name,
      email: memberPayload.email,
      team: {
        id: 'team-uuid-1',
        name: 'Code Warriors',
        code: 'GCX-7F29KQ',
        role: 'MEMBER'
      }
    });

    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send(memberPayload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.registrationId).toBe('reg-member-456');
    expect(res.body.data.team).toBeDefined();
    expect(res.body.data.team.code).toBe('GCX-7F29KQ');
    expect(res.body.data.team.role).toBe('MEMBER');
  });

  it('should return 404 if member registration targets a non-existent teamCode', async () => {
    const memberPayload = {
      ...validPayload,
      teamRole: 'MEMBER',
      teamCode: 'GCX-999999'
    };

    jest.spyOn(registrationService, 'createRegistration').mockRejectedValueOnce(
      new registrationService.NotFoundError('Team not found with the provided code')
    );

    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send(memberPayload);

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/not found/i);
  });

  it('should return 409 if member registration targets a full team (6 members)', async () => {
    const memberPayload = {
      ...validPayload,
      teamRole: 'MEMBER',
      teamCode: 'GCX-FULL01'
    };

    jest.spyOn(registrationService, 'createRegistration').mockRejectedValueOnce(
      new registrationService.ConflictError('Team has reached maximum capacity of 6 members')
    );

    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send(memberPayload);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/maximum capacity/i);
  });

  it('should trigger storage orphan cleanup if registration fails', async () => {
    const storageRemoveMock = jest.fn().mockResolvedValue({ data: null, error: null });
    jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue({
      remove: storageRemoveMock
    });

    jest.spyOn(registrationService, 'createRegistration').mockRejectedValueOnce(
      new registrationService.ConflictError('A registration with this email already exists')
    );

    const res = await request(app)
      .post('/api/v1/registration')
      .set('Authorization', 'Bearer mock-valid-token')
      .send(validPayload);

    expect(res.status).toBe(409);
    expect(storageRemoveMock).toHaveBeenCalled();
  });
});

describe('createRegistration Service P2002 Error Handling', () => {
  const { prisma } = require('../src/config/db');

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should map P2002 supabaseUserId constraint error to ConflictError', async () => {
    const p2002Error = new Error('Unique constraint failed');
    p2002Error.code = 'P2002';
    p2002Error.meta = { target: ['supabaseUserId'] };
    jest.spyOn(prisma.registration, 'create').mockRejectedValueOnce(p2002Error);

    await expect(
      registrationService.createRegistration(validPayload, 'user-123')
    ).rejects.toThrow('A registration already exists for this authenticated account');
  });

  it('should map P2002 email constraint error to ConflictError', async () => {
    const p2002Error = new Error('Unique constraint failed');
    p2002Error.code = 'P2002';
    p2002Error.meta = { target: ['email'] };
    jest.spyOn(prisma.registration, 'create').mockRejectedValueOnce(p2002Error);

    await expect(
      registrationService.createRegistration(validPayload, 'user-123')
    ).rejects.toThrow('A registration with this email already exists');
  });

  it('should map P2002 enrollmentNumber constraint error to ConflictError', async () => {
    const p2002Error = new Error('Unique constraint failed');
    p2002Error.code = 'P2002';
    p2002Error.meta = { target: ['enrollmentNumber'] };
    jest.spyOn(prisma.registration, 'create').mockRejectedValueOnce(p2002Error);

    await expect(
      registrationService.createRegistration(validPayload, 'user-123')
    ).rejects.toThrow('A registration with this enrollment number already exists');
  });

  it('should map P2002 mobileNumber constraint error to ConflictError', async () => {
    const p2002Error = new Error('Unique constraint failed');
    p2002Error.code = 'P2002';
    p2002Error.meta = { target: ['mobileNumber'] };
    jest.spyOn(prisma.registration, 'create').mockRejectedValueOnce(p2002Error);

    await expect(
      registrationService.createRegistration(validPayload, 'user-123')
    ).rejects.toThrow('A registration with this mobile number already exists');
  });

  it('should rethrow unexpected database errors', async () => {
    const dbError = new Error('Connection lost');
    jest.spyOn(prisma.registration, 'create').mockRejectedValueOnce(dbError);

    await expect(
      registrationService.createRegistration(validPayload, 'user-123')
    ).rejects.toThrow('Connection lost');
  });
});

describe('GET /api/v1/registration/me API', () => {
  beforeEach(() => {
    jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
      data: { user: mockAuthUser },
      error: null
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should reject unauthenticated requests with 401', async () => {
    jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'No auth' }
    });

    const res = await request(app).get('/api/v1/registration/me');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('should return 200 with data: null if the user is not registered', async () => {
    jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(null);

    const res = await request(app)
      .get('/api/v1/registration/me')
      .set('Authorization', 'Bearer valid-test-token');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toBeNull();
    expect(res.body.message).toBe('No registration record found for this account');
  });

  it('should return 200 with sanitized registration data if registered', async () => {
    const mockRegistration = {
      id: 'reg-abc-123',
      supabaseUserId: 'user-123',
      name: 'John Doe',
      email: 'john.doe@example.com',
      mobileNumber: '+919876543210',
      college: 'GCET',
      branch: 'CSE',
      university: 'GTU',
      state: 'Gujarat',
      city: 'Anand',
      enrollmentNumber: 'GCET2026CS001',
      instituteIdCardPath: 'student-id-cards/user-123/id.pdf',
      createdAt: '2026-09-20T00:00:00Z',
      updatedAt: '2026-09-20T00:00:00Z'
    };

    jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(mockRegistration);

    const res = await request(app)
      .get('/api/v1/registration/me')
      .set('Authorization', 'Bearer valid-test-token');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.id).toBe('reg-abc-123');
    expect(res.body.data.email).toBe('john.doe@example.com');
    expect(res.body.data.hasIdCard).toBe(true);
    expect(res.body.data.enrollmentNumber).toBe('GCET2026CS001');
  });

  it('GET /api/v1/registration returns 200 with sanitized registration data if registered', async () => {
    const mockRegistration = {
      id: 'reg-abc-123',
      supabaseUserId: 'user-123',
      name: 'John Doe',
      email: 'john.doe@example.com',
      mobileNumber: '+919876543210',
      college: 'GCET',
      branch: 'CSE',
      university: 'GTU',
      state: 'Gujarat',
      city: 'Anand',
      enrollmentNumber: 'GCET2026CS001',
      instituteIdCardPath: 'student-id-cards/user-123/id.pdf',
      createdAt: '2026-09-20T00:00:00Z',
      updatedAt: '2026-09-20T00:00:00Z'
    };

    jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(mockRegistration);

    const res = await request(app)
      .get('/api/v1/registration')
      .set('Authorization', 'Bearer valid-test-token');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.id).toBe('reg-abc-123');
    expect(res.body.data.email).toBe('john.doe@example.com');
    expect(res.body.data.enrollmentNumber).toBe('GCET2026CS001');
  });
});

