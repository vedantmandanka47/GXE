/**
 * Route-resolution smoke tests.
 *
 * These assert the deployed route surface exists and is protected. They do not
 * touch the database: every request either returns before the controller
 * (404) or fails on the Supabase JWT round-trip (401/403).
 */

const request = require('supertest');
const app = require('../src/app');

describe('API route resolution', () => {
  describe('health', () => {
    it('GET /api/v1/health is reachable', async () => {
      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('GET /api/health is reachable', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
    });
  });

  describe('/api/v1/me', () => {
    it('is registered and rejects unauthenticated requests', async () => {
      const res = await request(app).get('/api/v1/me');
      expect(res.status).toBe(401);
    });
  });

  describe('/api/v1/registration', () => {
    it('GET is registered and rejects unauthenticated requests', async () => {
      const res = await request(app).get('/api/v1/registration');
      expect(res.status).toBe(401);
    });

    it('GET /registration with query params like ?path=registration rejects unauthenticated requests with 401 instead of 404', async () => {
      const res = await request(app).get('/api/v1/registration?path=registration');
      expect(res.status).toBe(401);
      expect(res.body.message).not.toMatch(/^Route not found/);
    });
    it('POST is registered and rejects unauthenticated requests', async () => {
      const res = await request(app).post('/api/v1/registration');
      expect(res.status).toBe(401);
    });

    it('GET /registration/me is registered and rejects unauthenticated requests', async () => {
      const res = await request(app).get('/api/v1/registration/me');
      expect(res.status).toBe(401);
    });
  });

  describe('/api/v1/teams', () => {
    it('GET /teams/my-team is registered and rejects unauthenticated requests', async () => {
      const res = await request(app).get('/api/v1/teams/my-team');
      expect(res.status).toBe(401);
    });
  });

  describe('unprefixed paths', () => {
    it('GET /me is a 404, which is why the base URL needs the /api/v1 prefix', async () => {
      const res = await request(app).get('/me');
      expect(res.status).toBe(404);
      expect(res.body.message).toMatch(/^Route not found/);
    });
  });
});

describe('registration schema: team role validation', () => {
  const { registrationSchema } = require('../src/modules/registration/registration.schema');

  const base = {
    name: 'Test Candidate',
    enrollmentNumber: '21BCS1234',
    mobileNumber: '+919876543210',
    email: 'test@example.com',
    college: 'GCET',
    branch: 'CSE',
    university: 'GTU',
    state: 'Gujarat',
    city: 'Anand',
    instituteIdCardPath: 'team/user/id.jpg'
  };

  it('accepts a LEADER with a team name and no team code', () => {
    const result = registrationSchema.safeParse({
      ...base,
      teamRole: 'LEADER',
      teamName: 'Alpha Squad'
    });
    expect(result.success).toBe(true);
  });

  it('rejects a LEADER who supplies a team code', () => {
    const result = registrationSchema.safeParse({
      ...base,
      teamRole: 'LEADER',
      teamName: 'Alpha Squad',
      teamCode: 'GCX-ABC123'
    });
    expect(result.success).toBe(false);
  });

  it('rejects a LEADER without a team name', () => {
    const result = registrationSchema.safeParse({ ...base, teamRole: 'LEADER' });
    expect(result.success).toBe(false);
  });

  it('requires a team code for a MEMBER', () => {
    const result = registrationSchema.safeParse({ ...base, teamRole: 'MEMBER' });
    expect(result.success).toBe(false);
  });
});
