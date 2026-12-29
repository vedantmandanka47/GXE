const request = require('supertest');
const app = require('../src/app');
const { supabaseAdmin } = require('../src/config/supabase');
const { prisma } = require('../src/config/db');
const userService = require('../src/modules/users/user.service');
const superadminService = require('../src/modules/superadmin/superadmin.service');
const adminService = require('../src/modules/admin/admin.service');
const registrationService = require('../src/modules/registration/registration.service');
const teamService = require('../src/modules/teams/team.service');
const storageService = require('../src/services/storage.service');

describe('Account Deletion, Email Blocking & Admin Team Removal', () => {
  const memberUser = {
    id: 'supabase-user-member-1',
    email: 'candidate@gcet.ac.in'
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
    role: 'USER',
    status: 'ACTIVE'
  };

  const mockAppAdmin = {
    id: 'app-user-admin-1',
    supabaseUserId: adminUser.id,
    email: adminUser.email,
    role: 'ADMIN',
    status: 'ACTIVE'
  };

  const mockAppSuperAdmin = {
    id: 'app-user-super-1',
    supabaseUserId: superAdminUser.id,
    email: superAdminUser.email,
    role: 'SUPER_ADMIN',
    status: 'ACTIVE'
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // ============================================================================
  // 1. SUPERADMIN ACCOUNT DELETION TESTS
  // ============================================================================
  describe('SuperAdmin Account Deletion (DELETE /api/v1/superadmin/users/:userId)', () => {
    it('SUPER_ADMIN can permanently delete a member account', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: superAdminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppSuperAdmin);

      const mockDeleteResult = {
        deletedUserId: 'target-user-1',
        email: 'victim@gcet.ac.in',
        normalizedEmail: 'victim@gcet.ac.in',
        supabaseUserId: 'sub-victim-1',
        tombstoneId: 'tombstone-1',
        authDeleted: true,
        storagePurged: true,
        auditLogId: 'audit-1'
      };

      jest.spyOn(superadminService, 'deleteUserAccount').mockResolvedValue(mockDeleteResult);

      const res = await request(app)
        .delete('/api/v1/superadmin/users/target-user-1')
        .set('Authorization', 'Bearer superadmin-jwt')
        .send({
          confirmEmail: 'victim@gcet.ac.in',
          reason: 'Violated code of conduct'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toMatch(/permanently deleted/i);
      expect(res.body.data.tombstoneId).toBe('tombstone-1');
    });

    it('ADMIN cannot delete accounts (receives 403 Forbidden)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const res = await request(app)
        .delete('/api/v1/superadmin/users/target-user-1')
        .set('Authorization', 'Bearer admin-jwt')
        .send({ confirmEmail: 'victim@gcet.ac.in' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('NORMAL USER cannot delete accounts (receives 403 Forbidden)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: memberUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppMember);

      const res = await request(app)
        .delete('/api/v1/superadmin/users/target-user-1')
        .set('Authorization', 'Bearer member-jwt')
        .send({ confirmEmail: 'victim@gcet.ac.in' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('SUPER_ADMIN cannot delete their own account (receives 400 Bad Request)', async () => {
      jest.spyOn(prisma.appUser, 'findFirst').mockResolvedValue(mockAppSuperAdmin);
      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue(null);

      await expect(
        superadminService.deleteUserAccount(
          mockAppSuperAdmin.id,
          { confirmEmail: mockAppSuperAdmin.email },
          mockAppSuperAdmin
        )
      ).rejects.toThrow(/You cannot delete your own SUPER_ADMIN account/i);
    });

    it('SUPER_ADMIN cannot delete another SUPER_ADMIN (receives 403 Forbidden)', async () => {
      const otherSuperAdmin = {
        id: 'app-user-super-2',
        supabaseUserId: 'sub-super-2',
        email: 'otheradmin@gcet.ac.in',
        role: 'SUPER_ADMIN'
      };

      jest.spyOn(prisma.appUser, 'findFirst').mockResolvedValue(otherSuperAdmin);
      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue(null);

      await expect(
        superadminService.deleteUserAccount(
          otherSuperAdmin.id,
          { confirmEmail: otherSuperAdmin.email },
          mockAppSuperAdmin
        )
      ).rejects.toThrow(/Forbidden: Cannot delete a SUPER_ADMIN account/i);
    });

    it('fails if confirmation email does not match normalized email', async () => {
      const targetUser = {
        id: 'target-1',
        supabaseUserId: 'sub-target-1',
        email: 'student@gcet.ac.in',
        role: 'USER'
      };

      jest.spyOn(prisma.appUser, 'findFirst').mockResolvedValue(targetUser);
      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue(null);

      await expect(
        superadminService.deleteUserAccount(
          targetUser.id,
          { confirmEmail: 'wrong-email@gcet.ac.in' },
          mockAppSuperAdmin
        )
      ).rejects.toThrow(/Confirmation email does not match/i);
    });
  });

  // ============================================================================
  // 2. EMAIL TOMBSTONE & REGISTRATION BLOCKING TESTS
  // ============================================================================
  describe('Email Blocking & Tombstone Protection', () => {
    it('isEmailBlocked normalizes email and detects tombstone record', async () => {
      jest.spyOn(prisma.deletedAccount, 'findUnique').mockImplementation(async ({ where }) => {
        if (where.normalizedEmail === 'blocked@gcet.ac.in') {
          return { id: 'tomb-1', normalizedEmail: 'blocked@gcet.ac.in' };
        }
        return null;
      });

      // Whitespace and uppercase variation
      expect(await registrationService.isEmailBlocked('  BLOCKED@GCET.AC.IN  ')).toBe(true);
      expect(await registrationService.isEmailBlocked('blocked@gcet.ac.in')).toBe(true);
      expect(await registrationService.isEmailBlocked('allowed@gcet.ac.in')).toBe(false);
    });

    it('POST /api/v1/registration/check-email returns 403 for blocked email', async () => {
      jest.spyOn(registrationService, 'isEmailBlocked').mockResolvedValue(true);

      const res = await request(app)
        .post('/api/v1/registration/check-email')
        .send({ email: 'blocked@gcet.ac.in' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Registration with this email address is not permitted.');
    });

    it('POST /api/v1/registration/check-email returns 200 for clean email', async () => {
      jest.spyOn(registrationService, 'isEmailBlocked').mockResolvedValue(false);

      const res = await request(app)
        .post('/api/v1/registration/check-email')
        .send({ email: 'fresh@gcet.ac.in' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toMatch(/eligible/i);
    });

    it('createRegistration rejects blocked email with 403 Forbidden', async () => {
      jest.spyOn(registrationService, 'isEmailBlocked').mockResolvedValue(true);

      await expect(
        registrationService.createRegistration(
          {
            name: 'John Doe',
            email: 'Blocked@gcet.ac.in',
            enrollmentNumber: 'GCET123456',
            mobileNumber: '9876543210',
            college: 'GCET',
            branch: 'CSE',
            university: 'GTU',
            state: 'Gujarat',
            city: 'Vallabh Vidyanagar',
            instituteIdCardPath: 'student-id-cards/test/card.jpg'
          },
          'sub-user-new'
        )
      ).rejects.toThrow('Registration with this email address is not permitted.');
    });

    it('handleRegister cleans up orphaned Supabase Auth user if blocked email attempts signup', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: memberUser },
        error: null
      });
      jest.spyOn(registrationService, 'isEmailBlocked').mockResolvedValue(true);
      const deleteUserSpy = jest.spyOn(supabaseAdmin.auth.admin, 'deleteUser').mockResolvedValue({ data: {}, error: null });

      const res = await request(app)
        .post('/api/v1/registration')
        .set('Authorization', 'Bearer valid-jwt')
        .send({
          name: 'Jane Doe',
          email: memberUser.email,
          enrollmentNumber: 'GCET999999',
          mobileNumber: '+919876543210',
          college: 'GCET',
          branch: 'IT',
          university: 'GTU',
          state: 'Gujarat',
          city: 'Anand',
          instituteIdCardPath: 'student-id-cards/test/card.jpg'
        });

      // Even if token email matches body, tombstone triggers 403 and auth cleanup
      expect(res.status).toBe(403);
      expect(res.body.message).toBe('Registration with this email address is not permitted.');
      expect(deleteUserSpy).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // 3. ADMIN REMOVE MEMBER FROM TEAM TESTS
  // ============================================================================
  describe('Admin Team Removal (POST /api/v1/admin/teams/remove-member)', () => {
    it('ADMIN can remove a member from their team (receives 200)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const mockRemovalResult = {
        success: true,
        storageMoved: true,
        newStoragePath: 'student-id-cards/unassigned/sub-mem/id-card.jpg',
        member: {
          registrationId: 'reg-member-1',
          name: 'Member Candidate',
          email: 'member@gcet.ac.in',
          verificationStatus: 'VERIFIED'
        },
        removedFromTeam: {
          id: 'team-1',
          name: 'Alpha Team',
          code: 'GCX-ALPHA1'
        },
        auditLogId: 'audit-rem-1'
      };

      jest.spyOn(adminService, 'removeTeamMember').mockResolvedValue(mockRemovalResult);

      const res = await request(app)
        .post('/api/v1/admin/teams/remove-member')
        .set('Authorization', 'Bearer admin-jwt')
        .send({
          memberId: 'reg-member-1',
          reason: 'Member requested transfer'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe('Member removed from team.');
      expect(res.body.data.member.verificationStatus).toBe('VERIFIED');
    });

    it('NORMAL USER cannot remove team members (receives 403 Forbidden)', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: memberUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppMember);

      const res = await request(app)
        .post('/api/v1/admin/teams/remove-member')
        .set('Authorization', 'Bearer member-jwt')
        .send({ memberId: 'reg-member-1' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('TEAM LEADER without ADMIN role cannot remove members via admin endpoint (receives 403 Forbidden)', async () => {
      const leaderAppUser = {
        id: 'app-user-leader-1',
        supabaseUserId: 'sub-leader-1',
        email: 'leader@gcet.ac.in',
        role: 'USER',
        status: 'ACTIVE'
      };

      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: { id: 'sub-leader-1', email: 'leader@gcet.ac.in' } },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(leaderAppUser);

      const res = await request(app)
        .post('/api/v1/admin/teams/remove-member')
        .set('Authorization', 'Bearer leader-jwt')
        .send({ memberId: 'reg-member-1' });

      expect(res.status).toBe(403);
    });

    it('adminService.removeTeamMember rejects removing a TEAM LEADER (leadership must be reassigned)', async () => {
      const leaderRegistration = {
        id: 'reg-leader-1',
        supabaseUserId: 'sub-leader-1',
        name: 'Leader User',
        email: 'leader@gcet.ac.in',
        teamMembership: {
          id: 'mem-1',
          role: 'LEADER',
          teamId: 'team-1',
          team: { id: 'team-1', name: 'Alpha', code: 'GCX-ALPHA1', leaderId: 'reg-leader-1' }
        }
      };

      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue(leaderRegistration);

      await expect(
        adminService.removeTeamMember({
          memberId: 'reg-leader-1',
          actorAppUser: mockAppAdmin
        })
      ).rejects.toThrow(/Team leaders must be reassigned before they can be removed/i);
    });

    it('adminService.removeTeamMember prevents ADMIN from removing a SUPER_ADMIN', async () => {
      const superAdminRegistration = {
        id: 'reg-super-1',
        supabaseUserId: superAdminUser.id,
        name: 'SuperAdmin User',
        email: superAdminUser.email,
        teamMembership: {
          id: 'mem-2',
          role: 'MEMBER',
          teamId: 'team-1',
          team: { id: 'team-1', name: 'Alpha', code: 'GCX-ALPHA1', leaderId: 'someone-else' }
        }
      };

      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue(superAdminRegistration);
      jest.spyOn(prisma.appUser, 'findUnique').mockResolvedValue(mockAppSuperAdmin);

      await expect(
        adminService.removeTeamMember({
          memberId: 'reg-super-1',
          actorAppUser: mockAppAdmin
        })
      ).rejects.toThrow(/Admins are not permitted to remove SuperAdmins from teams/i);
    });

    it('adminService.removeTeamMember relocates ID card to unassigned storage path', async () => {
      const normalRegistration = {
        id: 'reg-3',
        supabaseUserId: 'sub-3',
        name: 'Regular Candidate',
        email: 'regular@gcet.ac.in',
        verificationStatus: 'VERIFIED',
        instituteIdCardPath: 'student-id-cards/team-1/sub-3/card.jpg',
        teamMembership: {
          id: 'mem-3',
          role: 'MEMBER',
          teamId: 'team-1',
          team: { id: 'team-1', name: 'Alpha', code: 'GCX-ALPHA1', leaderId: 'leader-1' }
        }
      };

      jest.spyOn(prisma.registration, 'findFirst').mockResolvedValue(normalRegistration);
      jest.spyOn(prisma.appUser, 'findUnique').mockResolvedValue(null);
      const moveToUnassignedSpy = jest.spyOn(storageService, 'moveToUnassigned').mockResolvedValue({
        moved: true,
        currentKey: 'student-id-cards/team-1/sub-3/card.jpg',
        newKey: 'student-id-cards/unassigned/sub-3/card.jpg',
        newStoragePath: 'student-id-cards/unassigned/sub-3/card.jpg'
      });

      jest.spyOn(prisma, '$transaction').mockImplementation(async (callback) => {
        const tx = {
          $queryRaw: jest.fn().mockResolvedValue([{ id: 'team-1' }]),
          teamMember: { delete: jest.fn().mockResolvedValue({}) },
          registration: { update: jest.fn().mockResolvedValue({}) },
          systemAuditLog: { create: jest.fn().mockResolvedValue({ id: 'audit-log-1' }) }
        };
        return callback(tx);
      });

      const result = await adminService.removeTeamMember({
        memberId: 'reg-3',
        reason: 'Requested by member',
        actorAppUser: mockAppAdmin
      });

      expect(result.success).toBe(true);
      expect(result.storageMoved).toBe(true);
      expect(result.newStoragePath).toBe('student-id-cards/unassigned/sub-3/card.jpg');
      expect(moveToUnassignedSpy).toHaveBeenCalledWith({
        currentStoragePath: 'student-id-cards/team-1/sub-3/card.jpg',
        supabaseUserId: 'sub-3'
      });
    });
  });

  // ============================================================================
  // 4. UNASSIGNED MEMBER CANNOT SELF-JOIN TEAMS
  // ============================================================================
  describe('Unassigned Member Rejoin Prevention (Locked Membership Rule)', () => {
    it('candidate whose ID card is in unassigned folder cannot self-join another team (403 Forbidden)', async () => {
      const unassignedRegistration = {
        id: 'reg-unassigned-1',
        supabaseUserId: 'sub-unassigned-1',
        name: 'Removed Member',
        email: 'removed@gcet.ac.in',
        instituteIdCardPath: 'student-id-cards/unassigned/sub-unassigned-1/card.jpg'
      };

      jest.spyOn(prisma.registration, 'findUnique').mockResolvedValue(unassignedRegistration);
      jest.spyOn(prisma.teamMember, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.team, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.systemAuditLog, 'findFirst').mockResolvedValue(null);

      await expect(
        teamService.joinTeam('reg-unassigned-1', 'GCX-BETA01')
      ).rejects.toThrow('Team assignment is managed by an administrator.');
    });

    it('candidate with TEAM_MEMBER_REMOVED audit log cannot self-join another team (403 Forbidden)', async () => {
      const registration = {
        id: 'reg-removed-2',
        supabaseUserId: 'sub-removed-2',
        name: 'Audited Member',
        email: 'audited@gcet.ac.in',
        instituteIdCardPath: null
      };

      jest.spyOn(prisma.registration, 'findUnique').mockResolvedValue(registration);
      jest.spyOn(prisma.teamMember, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.team, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.systemAuditLog, 'findFirst').mockResolvedValue({
        id: 'audit-1',
        action: 'TEAM_MEMBER_REMOVED'
      });

      await expect(
        teamService.joinTeam('reg-removed-2', 'GCX-BETA01')
      ).rejects.toThrow('Team assignment is managed by an administrator.');
    });
  });
});
