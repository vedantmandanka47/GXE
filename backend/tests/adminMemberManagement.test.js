const request = require('supertest');
const app = require('../src/app');
const { prisma } = require('../src/config/db');
const { supabaseAdmin } = require('../src/config/supabase');
const userService = require('../src/modules/users/user.service');
const adminService = require('../src/modules/admin/admin.service');

describe('Admin & SuperAdmin Member & Team Management Features', () => {
  const memberUser = {
    id: 'sb-user-member-1',
    email: 'student@gcet.ac.in'
  };

  const adminUser = {
    id: 'sb-user-admin-1',
    email: 'admin@gcet.ac.in'
  };

  const superAdminUser = {
    id: 'sb-user-super-1',
    email: 'superadmin@gcet.ac.in'
  };

  const mockAppMember = {
    id: 'app-user-member-1',
    supabaseUserId: memberUser.id,
    email: memberUser.email,
    role: 'USER'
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
  // 1. TEAM LEADER MEMBER REMOVAL RESTRICTION FOR NON-ADMIN USERS
  // ============================================================================
  describe('Team Leader Member Removal Restriction for Candidates', () => {
    it('returns 403 Forbidden when candidate team leader attempts to remove a member', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: memberUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppMember);

      const res = await request(app)
        .delete('/api/v1/teams/team-1/members/mem-1')
        .set('Authorization', 'Bearer member-token');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/locked|administrator/i);
    });
  });

  // ============================================================================
  // 2. MEMBER SEARCH ENDPOINT (/api/v1/admin/members/search)
  // ============================================================================
  describe('GET /api/v1/admin/members/search', () => {
    it('returns 403 Forbidden for non-admin user', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: memberUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppMember);

      const res = await request(app)
        .get('/api/v1/admin/members/search?q=john')
        .set('Authorization', 'Bearer member-token');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it.each([
      [adminUser, mockAppAdmin, '', 1],
      [superAdminUser, mockAppSuperAdmin, '&query=&status=ALL', 4]
    ])('lists registered members without a search for %j', async (user, actor, filter, page) => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({ data: { user }, error: null });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(actor);
      const find = jest.spyOn(prisma.registration, 'findMany').mockResolvedValue([{ id: 'reg-1', name: 'Test member' }]);
      const count = jest.spyOn(prisma.registration, 'count').mockResolvedValue(31);
      jest.spyOn(prisma, '$transaction').mockImplementation(queries => Promise.all(queries));

      const res = await request(app).get('/api/v1/admin/members/search?page=' + page + filter)
        .set('Authorization', 'Bearer test').expect(200);
      expect(find).toHaveBeenCalledWith(expect.objectContaining({
        where: {}, take: 10, skip: (page - 1) * 10, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }]
      }));
      expect(count).toHaveBeenCalledWith({ where: {} });
      expect(res.body.pagination).toEqual({ page, pageSize: 10, total: 31 });
      expect(res.body.data[0].registrationId).toBe('reg-1');
    });

    it('rejects invalid member page numbers', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({ data: { user: adminUser }, error: null });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);
      await request(app).get('/api/v1/admin/members/search?page=0')
        .set('Authorization', 'Bearer test').expect(400);
    });

    it('returns candidate search results for ADMIN', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const mockSearchResults = [
        {
          id: 'reg-1',
          name: 'John Doe',
          email: 'john@gcet.ac.in',
          enrollmentNo: '20261001',
          branch: 'Computer Engineering',
          college: 'GCET',
          teamMembership: {
            id: 'mem-1',
            role: 'LEADER',
            team: { id: 'team-1', name: 'Team Alpha', code: 'GCX-ALPHA1' }
          }
        }
      ];

      jest.spyOn(adminService, 'searchMembers').mockResolvedValue(mockSearchResults);

      const res = await request(app)
        .get('/api/v1/admin/members/search?q=john')
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].name).toBe('John Doe');
      expect(adminService.searchMembers).toHaveBeenCalledWith('john', 'ALL', expect.anything());
    });
  });

  // ============================================================================
  // 3. DESTINATION TEAM SEARCH ENDPOINT (/api/v1/admin/teams/search)
  // ============================================================================
  describe('GET /api/v1/admin/teams/search', () => {
    it('returns 403 Forbidden for non-admin user', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: memberUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppMember);

      const res = await request(app)
        .get('/api/v1/admin/teams/search?q=beta')
        .set('Authorization', 'Bearer member-token');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('returns destination team search results for ADMIN with capacity details', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const mockTeams = [
        {
          id: 'team-2',
          name: 'Team Beta',
          code: 'GCX-BETA01',
          membersCount: 4,
          isFull: false
        }
      ];

      jest.spyOn(adminService, 'searchDestinationTeams').mockResolvedValue(mockTeams);

      const res = await request(app)
        .get('/api/v1/admin/teams/search?q=beta')
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].code).toBe('GCX-BETA01');
      expect(adminService.searchDestinationTeams).toHaveBeenCalledWith('beta', expect.anything());
    });
  });

  // ============================================================================
  // 4. TEAM REJECTION & ATTRIBUTION ENDPOINT (/api/v1/admin/teams/:id/reject)
  // ============================================================================
  describe('POST /api/v1/admin/teams/:id/reject', () => {
    it('returns 400 if rejection reason is missing or empty', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const res = await request(app)
        .post('/api/v1/admin/teams/team-1/reject')
        .set('Authorization', 'Bearer admin-token')
        .send({ reason: '   ' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/reason is required/i);
    });

    it('successfully rejects team and records admin attribution for ADMIN', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const mockUpdatedTeam = {
        id: 'team-1',
        name: 'Team Alpha',
        isSelectedForFinal: false,
        rejectionReason: 'Does not meet technical requirements',
        rejectedByAdminId: mockAppAdmin.id,
        rejectedAt: new Date().toISOString()
      };

      jest.spyOn(adminService, 'rejectTeamFinal').mockResolvedValue(mockUpdatedTeam);

      const res = await request(app)
        .post('/api/v1/admin/teams/team-1/reject')
        .set('Authorization', 'Bearer admin-token')
        .send({ reason: 'Does not meet technical requirements' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.isSelectedForFinal).toBe(false);
      expect(adminService.rejectTeamFinal).toHaveBeenCalledWith(
        'team-1',
        'Does not meet technical requirements',
        expect.objectContaining({ id: mockAppAdmin.id })
      );
    });
  });

  // ============================================================================
  // 5. MEMBER REMOVAL & LEADER REASSIGNMENT BY ADMIN (/api/v1/admin/teams/remove-member)
  // ============================================================================
  describe('POST /api/v1/admin/teams/remove-member', () => {
    it('returns 403 Forbidden for non-admin caller', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: memberUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppMember);

      const res = await request(app)
        .post('/api/v1/admin/teams/remove-member')
        .set('Authorization', 'Bearer member-token')
        .send({ memberId: 'reg-1' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('returns 400 if memberId parameter is missing', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const res = await request(app)
        .post('/api/v1/admin/teams/remove-member')
        .set('Authorization', 'Bearer admin-token')
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('successfully removes normal member from team when called by ADMIN', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const mockResult = {
        success: true,
        removedMember: { id: 'reg-1', name: 'Jane Smith', email: 'jane@gcet.ac.in' },
        previousTeam: { id: 'team-1', name: 'Team Alpha' }
      };

      jest.spyOn(adminService, 'removeTeamMember').mockResolvedValue(mockResult);

      const res = await request(app)
        .post('/api/v1/admin/teams/remove-member')
        .set('Authorization', 'Bearer admin-token')
        .send({ memberId: 'reg-1' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(adminService.removeTeamMember).toHaveBeenCalledWith(
        expect.objectContaining({
          memberId: 'reg-1',
          actorAppUser: expect.objectContaining({ id: mockAppAdmin.id })
        })
      );
    });

    it('successfully removes team leader when replacementLeaderId is provided', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const mockResult = {
        success: true,
        newLeader: { registrationId: 'reg-2', name: 'Bob Smith' },
        member: { registrationId: 'reg-1', name: 'Leader Alice' },
        removedFromTeam: { id: 'team-1', name: 'Team Alpha', code: 'GCX-ALPHA1' }
      };

      jest.spyOn(adminService, 'removeTeamMember').mockResolvedValue(mockResult);

      const res = await request(app)
        .post('/api/v1/admin/teams/remove-member')
        .set('Authorization', 'Bearer admin-token')
        .send({
          memberId: 'reg-1',
          replacementLeaderId: 'reg-2',
          reason: 'Leader transition'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(adminService.removeTeamMember).toHaveBeenCalledWith(
        expect.objectContaining({
          memberId: 'reg-1',
          replacementLeaderId: 'reg-2',
          actorAppUser: expect.objectContaining({ id: mockAppAdmin.id })
        })
      );
    });
  });

  // ============================================================================
  // 6. STANDALONE LEADER REASSIGNMENT ENDPOINT (/api/v1/admin/teams/:teamId/reassign-leader)
  // ============================================================================
  describe('POST /api/v1/admin/teams/:teamId/reassign-leader', () => {
    it('returns 403 Forbidden for non-admin caller', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: memberUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppMember);

      const res = await request(app)
        .post('/api/v1/admin/teams/team-1/reassign-leader')
        .set('Authorization', 'Bearer member-token')
        .send({ newLeaderId: 'reg-2' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('successfully reassigns team leader for ADMIN', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const mockResult = {
        success: true,
        teamId: 'team-1',
        newLeader: { registrationId: 'reg-2', name: 'Bob Smith', email: 'bob@gcet.ac.in' }
      };

      jest.spyOn(adminService, 'reassignTeamLeader').mockResolvedValue(mockResult);

      const res = await request(app)
        .post('/api/v1/admin/teams/team-1/reassign-leader')
        .set('Authorization', 'Bearer admin-token')
        .send({ newLeaderId: 'reg-2' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(adminService.reassignTeamLeader).toHaveBeenCalledWith(
        expect.objectContaining({
          teamId: 'team-1',
          newLeaderId: 'reg-2',
          actorAppUser: expect.objectContaining({ id: mockAppAdmin.id })
        })
      );
    });
  });

  // ============================================================================
  // 7. MEMBER MOVE BY ADMIN (/api/v1/admin/teams/move-member)
  // ============================================================================
  describe('POST /api/v1/admin/teams/move-member', () => {
    it('returns 400 if missing memberId or targetTeamCode', async () => {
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
    });

    it('successfully moves member to target team when called by ADMIN', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const mockResult = {
        success: true,
        movedMember: { id: 'reg-1', name: 'Jane Smith' },
        previousTeam: { id: 'team-1', name: 'Team Alpha' },
        destinationTeam: { id: 'team-2', name: 'Team Beta', code: 'GCX-BETA01' }
      };

      jest.spyOn(adminService, 'moveTeamMember').mockResolvedValue(mockResult);

      const res = await request(app)
        .post('/api/v1/admin/teams/move-member')
        .set('Authorization', 'Bearer admin-token')
        .send({ memberId: 'reg-1', targetTeamCode: 'GCX-BETA01' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(adminService.moveTeamMember).toHaveBeenCalledWith(
        expect.objectContaining({
          memberId: 'reg-1',
          targetTeamCode: 'GCX-BETA01',
          actorAppUser: expect.objectContaining({ id: mockAppAdmin.id })
        })
      );
    });

    it('successfully moves team leader when replacementLeaderId is provided', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const mockResult = {
        success: true,
        member: { registrationId: 'reg-leader', name: 'Leader User' },
        fromTeam: { id: 'team-1', name: 'Team Alpha', code: 'GCX-ALPHA1' },
        toTeam: { id: 'team-2', name: 'Team Beta', code: 'GCX-BETA01', assignedRole: 'MEMBER' }
      };

      jest.spyOn(adminService, 'moveTeamMember').mockResolvedValue(mockResult);

      const res = await request(app)
        .post('/api/v1/admin/teams/move-member')
        .set('Authorization', 'Bearer admin-token')
        .send({
          memberId: 'reg-leader',
          targetTeamCode: 'GCX-BETA01',
          replacementLeaderId: 'reg-replacement'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(adminService.moveTeamMember).toHaveBeenCalledWith(
        expect.objectContaining({
          memberId: 'reg-leader',
          targetTeamCode: 'GCX-BETA01',
          replacementLeaderId: 'reg-replacement',
          actorAppUser: expect.objectContaining({ id: mockAppAdmin.id })
        })
      );
    });

    it('successfully assigns an unassigned candidate to an existing team', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
        data: { user: adminUser },
        error: null
      });
      jest.spyOn(userService, 'getOrCreateAppUser').mockResolvedValue(mockAppAdmin);

      const mockResult = {
        success: true,
        member: { registrationId: 'reg-unassigned', name: 'Unassigned User' },
        fromTeam: null,
        toTeam: { id: 'team-2', name: 'Team Beta', code: 'GCX-BETA01', assignedRole: 'MEMBER' }
      };

      jest.spyOn(adminService, 'moveTeamMember').mockResolvedValue(mockResult);

      const res = await request(app)
        .post('/api/v1/admin/teams/move-member')
        .set('Authorization', 'Bearer admin-token')
        .send({
          memberId: 'reg-unassigned',
          targetTeamCode: 'GCX-BETA01'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(adminService.moveTeamMember).toHaveBeenCalledWith(
        expect.objectContaining({
          memberId: 'reg-unassigned',
          targetTeamCode: 'GCX-BETA01',
          actorAppUser: expect.objectContaining({ id: mockAppAdmin.id })
        })
      );
    });
  });
});
