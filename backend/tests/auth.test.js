const request = require('supertest');
const express = require('express');
const { authenticate } = require('../src/middlewares/auth.middleware');
const { supabaseAdmin } = require('../src/config/supabase');

describe('Supabase Authentication Middleware', () => {
  let testApp;

  beforeEach(() => {
    testApp = express();
    testApp.use(express.json());
    testApp.get('/test-protected', authenticate, (req, res) => {
      res.status(200).json({
        success: true,
        user: req.user
      });
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should return 401 if Authorization header is missing', async () => {
    const res = await request(testApp).get('/test-protected');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Missing Authorization header/i);
  });

  it('should return 401 if Authorization format is malformed (no Bearer)', async () => {
    const res = await request(testApp)
      .get('/test-protected')
      .set('Authorization', 'Basic my-token-123');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Invalid Authorization format/i);
  });

  it('should return 401 if token is empty', async () => {
    const res = await request(testApp)
      .get('/test-protected')
      .set('Authorization', 'Bearer ');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Invalid Authorization format/i);
  });

  it('should return 401 if Supabase returns an error or invalid token', async () => {
    jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'Invalid JWT signature' }
    });

    const res = await request(testApp)
      .get('/test-protected')
      .set('Authorization', 'Bearer invalid-expired-token');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Invalid or expired authentication token/i);
  });

  it('should attach authenticated user to req.user and call next for valid token', async () => {
    const mockSupabaseUser = {
      id: 'supabase-user-uuid-999',
      email: 'student@gcet.ac.in',
      phone: '+919876543210',
      user_metadata: { full_name: 'Test Student' }
    };

    jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValueOnce({
      data: { user: mockSupabaseUser },
      error: null
    });

    const res = await request(testApp)
      .get('/test-protected')
      .set('Authorization', 'Bearer valid-jwt-token');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.id).toBe('supabase-user-uuid-999');
    expect(res.body.user.email).toBe('student@gcet.ac.in');
  });
});
