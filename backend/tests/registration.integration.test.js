const request = require('supertest');
const app = require('../src/app');
const { prisma } = require('../src/config/db');
const { supabaseAdmin } = require('../src/config/supabase');

describe('PostgreSQL Live Integration & HTTP API - Student Registration', () => {
  jest.setTimeout(30000);

  const timestamp = Date.now();
  const testEnrollment1 = `INTEG_TEST_ENROLL_${timestamp}_1`;
  const testEnrollment2 = `INTEG_TEST_ENROLL_${timestamp}_2`;
  const testEmail1 = `integ_test_${timestamp}_1@example.com`;
  const testEmail2 = `integ_test_${timestamp}_2@example.com`;
  const testUserId1 = `supabase-user-${timestamp}-1`;
  const testUserId2 = `supabase-user-${timestamp}-2`;

  let createdRegistrationId = null;
  let dbAvailable = false;

  beforeAll(async () => {
    try {
      let connectErr = null;
      const connectPromise = prisma.$connect().catch((err) => {
        connectErr = err;
      });

      await Promise.race([
        connectPromise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('Connection timeout')), 4000))
      ]);

      if (connectErr) throw connectErr;
      dbAvailable = true;
    } catch (err) {
      console.warn('[Integration Test] Database not reachable. Skipping live persistence assertions.');
      dbAvailable = false;
    }
  }, 10000);

  afterAll(async () => {
    if (dbAvailable) {
      await prisma.registration.deleteMany({
        where: {
          enrollmentNumber: {
            startsWith: 'INTEG_TEST_ENROLL_'
          }
        }
      }).catch(() => {});
    }

    await prisma.$disconnect().catch(() => {});
  });

  describe('Service & Persistence Layer Integration', () => {
    const registrationService = require('../src/modules/registration/registration.service');

    it('1. should persist a student registration in real PostgreSQL', async () => {
      if (!dbAvailable) {
        console.warn('Skipping test 1: Database not available');
        return;
      }

      const payload = {
        name: 'Service Integration User',
        enrollmentNumber: testEnrollment1,
        mobileNumber: '+919876543210',
        email: testEmail1,
        college: 'G. H. Patel College of Engineering & Technology',
        branch: 'Computer Science and Engineering',
        university: 'Gujarat Technological University',
        state: 'Gujarat',
        city: 'Anand',
        instituteIdCardPath: 'student-id-cards/unassigned/test_user/test_id.pdf'
      };

      const result = await registrationService.createRegistration(payload, testUserId1);
      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.supabaseUserId).toBe(testUserId1);
      expect(result.email).toBe(testEmail1.toLowerCase());
      expect(result.enrollmentNumber).toBe(testEnrollment1);

      createdRegistrationId = result.id;
    });

    it('2. should retrieve and verify persisted fields directly from PostgreSQL', async () => {
      if (!dbAvailable || !createdRegistrationId) {
        console.warn('Skipping test 2: Database not available or record not created');
        return;
      }

      const record = await prisma.registration.findUnique({
        where: { id: createdRegistrationId }
      });

      expect(record).not.toBeNull();
      expect(record.id).toBe(createdRegistrationId);
      expect(record.supabaseUserId).toBe(testUserId1);
      expect(record.name).toBe('Service Integration User');
      expect(record.email).toBe(testEmail1.toLowerCase());
      expect(record.enrollmentNumber).toBe(testEnrollment1);
      expect(record.createdAt).toBeInstanceOf(Date);
    });
  });

  describe('HTTP API End-to-End Integration (POST /api/v1/registration)', () => {
    beforeEach(() => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: {
          user: {
            id: testUserId2,
            email: testEmail2,
            phone: '+919876543211',
            phone_confirmed_at: '2026-09-20T00:00:00Z'
          }
        },
        error: null
      });
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('1. should return 201 Created and persist record when sending valid payload via HTTP', async () => {
      if (!dbAvailable) {
        console.warn('Skipping HTTP test 1: Database not available');
        return;
      }

      const validPayload = {
        name: 'HTTP API Integration User',
        enrollmentNumber: testEnrollment2,
        mobileNumber: '+919876543211',
        email: testEmail2,
        college: 'G. H. Patel College of Engineering & Technology',
        branch: 'Information Technology',
        university: 'Gujarat Technological University',
        state: 'Gujarat',
        city: 'Anand',
        instituteIdCardPath: `student-id-cards/unassigned/${testUserId2}/http_test_id.pdf`
      };

      const res = await request(app)
        .post('/api/v1/registration')
        .set('Authorization', 'Bearer valid-integ-token')
        .send(validPayload);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe('Registration successful');
      expect(res.body.data).toBeDefined();
      expect(res.body.data.registrationId).toBeDefined();

      // Verify row exists in PostgreSQL
      const persisted = await prisma.registration.findUnique({
        where: { id: res.body.data.registrationId }
      });
      expect(persisted).not.toBeNull();
      expect(persisted.supabaseUserId).toBe(testUserId2);
      expect(persisted.email).toBe(testEmail2.toLowerCase());
      expect(persisted.enrollmentNumber).toBe(testEnrollment2);
    });

    it('2. should return 400 Bad Request when validation fails', async () => {
      const invalidPayload = {
        name: 'A', // Too short
        email: 'invalid-email',
        mobileNumber: '123'
      };

      const res = await request(app)
        .post('/api/v1/registration')
        .set('Authorization', 'Bearer valid-integ-token')
        .send(invalidPayload);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Validation failed');
      expect(Array.isArray(res.body.errors)).toBe(true);
      expect(res.body.errors.length).toBeGreaterThan(0);
    });

    it('3. should return 409 Conflict when attempting registration with duplicate email', async () => {
      if (!dbAvailable) {
        console.warn('Skipping duplicate email test: Database not available');
        return;
      }

      const dupUserId = `different-user-uuid-${Date.now()}`;
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValueOnce({
        data: {
          user: {
            id: dupUserId,
            email: testEmail1,
            phone: '+919876543212',
            phone_confirmed_at: '2026-09-20T00:00:00Z'
          }
        },
        error: null
      });

      const duplicateEmailPayload = {
        name: 'Duplicate Email User',
        enrollmentNumber: `INTEG_TEST_ENROLL_${timestamp}_DUP1`,
        mobileNumber: '+919876543212',
        email: testEmail1, // Already registered in test 1
        college: 'G. H. Patel College of Engineering & Technology',
        branch: 'Electronics Engineering',
        university: 'Gujarat Technological University',
        state: 'Gujarat',
        city: 'Anand',
        instituteIdCardPath: `student-id-cards/unassigned/${dupUserId}/dup_email.pdf`
      };

      const res = await request(app)
        .post('/api/v1/registration')
        .set('Authorization', 'Bearer valid-integ-token')
        .send(duplicateEmailPayload);

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/already exists/i);
    });

    it('4. should return 409 Conflict when attempting registration with duplicate enrollment number', async () => {
      if (!dbAvailable) {
        console.warn('Skipping duplicate enrollment test: Database not available');
        return;
      }

      const duplicateEnrollmentPayload = {
        name: 'Duplicate Enrollment User',
        enrollmentNumber: testEnrollment1, // Already registered in test 1
        mobileNumber: '+919876543211',
        email: testEmail2, // Matches testUserId2 from beforeEach
        college: 'G. H. Patel College of Engineering & Technology',
        branch: 'Electrical Engineering',
        university: 'Gujarat Technological University',
        state: 'Gujarat',
        city: 'Anand',
        instituteIdCardPath: `student-id-cards/unassigned/${testUserId2}/dup_enroll.pdf`
      };

      const res = await request(app)
        .post('/api/v1/registration')
        .set('Authorization', 'Bearer valid-integ-token')
        .send(duplicateEnrollmentPayload);

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/already exists/i);
    });
  });
});
