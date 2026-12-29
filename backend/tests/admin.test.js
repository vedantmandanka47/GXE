const request = require('supertest');
const app = require('../src/app');
const { supabaseAdmin } = require('../src/config/supabase');
const { prisma } = require('../src/config/db');
const userService = require('../src/modules/users/user.service');
const adminService = require('../src/modules/admin/admin.service');
const superadminService = require('../src/modules/superadmin/superadmin.service');
const storageService = require('../src/services/storage.service');

describe('Role-Based Administration & ID Verification System', () => {
  const memberUser = {
    id: 'supabase-user-member-1',
    email: 'student@gcet.ac.in'
  };

  const adminUser = {
    id: 'supabase-user-admin-1',
    email: 'admin@gcet.ac.in'
  };

  const superAdminUser = {
    id: 'supabase-user-super-1',
    email: 'superadmin@gcet.ac.in'
  };

  const mockAppMember = {
    id: 'app-user-member-1',
    supabaseUserId: memberUser.id,
    email: memberUser.email,
    role: 'MEMBER'
  };

  const mockAppAdmin = {
    id: 'app-user-admin-1',
    supabaseUserId: adminUser.id,
    email: adminUser.email,
    role: 'ADMIN'
  };

  const mockAppSuperAdmin = {
    id: 'app-user-super-1',
    supabaseUserId: superAdminUser.id,
    email: superAdminUser.email,
    role: 'SUPER_ADMIN'
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ============================================================================
  // 1. ROLE AUTHORIZATION TESTS
  // ============================================================================
  describe('Role Authorization Middleware', () => {
    it('MEMBER cannot access admin endpoint (receives 403)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: memberUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppMember);

      const res = await request(app)
        .get('/api/v1/admin/teams')
        .set('Authorization', 'Bearer member-token');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/forbidden|insufficient permissions/i);
    });

    it('ADMIN can access assigned teams endpoint (receives 200)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);
      jest.spyOn(adminService, 'getAssignedTeams').mockResolvedValue([
        { id: 'team-1', name: 'Team Alpha', code: 'GCX-ALPHA1', membersCount: 3 }
      ]);

      const res = await request(app)
        .get('/api/v1/admin/teams')
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
    });

    it('ADMIN can access team details without assignment restrictions (receives 200)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);
      jest.spyOn(adminService, 'getAssignedTeamDetails').mockResolvedValue({
        team: { id: 'any-team-id', name: 'Team Gamma', members: [] },
        auditLogs: []
      });

      const res = await request(app)
        .get('/api/v1/admin/teams/any-team-id')
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.team.id).toBe('any-team-id');
    });

    it('SUPER_ADMIN can access all teams (receives 200)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: superAdminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppSuperAdmin);
      jest.spyOn(superadminService, 'listAllTeams').mockResolvedValue([
        { id: 'team-1', name: 'Team 1' },
        { id: 'team-2', name: 'Team 2' }
      ]);

      const res = await request(app)
        .get('/api/v1/superadmin/teams')
        .set('Authorization', 'Bearer super-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(2);
    });

    it('ADMIN cannot access superadmin system audit logs (receives 403)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const res = await request(app)
        .get('/api/v1/superadmin/system-audit-logs')
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('SUPER_ADMIN can access superadmin system audit logs (receives 200)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: superAdminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppSuperAdmin);
      jest.spyOn(superadminService, 'getSystemAuditLogs').mockResolvedValue([]);

      const res = await request(app)
        .get('/api/v1/superadmin/system-audit-logs')
        .set('Authorization', 'Bearer super-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  // ============================================================================
  // 2. ID VERIFICATION & TEAM ELIGIBILITY TESTS
  // ============================================================================
  describe('ID Verification Logic & Virtual Round Eligibility', () => {
    it('rejection requires a non-empty reason (returns 400)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const res = await request(app)
        .post('/api/v1/admin/registrations/reg-1/reject')
        .set('Authorization', 'Bearer admin-token')
        .send({ reason: '' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/reason is required/i);
    });

    it('verifies a member: updates status, records verifiedBy and verifiedAt', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const verifiedAtDate = new Date();
      jest.spyOn(adminService, 'verifyRegistration').mockResolvedValue({
        registration: {
          id: 'reg-1',
          verificationStatus: 'VERIFIED',
          verifiedAt: verifiedAtDate,
          verifiedBy: adminUser.email,
          rejectionReason: null
        },
        teamStatus: {
          teamVerificationStatus: 'VERIFIED',
          eligibleForVirtualRound: true
        },
        auditLogId: 'audit-log-1'
      });

      const res = await request(app)
        .post('/api/v1/admin/registrations/reg-1/verify')
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.registration.verificationStatus).toBe('VERIFIED');
      expect(res.body.data.registration.verifiedBy).toBe(adminUser.email);
    });

    it('rejects a member: updates status and records rejectionReason', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      jest.spyOn(adminService, 'rejectRegistration').mockResolvedValue({
        registration: {
          id: 'reg-1',
          verificationStatus: 'REJECTED',
          verifiedAt: new Date(),
          verifiedBy: adminUser.email,
          rejectionReason: 'ID card image is blurry and unreadable.'
        },
        teamStatus: {
          teamVerificationStatus: 'REJECTED',
          eligibleForVirtualRound: false
        },
        auditLogId: 'audit-log-2'
      });

      const res = await request(app)
        .post('/api/v1/admin/registrations/reg-1/reject')
        .set('Authorization', 'Bearer admin-token')
        .send({ reason: 'ID card image is blurry and unreadable.' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.registration.verificationStatus).toBe('REJECTED');
      expect(res.body.data.registration.rejectionReason).toBe('ID card image is blurry and unreadable.');
      expect(res.body.data.teamStatus.eligibleForVirtualRound).toBe(false);
    });

    it('deriveTeamVerification: team is eligible only when ALL members are VERIFIED', () => {
      const allVerifiedTeam = {
        members: [
          { registration: { verificationStatus: 'VERIFIED' } },
          { registration: { verificationStatus: 'VERIFIED' } },
          { registration: { verificationStatus: 'VERIFIED' } }
        ]
      };
      const result = adminService.deriveTeamVerification(allVerifiedTeam);
      expect(result.teamVerificationStatus).toBe('VERIFIED');
      expect(result.eligibleForVirtualRound).toBe(true);
      expect(result.verifiedMemberCount).toBe(3);
    });

    it('deriveTeamVerification: team remains ineligible if even ONE member is PENDING', () => {
      const partiallyPendingTeam = {
        members: [
          { registration: { verificationStatus: 'VERIFIED' } },
          { registration: { verificationStatus: 'PENDING' } },
          { registration: { verificationStatus: 'VERIFIED' } }
        ]
      };
      const result = adminService.deriveTeamVerification(partiallyPendingTeam);
      expect(result.teamVerificationStatus).toBe('PENDING');
      expect(result.eligibleForVirtualRound).toBe(false);
      expect(result.pendingMemberCount).toBe(1);
    });

    it('deriveTeamVerification: team status is REJECTED if any member is REJECTED', () => {
      const rejectedMemberTeam = {
        members: [
          { registration: { verificationStatus: 'VERIFIED' } },
          { registration: { verificationStatus: 'REJECTED' } },
          { registration: { verificationStatus: 'VERIFIED' } }
        ]
      };
      const result = adminService.deriveTeamVerification(rejectedMemberTeam);
      expect(result.teamVerificationStatus).toBe('REJECTED');
      expect(result.eligibleForVirtualRound).toBe(false);
      expect(result.rejectedMemberCount).toBe(1);
    });
  });

  // ============================================================================
  // 3. UNIVERSAL TEAM ACCESS & PERMISSIONS (NO SQUAD ASSIGNMENTS)
  // ============================================================================
  describe('Universal Team Access & Role Hierarchy', () => {
    it('all ADMINs can view all teams without squad assignments', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);
      jest.spyOn(adminService, 'getAssignedTeams').mockResolvedValue([
        { id: 'team-1', name: 'Team Alpha', code: 'GCX-ALPHA1' },
        { id: 'team-2', name: 'Team Beta', code: 'GCX-BETA2' }
      ]);

      const res = await request(app)
        .get('/api/v1/admin/teams')
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(2);
    });

    it('ADMIN can view any team details without assignment restrictions', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);
      jest.spyOn(adminService, 'getAssignedTeamDetails').mockResolvedValue({
        team: { id: 'team-arbitrary', name: 'Arbitrary Team', members: [] },
        auditLogs: []
      });

      const res = await request(app)
        .get('/api/v1/admin/teams/team-arbitrary')
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.team.id).toBe('team-arbitrary');
    });

    it('ADMIN cannot update user roles (only SUPER_ADMIN can)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const res = await request(app)
        .patch(`/api/v1/superadmin/users/${mockAppMember.id}/role`)
        .set('Authorization', 'Bearer admin-token')
        .send({ role: 'SUPER_ADMIN' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });
  });

  // ============================================================================
  // 4. ID CARD ACCESS & SIGNED URL SECURITY
  // ============================================================================
  describe('ID Card Security & Signed URLs', () => {
    it('admin can access any team member ID card signed URL', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      jest.spyOn(adminService, 'getRegistrationIdCardSignedUrl').mockResolvedValue({
        signedUrl: 'https://supabase.co/storage/v1/object/sign/student-id-cards/team-1/user-1/id.pdf?token=abc',
        expiresIn: 900
      });

      const res = await request(app)
        .get('/api/v1/admin/registrations/reg-1/id-card')
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.signedUrl).toContain('sign');
      expect(res.body.data.expiresIn).toBe(900);
    });

    it('regular USER cannot access admin ID card endpoint (returns 403)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: memberUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppMember);

      const res = await request(app)
        .get('/api/v1/admin/registrations/reg-1/id-card')
        .set('Authorization', 'Bearer member-token');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/forbidden|insufficient permissions/i);
    });

    it('superadmin can access any valid registration ID card', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: superAdminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppSuperAdmin);

      jest.spyOn(adminService, 'getRegistrationIdCardSignedUrl').mockResolvedValue({
        signedUrl: 'https://supabase.co/storage/v1/object/sign/student-id-cards/any-team/any-user/id.pdf?token=xyz',
        expiresIn: 900
      });

      const res = await request(app)
        .get('/api/v1/admin/registrations/any-reg/id-card')
        .set('Authorization', 'Bearer super-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.signedUrl).toBeDefined();
    });
  });

  // ============================================================================
  // 5. AUDIT LOGGING TESTS
  // ============================================================================
  describe('Verification Audit Logging', () => {
    it('SUPER_ADMIN can read global audit logs', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: superAdminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppSuperAdmin);

      jest.spyOn(superadminService, 'getAuditLogs').mockResolvedValue([
        {
          id: 'log-1',
          action: 'VERIFIED',
          previousStatus: 'PENDING',
          newStatus: 'VERIFIED',
          adminUser: { id: 'admin-1', email: 'admin@gcet.ac.in' },
          team: { id: 'team-1', name: 'Alpha', code: 'GCX-001' },
          registration: { id: 'reg-1', name: 'John Doe', enrollmentNumber: '123' },
          createdAt: new Date()
        }
      ]);

      const res = await request(app)
        .get('/api/v1/superadmin/audit-logs')
        .set('Authorization', 'Bearer super-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].action).toBe('VERIFIED');
    });
  });

  // ============================================================================
  // 6. USER PROFILE & BOOTSTRAP (/api/v1/me)
  // ============================================================================
  describe('User Profile & Bootstrap Endpoint (/api/v1/me)', () => {
    it('returns authoritative role and user details for authenticated caller', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);
      jest.spyOn(userService, 'getCurrentUserProfile').mockResolvedValue({
        user: {
          id: mockAppAdmin.id,
          supabaseUserId: adminUser.id,
          email: adminUser.email,
          role: 'ADMIN',
          status: 'ACTIVE'
        },
        registration: null,
        team: null
      });

      const res = await request(app)
        .get('/api/v1/me')
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.role).toBe('ADMIN');
      expect(res.body.data.user.email).toBe(adminUser.email);
    });
  });

  // ============================================================================
  // 7. ADMIN ACCOUNT MANAGEMENT & STATUS ENFORCEMENT
  // ============================================================================
  describe('Admin Account Management & Status Enforcement', () => {
    it('deactivated admin cannot access admin endpoints (blocked with 403)', async () => {
      const disabledAdmin = {
        ...mockAppAdmin,
        status: 'DISABLED'
      };

      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(disabledAdmin);

      const res = await request(app)
        .get('/api/v1/admin/teams')
        .set('Authorization', 'Bearer disabled-admin-token');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/disabled|deactivated/i);
    });

    it('SUPER_ADMIN can create an ADMIN account', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: superAdminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppSuperAdmin);
      jest.spyOn(superadminService, 'createAdmin').mockResolvedValue({
        id: 'new-admin-1',
        email: 'newadmin@gcet.ac.in',
        role: 'ADMIN',
        status: 'ACTIVE'
      });

      const res = await request(app)
        .post('/api/v1/superadmin/admins')
        .set('Authorization', 'Bearer super-token')
        .send({ email: 'newadmin@gcet.ac.in', password: 'Password123!' });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.role).toBe('ADMIN');
    });

    it('ADMIN cannot create an ADMIN account (receives 403)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const res = await request(app)
        .post('/api/v1/superadmin/admins')
        .set('Authorization', 'Bearer admin-token')
        .send({ email: 'other@gcet.ac.in', password: 'Password123!' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('SUPER_ADMIN can update user status to DISABLED', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: superAdminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppSuperAdmin);
      jest.spyOn(superadminService, 'updateUserStatus').mockResolvedValue({
        id: mockAppAdmin.id,
        email: mockAppAdmin.email,
        role: 'ADMIN',
        status: 'DISABLED'
      });

      const res = await request(app)
        .patch(`/api/v1/superadmin/users/${mockAppAdmin.id}/status`)
        .set('Authorization', 'Bearer super-token')
        .send({ status: 'DISABLED' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('DISABLED');
    });

    it('SUPER_ADMIN can view system audit logs', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: superAdminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppSuperAdmin);
      jest.spyOn(superadminService, 'getSystemAuditLogs').mockResolvedValue([
        {
          id: 'sys-log-1',
          actorId: mockAppSuperAdmin.id,
          actorRole: 'SUPER_ADMIN',
          action: 'CREATE_ADMIN',
          targetType: 'APP_USER',
          targetId: 'new-admin-1',
          createdAt: new Date()
        }
      ]);

      const res = await request(app)
        .get('/api/v1/superadmin/system-audit-logs')
        .set('Authorization', 'Bearer super-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].action).toBe('CREATE_ADMIN');
    });
  });

  // ============================================================================
  // 8. ID CARD REUPLOAD LIFECYCLE & HUMAN-READABLE AUDIT LOGS
  // ============================================================================
  describe('ID Card Reupload Lifecycle & Human-Readable Audit Logs', () => {
    const registrationService = require('../src/modules/registration/registration.service');

    it('reuploadRegistrationIdCard resets verificationStatus to PENDING and clears rejectionReason', async () => {
      const mockTx = [
        {
          id: 'reg-1',
          verificationStatus: 'PENDING',
          rejectionReason: null,
          instituteIdCardPath: 'student-id-cards/team-1/user-1/new.jpg'
        },
        {
          id: 'sys-audit-1',
          action: 'REUPLOAD_ID_CARD',
          actorName: 'Student User',
          actorEmail: 'student@gcet.ac.in',
          targetName: 'Student User',
          targetEmail: 'student@gcet.ac.in'
        }
      ];

      jest.spyOn(prisma, '$transaction').mockResolvedValue(mockTx);

      const result = await registrationService.reuploadRegistrationIdCard(
        'reg-1',
        'student-id-cards/team-1/user-1/new.jpg',
        'user-uuid-1',
        'Student User',
        'student@gcet.ac.in'
      );

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(result[0].verificationStatus).toBe('PENDING');
      expect(result[0].rejectionReason).toBeNull();
      expect(result[1].action).toBe('REUPLOAD_ID_CARD');
      expect(result[1].actorName).toBe('Student User');
    });

    it('rejectRegistration records rejection reason and creates audit logs', async () => {
      const mockAdminAppUser = {
        id: 'admin-app-user-id',
        email: 'admin@gcet.ac.in',
        name: 'Admin Reviewer',
        role: 'ADMIN'
      };

      const mockRegistration = {
        id: 'reg-to-reject',
        name: 'Candidate One',
        email: 'candidate@gcet.ac.in',
        teamMembership: {
          team: {
            id: 'team-1',
            name: 'Team Alpha',
            code: 'GCX-ALPHA1'
          }
        }
      };

      jest.spyOn(prisma.registration, 'findUnique').mockResolvedValue(mockRegistration);
      jest.spyOn(prisma, '$transaction').mockResolvedValue([
        {
          id: 'reg-to-reject',
          verificationStatus: 'REJECTED',
          rejectionReason: 'ID card blurry',
          verifiedBy: mockAdminAppUser.email
        },
        {
          id: 'audit-log-1',
          action: 'REJECTED',
          reason: 'ID card blurry'
        },
        {
          id: 'sys-log-1',
          action: 'REJECTED_ID_CARD',
          actorName: 'Admin Reviewer',
          actorEmail: 'admin@gcet.ac.in',
          targetName: 'Candidate One',
          targetEmail: 'candidate@gcet.ac.in'
        }
      ]);
      jest.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        id: 'team-1',
        name: 'Team Alpha',
        code: 'GCX-ALPHA1',
        members: [
          {
            registration: {
              id: 'reg-to-reject',
              verificationStatus: 'REJECTED'
            }
          }
        ]
      });

      const result = await adminService.rejectRegistration(
        'reg-to-reject',
        'ID card blurry',
        mockAdminAppUser
      );

      expect(result.registration.verificationStatus).toBe('REJECTED');
      expect(result.registration.rejectionReason).toBe('ID card blurry');
      expect(result.teamStatus.teamVerificationStatus).toBe('REJECTED');
      expect(result.teamStatus.eligibleForVirtualRound).toBe(false);
    });
  });

  // ============================================================================
  // 6. LOCKED TEAM MEMBERSHIP & ADMIN/SUPER_ADMIN TEAM TRANSFER TESTS
  // ============================================================================
  describe('POST /api/v1/admin/teams/move-member - Admin Team Transfer', () => {
    it('MEMBER cannot call admin move-member endpoint (receives 403)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: memberUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppMember);

      const res = await request(app)
        .post('/api/v1/admin/teams/move-member')
        .set('Authorization', 'Bearer member-token')
        .send({ memberId: 'reg-1', targetTeamCode: 'GCX-BETA01' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/forbidden|insufficient permissions/i);
    });

    it('TEAM LEADER (without ADMIN role) cannot call move-member endpoint (receives 403)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: { id: 'leader-id', email: 'leader@gcet.ac.in' } },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue({
        id: 'app-leader',
        role: 'MEMBER'
      });

      const res = await request(app)
        .post('/api/v1/admin/teams/move-member')
        .set('Authorization', 'Bearer leader-token')
        .send({ memberId: 'reg-1', targetTeamCode: 'GCX-BETA01' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('ADMIN receives 400 if memberId or targetTeamCode is missing', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const res = await request(app)
        .post('/api/v1/admin/teams/move-member')
        .set('Authorization', 'Bearer admin-token')
        .send({ memberId: 'reg-1' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/memberId and targetTeamCode are required/i);
    });

    it('SUPER_ADMIN can execute move-member endpoint (receives 200 on success)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: superAdminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppSuperAdmin);
      jest.spyOn(adminService, 'moveTeamMember').mockResolvedValue({
        success: true,
        message: 'Successfully transferred Candidate to Target Team (GCX-TARGET).',
        member: { id: 'reg-1', name: 'Candidate', verificationStatus: 'VERIFIED' },
        sourceTeam: { id: 'team-a', name: 'Source Team', code: 'GCX-SOURCE' },
        targetTeam: { id: 'team-b', name: 'Target Team', code: 'GCX-TARGET' },
        storageMoved: true,
        newStoragePath: 'student-id-cards/team-b/user-1/card.pdf'
      });

      const res = await request(app)
        .post('/api/v1/admin/teams/move-member')
        .set('Authorization', 'Bearer superadmin-token')
        .send({ memberId: 'reg-1', targetTeamCode: 'GCX-TARGET' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.storageMoved).toBe(true);
      expect(res.body.data.member.verificationStatus).toBe('VERIFIED');
    });
  });

  describe('adminService.moveTeamMember Service Unit Tests', () => {
    const mockAdminUser = {
      id: 'app-user-admin-1',
      supabaseUserId: 'supabase-admin-uuid',
      name: 'Admin Reviewer',
      email: 'admin@gcet.ac.in',
      role: 'ADMIN'
    };

    it('throws NotFoundError if target member does not exist', async () => {
      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue(null);

      await expect(
        adminService.moveTeamMember({
          memberId: 'nonexistent-reg',
          targetTeamCode: 'GCX-BETA01',
          actorAppUser: mockAdminUser
        })
      ).rejects.toThrow('Target member registration not found.');
    });

    it('allows moving/assigning an unassigned candidate to a team (or throws if target team not found)', async () => {
      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue({
        id: 'reg-1',
        name: 'Solo User',
        email: 'solo@gcet.ac.in',
        teamMembership: null
      });
      jest.spyOn(prisma.team, 'findUnique').mockResolvedValue(null);

      await expect(
        adminService.moveTeamMember({
          memberId: 'reg-1',
          targetTeamCode: 'GCX-BETA01',
          actorAppUser: mockAdminUser
        })
      ).rejects.toThrow('Target team not found with the provided code.');
    });

    it('throws ConflictError (409) if member is a TEAM LEADER (leadership must be reassigned)', async () => {
      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue({
        id: 'reg-leader',
        name: 'Leader User',
        email: 'leader@gcet.ac.in',
        teamMembership: {
          id: 'mem-leader',
          role: 'LEADER',
          teamId: 'team-a',
          team: {
            id: 'team-a',
            name: 'Alpha Squad',
            code: 'GCX-ALPHA1',
            leaderId: 'reg-leader'
          }
        }
      });

      await expect(
        adminService.moveTeamMember({
          memberId: 'reg-leader',
          targetTeamCode: 'GCX-BETA01',
          actorAppUser: mockAdminUser
        })
      ).rejects.toThrow('Team leaders must be reassigned before they can be moved.');
    });

    it('throws NotFoundError if target team does not exist', async () => {
      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue({
        id: 'reg-1',
        name: 'Regular Member',
        email: 'member@gcet.ac.in',
        teamMembership: {
          id: 'mem-1',
          role: 'MEMBER',
          teamId: 'team-a',
          team: { id: 'team-a', name: 'Alpha Squad', code: 'GCX-ALPHA1', leaderId: 'leader-1' }
        }
      });
      jest.spyOn(prisma.team, 'findUnique').mockResolvedValue(null);

      await expect(
        adminService.moveTeamMember({
          memberId: 'reg-1',
          targetTeamCode: 'GCX-NOTFOUND',
          actorAppUser: mockAdminUser
        })
      ).rejects.toThrow('Target team not found with the provided code.');
    });

    it('throws BadRequestError if target team is the member current team', async () => {
      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue({
        id: 'reg-1',
        name: 'Regular Member',
        email: 'member@gcet.ac.in',
        teamMembership: {
          id: 'mem-1',
          role: 'MEMBER',
          teamId: 'team-a',
          team: { id: 'team-a', name: 'Alpha Squad', code: 'GCX-ALPHA1', leaderId: 'leader-1' }
        }
      });
      jest.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        id: 'team-a',
        name: 'Alpha Squad',
        code: 'GCX-ALPHA1',
        _count: { members: 3 }
      });

      await expect(
        adminService.moveTeamMember({
          memberId: 'reg-1',
          targetTeamCode: 'GCX-ALPHA1',
          actorAppUser: mockAdminUser
        })
      ).rejects.toThrow('Target team cannot be the same as the current team.');
    });

    it('throws ConflictError (409) if target team is already at max capacity (6 members)', async () => {
      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue({
        id: 'reg-1',
        name: 'Regular Member',
        email: 'member@gcet.ac.in',
        teamMembership: {
          id: 'mem-1',
          role: 'MEMBER',
          teamId: 'team-a',
          team: { id: 'team-a', name: 'Alpha Squad', code: 'GCX-ALPHA1', leaderId: 'leader-1' }
        }
      });
      jest.spyOn(prisma.team, 'findUnique').mockResolvedValue({
        id: 'team-b',
        name: 'Full Team',
        code: 'GCX-FULL01',
        _count: { members: 6 }
      });

      await expect(
        adminService.moveTeamMember({
          memberId: 'reg-1',
          targetTeamCode: 'GCX-FULL01',
          actorAppUser: mockAdminUser
        })
      ).rejects.toThrow('Target team is already at maximum capacity (6 members).');
    });

    it('successfully transfers member, moves private ID card, updates database atomically, and logs audit', async () => {
      const mockMemberReg = {
        id: 'reg-1',
        supabaseUserId: 'sb-user-1',
        name: 'John Doe',
        email: 'john@gcet.ac.in',
        verificationStatus: 'VERIFIED',
        instituteIdCardPath: 'student-id-cards/team-a/sb-user-1/id.pdf',
        teamMembership: {
          id: 'mem-1',
          role: 'MEMBER',
          teamId: 'team-a',
          team: { id: 'team-a', name: 'Alpha Squad', code: 'GCX-ALPHA1', leaderId: 'leader-1' }
        }
      };

      const mockTargetTeam = {
        id: 'team-b',
        name: 'Beta Squad',
        code: 'GCX-BETA01',
        _count: { members: 4 }
      };

      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue(mockMemberReg);
      jest.spyOn(prisma.team, 'findUnique').mockResolvedValue(mockTargetTeam);

      jest.spyOn(storageService, 'moveToTeam').mockResolvedValue({
        success: true,
        moved: true,
        newStoragePath: 'student-id-cards/team-b/sb-user-1/id.pdf',
        currentKey: 'team-a/sb-user-1/id.pdf',
        newKey: 'team-b/sb-user-1/id.pdf'
      });

      const mockTx = {
        $queryRaw: jest.fn()
          .mockResolvedValueOnce([{ id: 'team-b' }])
          .mockResolvedValueOnce([{ id: 'team-a' }])
          .mockResolvedValueOnce([{ id: 'mem-1', teamId: 'team-a', role: 'MEMBER' }]),
        teamMember: {
          count: jest.fn().mockResolvedValue(4),
          delete: jest.fn().mockResolvedValue({ id: 'mem-1' }),
          create: jest.fn().mockResolvedValue({
            id: 'mem-2',
            teamId: 'team-b',
            registrationId: 'reg-1',
            role: 'MEMBER'
          })
        },
        registration: {
          update: jest.fn().mockResolvedValue({})
        },
        systemAuditLog: {
          create: jest.fn().mockResolvedValue({ id: 'audit-log-123' })
        }
      };

      jest.spyOn(prisma, '$transaction').mockImplementation(async (cb) => cb(mockTx));

      const result = await adminService.moveTeamMember({
        memberId: 'reg-1',
        targetTeamCode: 'GCX-BETA01',
        actorAppUser: mockAdminUser
      });

      expect(result.success).toBe(true);
      expect(result.storageMoved).toBe(true);
      expect(result.newStoragePath).toBe('student-id-cards/team-b/sb-user-1/id.pdf');
      expect(storageService.moveToTeam).toHaveBeenCalledWith({
        currentStoragePath: 'student-id-cards/team-a/sb-user-1/id.pdf',
        teamId: 'team-b',
        supabaseUserId: 'sb-user-1'
      });
      expect(mockTx.teamMember.delete).toHaveBeenCalledWith({ where: { id: 'mem-1' } });
      expect(mockTx.teamMember.create).toHaveBeenCalledWith({
        data: {
          teamId: 'team-b',
          registrationId: 'reg-1',
          role: 'MEMBER'
        }
      });
      expect(mockTx.systemAuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'MOVE_TEAM_MEMBER',
            actorName: mockAdminUser.name,
            actorEmail: mockAdminUser.email,
            targetName: mockMemberReg.name,
            targetEmail: mockMemberReg.email
          })
        })
      );
    });

    it('rolls back storage move if database transaction fails', async () => {
      const mockMemberReg = {
        id: 'reg-1',
        supabaseUserId: 'sb-user-1',
        name: 'John Doe',
        email: 'john@gcet.ac.in',
        verificationStatus: 'VERIFIED',
        instituteIdCardPath: 'student-id-cards/team-a/sb-user-1/id.pdf',
        teamMembership: {
          id: 'mem-1',
          role: 'MEMBER',
          teamId: 'team-a',
          team: { id: 'team-a', name: 'Alpha Squad', code: 'GCX-ALPHA1', leaderId: 'leader-1' }
        }
      };

      const mockTargetTeam = {
        id: 'team-b',
        name: 'Beta Squad',
        code: 'GCX-BETA01',
        _count: { members: 2 }
      };

      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue(mockMemberReg);
      jest.spyOn(prisma.team, 'findUnique').mockResolvedValue(mockTargetTeam);

      jest.spyOn(storageService, 'moveToTeam').mockResolvedValue({
        success: true,
        moved: true,
        newStoragePath: 'student-id-cards/team-b/sb-user-1/id.pdf',
        currentKey: 'team-a/sb-user-1/id.pdf',
        newKey: 'team-b/sb-user-1/id.pdf'
      });
      jest.spyOn(storageService, 'rollbackMove').mockResolvedValue(true);

      jest.spyOn(prisma, '$transaction').mockRejectedValue(new Error('Transaction deadlock error'));

      await expect(
        adminService.moveTeamMember({
          memberId: 'reg-1',
          targetTeamCode: 'GCX-BETA01',
          actorAppUser: mockAdminUser
        })
      ).rejects.toThrow('Transaction deadlock error');

      expect(storageService.rollbackMove).toHaveBeenCalledWith({
        currentKey: 'team-a/sb-user-1/id.pdf',
        newKey: 'team-b/sb-user-1/id.pdf'
      });
    });

    it('successfully transfers member without ID card without calling storage move', async () => {
      const mockMemberReg = {
        id: 'reg-no-id',
        supabaseUserId: 'sb-user-2',
        name: 'Jane Smith',
        email: 'jane@gcet.ac.in',
        verificationStatus: 'PENDING',
        instituteIdCardPath: null,
        teamMembership: {
          id: 'mem-no-id',
          role: 'MEMBER',
          teamId: 'team-a',
          team: { id: 'team-a', name: 'Alpha Squad', code: 'GCX-ALPHA1', leaderId: 'leader-1' }
        }
      };

      const mockTargetTeam = {
        id: 'team-b',
        name: 'Beta Squad',
        code: 'GCX-BETA01',
        _count: { members: 3 }
      };

      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue(mockMemberReg);
      jest.spyOn(prisma.team, 'findUnique').mockResolvedValue(mockTargetTeam);

      const moveToTeamSpy = jest.spyOn(storageService, 'moveToTeam');

      const mockTx = {
        $queryRaw: jest.fn()
          .mockResolvedValueOnce([{ id: 'team-b' }])
          .mockResolvedValueOnce([{ id: 'team-a' }])
          .mockResolvedValueOnce([{ id: 'mem-no-id', teamId: 'team-a', role: 'MEMBER' }]),
        teamMember: {
          count: jest.fn().mockResolvedValue(3),
          delete: jest.fn().mockResolvedValue({ id: 'mem-no-id' }),
          create: jest.fn().mockResolvedValue({
            id: 'mem-created',
            teamId: 'team-b',
            registrationId: 'reg-no-id',
            role: 'MEMBER'
          })
        },
        registration: {
          update: jest.fn()
        },
        systemAuditLog: {
          create: jest.fn().mockResolvedValue({ id: 'audit-log-456' })
        }
      };

      jest.spyOn(prisma, '$transaction').mockImplementation(async (cb) => cb(mockTx));

      const result = await adminService.moveTeamMember({
        memberId: 'reg-no-id',
        targetTeamCode: 'GCX-BETA01',
        actorAppUser: mockAdminUser
      });

      expect(result.success).toBe(true);
      expect(result.storageMoved).toBe(false);
      expect(result.newStoragePath).toBeNull();
      expect(moveToTeamSpy).not.toHaveBeenCalled();
      expect(mockTx.teamMember.delete).toHaveBeenCalledWith({ where: { id: 'mem-no-id' } });
      expect(mockTx.teamMember.create).toHaveBeenCalledWith({
        data: {
          teamId: 'team-b',
          registrationId: 'reg-no-id',
          role: 'MEMBER'
        }
      });
    });
  });
});
