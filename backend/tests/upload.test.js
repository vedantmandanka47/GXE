const request = require('supertest');
const app = require('../src/app');
const { supabaseAdmin } = require('../src/config/supabase');
const registrationService = require('../src/modules/registration/registration.service');

describe('POST /api/v1/registration/upload & GET /api/v1/registration/id-card', () => {
  const mockUser = {
    id: 'user-uuid-111',
    email: 'test.user@gcet.ac.in'
  };

  const mockTeamId = 'team-uuid-888';

  const mockTeamInfo = {
    teamId: mockTeamId,
    team: { id: mockTeamId, name: 'Team Alpha', code: 'GCX-ALPHA1' },
    role: 'LEADER',
    registration: { id: 'reg-uuid-123', instituteIdCardPath: null }
  };

  beforeEach(() => {
    jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
      data: { user: mockUser },
      error: null
    });

    jest.spyOn(registrationService, 'getUserTeamInfo').mockResolvedValue(mockTeamInfo);
    jest.spyOn(registrationService, 'updateRegistrationIdCardPath').mockResolvedValue({});
    jest.spyOn(registrationService, 'reuploadRegistrationIdCard').mockResolvedValue({});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Authentication requirements', () => {
    it('1. should reject unauthenticated upload with 401', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValueOnce({
        data: { user: null },
        error: { message: 'Invalid token' }
      });

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .attach('idCard', Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'id.jpg');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Team resolution & Anti-spoofing security', () => {
    it('2 & 3. should upload file into path containing authoritative team UUID and user UUID', async () => {
      const validPngBuffer = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d
      ]);

      const storageMock = {
        upload: jest.fn().mockResolvedValue({ data: { path: 'uploaded-path' }, error: null })
      };
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .attach('idCard', validPngBuffer, 'student_id.png');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      // Path format: student-id-cards/{teamId}/{userId}/{uuid}.png
      expect(res.body.data.storagePath).toMatch(
        new RegExp(`^student-id-cards/${mockTeamId}/${mockUser.id}/[a-f0-9\\-]+\\.png$`)
      );
      expect(storageMock.upload).toHaveBeenCalledWith(
        expect.stringMatching(new RegExp(`^${mockTeamId}/${mockUser.id}/[a-f0-9\\-]+\\.png$`)),
        expect.any(Buffer),
        expect.objectContaining({ contentType: 'image/png', upsert: false })
      );
    });

    it('4. client cannot choose another team by sending a fake teamId', async () => {
      const validPngBuffer = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d
      ]);

      const storageMock = {
        upload: jest.fn().mockResolvedValue({ data: { path: 'uploaded-path' }, error: null })
      };
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .field('teamId', 'fake-spoofed-team-uuid-999')
        .attach('idCard', validPngBuffer, 'student_id.png');

      expect(res.status).toBe(200);
      // Storage path MUST use authoritative DB teamId (mockTeamId), NOT fake-spoofed-team-uuid-999
      expect(res.body.data.storagePath).not.toContain('fake-spoofed-team-uuid-999');
      expect(res.body.data.storagePath).toContain(mockTeamId);
      expect(res.body.data.storagePath).toContain(mockUser.id);
    });

    it('5. client cannot choose another team by sending a fake teamCode', async () => {
      const validPngBuffer = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d
      ]);

      const storageMock = {
        upload: jest.fn().mockResolvedValue({ data: { path: 'uploaded-path' }, error: null })
      };
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .field('teamCode', 'GCX-SPOOF9')
        .attach('idCard', validPngBuffer, 'student_id.png');

      expect(res.status).toBe(200);
      expect(res.body.data.storagePath).not.toContain('GCX-SPOOF9');
      expect(res.body.data.storagePath).toContain(mockTeamId);
      expect(res.body.data.storagePath).toContain(mockUser.id);
    });

    it('6. user without a team cannot upload to an arbitrary team', async () => {
      jest.spyOn(registrationService, 'getUserTeamInfo').mockResolvedValueOnce(null);

      const validPngBuffer = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d
      ]);

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .field('teamId', 'arbitrary-team-id')
        .attach('idCard', validPngBuffer, 'student_id.png');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/not associated with any team/i);
    });
  });

  describe('File validation (MIME, Magic Bytes, Size)', () => {
    it('7. should reject upload when no file is attached with 400', async () => {
      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/No file uploaded/i);
    });

    it('7b. should reject unsupported file extension (e.g. .exe / .txt) with 415', async () => {
      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .attach('idCard', Buffer.from('plain text content'), 'document.txt');

      expect(res.status).toBe(415);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Unsupported file type/i);
    });

    it('8. should reject file when magic bytes do not match reported MIME type with 415', async () => {
      const fakeJpgBuffer = Buffer.from('NOT A REAL JPEG HEADER');

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .attach('idCard', fakeJpgBuffer, 'fake.jpg');

      expect(res.status).toBe(415);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/does not match its reported format/i);
    });

    it('9. should reject file larger than 10 MB with 413', async () => {
      // 10 MB + 10 bytes
      const oversizedBuffer = Buffer.alloc(10 * 1024 * 1024 + 10);
      oversizedBuffer[0] = 0xff;
      oversizedBuffer[1] = 0xd8;
      oversizedBuffer[2] = 0xff;
      oversizedBuffer[3] = 0xe0;

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .attach('idCard', oversizedBuffer, 'oversized.jpg');

      expect(res.status).toBe(413);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Maximum allowed size is (5|10)MB/i);
    });

    it('10. should successfully upload valid JPEG with correct magic bytes (image/jpeg)', async () => {
      const validJpgBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

      const storageMock = {
        upload: jest.fn().mockResolvedValue({ data: { path: 'uploaded-path' }, error: null })
      };
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .attach('idCard', validJpgBuffer, 'student_id.jpg');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.storagePath).toMatch(
        new RegExp(`^student-id-cards/${mockTeamId}/${mockUser.id}/[a-f0-9\\-]+\\.jpg$`)
      );
    });

    it('10b. should successfully upload valid JPEG with mobile image/jpg MIME type', async () => {
      const validJpgBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

      const storageMock = {
        upload: jest.fn().mockResolvedValue({ data: { path: 'uploaded-path' }, error: null })
      };
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .attach('idCard', validJpgBuffer, { filename: 'mobile_id.jpg', contentType: 'image/jpg' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.storagePath).toMatch(
        new RegExp(`^student-id-cards/${mockTeamId}/${mockUser.id}/[a-f0-9\\-]+\\.jpg$`)
      );
    });

    it('10c. should successfully upload valid JPEG with mobile image/pjpeg MIME type', async () => {
      const validJpgBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

      const storageMock = {
        upload: jest.fn().mockResolvedValue({ data: { path: 'uploaded-path' }, error: null })
      };
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .attach('idCard', validJpgBuffer, { filename: 'mobile_pjpeg.jpg', contentType: 'image/pjpeg' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.storagePath).toMatch(
        new RegExp(`^student-id-cards/${mockTeamId}/${mockUser.id}/[a-f0-9\\-]+\\.jpg$`)
      );
    });

    it('11. should successfully upload valid PNG with correct magic bytes', async () => {
      const validPngBuffer = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d
      ]);

      const storageMock = {
        upload: jest.fn().mockResolvedValue({ data: { path: 'uploaded-path' }, error: null })
      };
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .attach('idCard', validPngBuffer, 'student_id.png');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.storagePath).toMatch(
        new RegExp(`^student-id-cards/${mockTeamId}/${mockUser.id}/[a-f0-9\\-]+\\.png$`)
      );
    });

    it('12. should successfully upload valid WebP with correct RIFF/WEBP magic bytes', async () => {
      // Real WebP header: 'RIFF' + 4 bytes file size + 'WEBP'
      const validWebpBuffer = Buffer.from([
        0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38
      ]);

      const storageMock = {
        upload: jest.fn().mockResolvedValue({ data: { path: 'uploaded-path' }, error: null })
      };
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .attach('idCard', validWebpBuffer, 'student_id.webp');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.storagePath).toMatch(
        new RegExp(`^student-id-cards/${mockTeamId}/${mockUser.id}/[a-f0-9\\-]+\\.webp$`)
      );
    });

    it('13. should successfully upload valid PDF with %PDF magic bytes', async () => {
      const validPdfBuffer = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);

      const storageMock = {
        upload: jest.fn().mockResolvedValue({ data: { path: 'uploaded-path' }, error: null })
      };
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      const res = await request(app)
        .post('/api/v1/registration/upload')
        .set('Authorization', 'Bearer mock-valid-token')
        .attach('idCard', validPdfBuffer, 'bonafide.pdf');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.storagePath).toMatch(
        new RegExp(`^student-id-cards/${mockTeamId}/${mockUser.id}/[a-f0-9\\-]+\\.pdf$`)
      );
    });
  });

  describe('GET /api/v1/registration/id-card signed URL generation', () => {
    it('14. should return short-lived signed URL for user own file in team-aware path', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce({
        id: 'reg-1',
        supabaseUserId: mockUser.id,
        instituteIdCardPath: `student-id-cards/${mockTeamId}/${mockUser.id}/file.jpg`
      });

      const storageMock = {
        createSignedUrl: jest.fn().mockResolvedValue({
          data: { signedUrl: 'https://supabase.co/storage/v1/object/sign/file.jpg?token=abc' },
          error: null
        })
      };
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      const res = await request(app)
        .get('/api/v1/registration/id-card')
        .set('Authorization', 'Bearer mock-valid-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.signedUrl).toContain('token=abc');
      expect(storageMock.createSignedUrl).toHaveBeenCalledWith(
        `${mockTeamId}/${mockUser.id}/file.jpg`,
        900
      );
    });

    it('14b. should support legacy storage path {userId}/{file} for backward compatibility', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce({
        id: 'reg-1',
        supabaseUserId: mockUser.id,
        instituteIdCardPath: `student-id-cards/${mockUser.id}/legacy_file.jpg`
      });

      const storageMock = {
        createSignedUrl: jest.fn().mockResolvedValue({
          data: { signedUrl: 'https://supabase.co/storage/v1/object/sign/legacy_file.jpg?token=legacy' },
          error: null
        })
      };
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      const res = await request(app)
        .get('/api/v1/registration/id-card')
        .set('Authorization', 'Bearer mock-valid-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.signedUrl).toContain('token=legacy');
      expect(storageMock.createSignedUrl).toHaveBeenCalledWith(
        `${mockUser.id}/legacy_file.jpg`,
        900
      );
    });

    it('14c. should support neutral unassigned storage path unassigned/{userId}/{file}', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce({
        id: 'reg-1',
        supabaseUserId: mockUser.id,
        instituteIdCardPath: `student-id-cards/unassigned/${mockUser.id}/unassigned_file.pdf`
      });

      const storageMock = {
        createSignedUrl: jest.fn().mockResolvedValue({
          data: { signedUrl: 'https://supabase.co/storage/v1/object/sign/unassigned_file.pdf?token=unassigned' },
          error: null
        })
      };
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      const res = await request(app)
        .get('/api/v1/registration/id-card')
        .set('Authorization', 'Bearer mock-valid-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.signedUrl).toContain('token=unassigned');
      expect(storageMock.createSignedUrl).toHaveBeenCalledWith(
        `unassigned/${mockUser.id}/unassigned_file.pdf`,
        900
      );
    });

    it('15. user cannot request another user ID-card path', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce({
        id: 'reg-1',
        supabaseUserId: mockUser.id,
        instituteIdCardPath: `student-id-cards/${mockTeamId}/other-user-uuid/id.jpg`
      });

      const res = await request(app)
        .get('/api/v1/registration/id-card')
        .set('Authorization', 'Bearer mock-valid-token');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Unauthorized access/i);
    });

    it('16. user cannot request another team ID-card path for another user', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce({
        id: 'reg-1',
        supabaseUserId: mockUser.id,
        instituteIdCardPath: 'student-id-cards/other-team-uuid/other-user-uuid/id.jpg'
      });

      const res = await request(app)
        .get('/api/v1/registration/id-card')
        .set('Authorization', 'Bearer mock-valid-token');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Unauthorized access/i);
    });

    it('17. bucket remains private and endpoint uses private storage bucket name', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce({
        id: 'reg-1',
        supabaseUserId: mockUser.id,
        instituteIdCardPath: `student-id-cards/${mockTeamId}/${mockUser.id}/id.png`
      });

      const storageMock = {
        createSignedUrl: jest.fn().mockResolvedValue({
          data: { signedUrl: 'https://supabase.co/signed' },
          error: null
        })
      };
      const fromSpy = jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(storageMock);

      await request(app)
        .get('/api/v1/registration/id-card')
        .set('Authorization', 'Bearer mock-valid-token');

      // Verify the private bucket 'student-id-cards' was targeted
      expect(fromSpy).toHaveBeenCalledWith('student-id-cards');
    });
  });
});
