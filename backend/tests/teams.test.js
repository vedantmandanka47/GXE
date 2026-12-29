const request = require('supertest');
const app = require('../src/app');
const { supabaseAdmin } = require('../src/config/supabase');
const registrationService = require('../src/modules/registration/registration.service');
const teamService = require('../src/modules/teams/team.service');
const { prisma } = require('../src/config/db');

describe('Teams Module Endpoints & Services', () => {
  const mockAuthUser = {
    id: 'supabase-user-uuid-team-leader',
    email: 'leader@gcet.ac.in',
    phone: '+919876543210'
  };

  const mockLeaderRegistration = {
    id: 'reg-leader-uuid-001',
    supabaseUserId: mockAuthUser.id,
    name: 'Team Leader User',
    email: 'leader@gcet.ac.in',
    college: 'GCET',
    branch: 'Computer Science'
  };

  const mockMemberAuthUser = {
    id: 'supabase-user-uuid-team-member',
    email: 'member@gcet.ac.in'
  };

  const mockMemberRegistration = {
    id: 'reg-member-uuid-002',
    supabaseUserId: mockMemberAuthUser.id,
    name: 'Team Member User',
    email: 'member@gcet.ac.in',
    college: 'GCET',
    branch: 'Information Technology'
  };

  beforeEach(() => {
    jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValue({
      data: { user: mockAuthUser },
      error: null
    });
    if (prisma.systemAuditLog) {
      jest.spyOn(prisma.systemAuditLog, 'findFirst').mockResolvedValue(null);
    }
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Team Code Generator Utility', () => {
    it('should generate codes matching format GCX-XXXXXX with unambiguous charset', () => {
      const code = teamService.generateTeamCode();
      expect(code).toMatch(/^GCX-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
    });

    it('should generate unique random codes on sequential calls', () => {
      const codes = new Set();
      for (let i = 0; i < 50; i++) {
        codes.add(teamService.generateTeamCode());
      }
      expect(codes.size).toBe(50);
    });
  });

  describe('POST /api/v1/teams - Team Creation', () => {
    it('should return 401 if request is unauthenticated', async () => {
      jest.spyOn(supabaseAdmin.auth, 'getUser').mockResolvedValueOnce({
        data: { user: null },
        error: { message: 'Missing token' }
      });

      const res = await request(app)
        .post('/api/v1/teams')
        .send({ name: 'Cyber Hackers' });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should return 403 if applicant has not completed registration', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(null);

      const res = await request(app)
        .post('/api/v1/teams')
        .set('Authorization', 'Bearer valid-jwt')
        .send({ name: 'Cyber Hackers' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/registration required/i);
    });

    it('should return 400 if team name is missing or invalid', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(mockLeaderRegistration);

      const res = await request(app)
        .post('/api/v1/teams')
        .set('Authorization', 'Bearer valid-jwt')
        .send({ name: '' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should return 201 and create team with generated code and LEADER role', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(mockLeaderRegistration);
      jest.spyOn(teamService, 'createTeam').mockResolvedValueOnce({
        id: 'team-uuid-123',
        name: 'Binary Beasts',
        code: 'GCX-7F29KQ',
        role: 'LEADER',
        createdAt: new Date().toISOString()
      });

      const res = await request(app)
        .post('/api/v1/teams')
        .set('Authorization', 'Bearer valid-jwt')
        .send({ name: 'Binary Beasts' });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Binary Beasts');
      expect(res.body.data.code).toBe('GCX-7F29KQ');
      expect(res.body.data.role).toBe('LEADER');
    });

    it('should return 409 Conflict if candidate already belongs to a team', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(mockLeaderRegistration);
      jest.spyOn(teamService, 'createTeam').mockRejectedValueOnce(
        new teamService.ConflictError('Candidate already belongs to a team')
      );

      const res = await request(app)
        .post('/api/v1/teams')
        .set('Authorization', 'Bearer valid-jwt')
        .send({ name: 'Binary Beasts' });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/already belongs to a team/i);
    });
  });

  describe('POST /api/v1/teams/join - Team Joining', () => {
    it('should return 400 if teamCode format is malformed', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(mockMemberRegistration);

      const res = await request(app)
        .post('/api/v1/teams/join')
        .set('Authorization', 'Bearer valid-jwt')
        .send({ teamCode: 'bad-code' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should return 404 if team code does not exist', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(mockMemberRegistration);
      jest.spyOn(teamService, 'joinTeam').mockRejectedValueOnce(
        new teamService.NotFoundError('Team not found with the provided code')
      );

      const res = await request(app)
        .post('/api/v1/teams/join')
        .set('Authorization', 'Bearer valid-jwt')
        .send({ teamCode: 'GCX-999999' });

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/not found/i);
    });

    it('should return 409 if candidate is already in a team (membership locked)', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(mockMemberRegistration);
      jest.spyOn(teamService, 'joinTeam').mockRejectedValueOnce(
        new teamService.ConflictError('Team membership is locked. Contact an administrator to change your team.')
      );

      const res = await request(app)
        .post('/api/v1/teams/join')
        .set('Authorization', 'Bearer valid-jwt')
        .send({ teamCode: 'GCX-7F29KQ' });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Team membership is locked. Contact an administrator to change your team.');
    });

    it('should return 409 if team is at maximum capacity (6 members)', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(mockMemberRegistration);
      jest.spyOn(teamService, 'joinTeam').mockRejectedValueOnce(
        new teamService.ConflictError('Team has reached maximum capacity of 6 members')
      );

      const res = await request(app)
        .post('/api/v1/teams/join')
        .set('Authorization', 'Bearer valid-jwt')
        .send({ teamCode: 'GCX-FULL01' });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/maximum capacity/i);
    });

    it('should return 200 and add candidate as MEMBER on valid code', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(mockMemberRegistration);
      jest.spyOn(teamService, 'joinTeam').mockResolvedValueOnce({
        teamId: 'team-uuid-123',
        teamName: 'Binary Beasts',
        teamCode: 'GCX-7F29KQ',
        role: 'MEMBER'
      });

      const res = await request(app)
        .post('/api/v1/teams/join')
        .set('Authorization', 'Bearer valid-jwt')
        .send({ teamCode: 'GCX-7F29KQ' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.role).toBe('MEMBER');
      expect(res.body.data.teamName).toBe('Binary Beasts');
    });
  });

  describe('GET /api/v1/teams/my-team - Active Team Retrieval', () => {
    it('should return 404 if caller is not in any team', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(mockMemberRegistration);
      jest.spyOn(teamService, 'getMyTeam').mockRejectedValueOnce(
        new teamService.NotFoundError('You are not currently a member of any team')
      );

      const res = await request(app)
        .get('/api/v1/teams/my-team')
        .set('Authorization', 'Bearer valid-jwt');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it('should return 200 with team code, leader and members without exposing ID card paths', async () => {
      jest.spyOn(registrationService, 'getRegistrationByUserId').mockResolvedValueOnce(mockLeaderRegistration);
      jest.spyOn(teamService, 'getMyTeam').mockResolvedValueOnce({
        id: 'team-uuid-123',
        name: 'Binary Beasts',
        code: 'GCX-7F29KQ',
        currentUserRole: 'LEADER',
        leader: {
          registrationId: mockLeaderRegistration.id,
          name: mockLeaderRegistration.name,
          email: mockLeaderRegistration.email
        },
        members: [
          {
            memberId: 'mem-1',
            registrationId: mockLeaderRegistration.id,
            name: mockLeaderRegistration.name,
            email: mockLeaderRegistration.email,
            role: 'LEADER'
          }
        ]
      });

      const res = await request(app)
        .get('/api/v1/teams/my-team')
        .set('Authorization', 'Bearer valid-jwt');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.code).toBe('GCX-7F29KQ');
      expect(res.body.data.currentUserRole).toBe('LEADER');
      expect(res.body.data.instituteIdCardPath).toBeUndefined();
    });
  });

  describe('DELETE /api/v1/teams/:teamId/members/:memberId - Locked Team Membership', () => {
    it('should return 403 Forbidden when any user or leader attempts to remove a member', async () => {
      const res = await request(app)
        .delete('/api/v1/teams/team-123/members/other-mem-99')
        .set('Authorization', 'Bearer valid-jwt');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Team membership is locked. Contact an administrator to change your team.');
    });
  });

  describe('POST /api/v1/teams/:teamId/leave - Locked Team Membership', () => {
    it('should return 403 Forbidden when any user attempts to leave a team', async () => {
      const res = await request(app)
        .post('/api/v1/teams/team-123/leave')
        .set('Authorization', 'Bearer valid-jwt');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Team membership is locked. Contact an administrator to change your team.');
    });
  });

  describe('Service Layer Concurrency & Transaction Integrity', () => {
    it('should throw ConflictError if member count is >= 6 during join transaction', async () => {
      const mockTx = {
        $queryRaw: jest.fn().mockResolvedValue([{ id: 'team-1', name: 'Alpha', leaderId: 'leader-1' }]),
        teamMember: {
          count: jest.fn().mockResolvedValue(6),
          create: jest.fn()
        },
        registration: {
          update: jest.fn()
        }
      };

      jest.spyOn(prisma.registration, 'findUnique').mockResolvedValueOnce({
        id: 'reg-new-member',
        supabaseUserId: 'user-new-member',
        instituteIdCardPath: null
      });
      jest.spyOn(prisma.teamMember, 'findUnique').mockResolvedValueOnce(null);
      jest.spyOn(prisma.team, 'findUnique').mockImplementation(async ({ where }) => {
        if (where.leaderId) return null;
        if (where.code) return { id: 'team-1', name: 'Alpha', code: 'GCX-FULL01', _count: { members: 5 } };
        return null;
      });
      jest.spyOn(prisma, '$transaction').mockImplementation(async (callback) => {
        return callback(mockTx);
      });

      await expect(
        teamService.joinTeam('reg-new-member', 'GCX-FULL01')
      ).rejects.toThrow('Team has reached maximum capacity of 6 members');

      expect(mockTx.teamMember.create).not.toHaveBeenCalled();
    });
  });

  describe('Storage Lifecycle & Compensation in Team Operations', () => {
    const mockStorage = {
      move: jest.fn()
    };

    beforeEach(() => {
      jest.spyOn(supabaseAdmin.storage, 'from').mockReturnValue(mockStorage);
      mockStorage.move.mockReset();
    });

    it('joinTeam should migrate ID card from Team A to Team B in Supabase Storage and update Registration', async () => {
      mockStorage.move.mockResolvedValueOnce({ data: { message: 'success' }, error: null });

      jest.spyOn(prisma.registration, 'findUnique').mockResolvedValueOnce({
        id: 'reg-member-1',
        supabaseUserId: 'user-uuid-1',
        instituteIdCardPath: 'student-id-cards/team-A-uuid/user-uuid-1/card.pdf'
      });
      jest.spyOn(prisma.teamMember, 'findUnique').mockResolvedValueOnce(null);
      jest.spyOn(prisma.team, 'findUnique').mockImplementation(async ({ where }) => {
        if (where.leaderId) return null;
        if (where.code) return { id: 'team-B-uuid', name: 'Beta', code: 'GCX-BETA01', _count: { members: 2 } };
        return null;
      });

      const mockTx = {
        $queryRaw: jest.fn().mockResolvedValue([{ id: 'team-B-uuid', name: 'Beta', leaderId: 'leader-b' }]),
        teamMember: {
          count: jest.fn().mockResolvedValue(2),
          create: jest.fn().mockResolvedValue({ id: 'mem-b-1', role: 'MEMBER', joinedAt: new Date() })
        },
        registration: {
          update: jest.fn().mockResolvedValue({})
        }
      };

      jest.spyOn(prisma, '$transaction').mockImplementation(async (cb) => cb(mockTx));

      const result = await teamService.joinTeam('reg-member-1', 'GCX-BETA01');

      expect(mockStorage.move).toHaveBeenCalledWith(
        'team-A-uuid/user-uuid-1/card.pdf',
        'team-B-uuid/user-uuid-1/card.pdf'
      );
      expect(mockTx.registration.update).toHaveBeenCalledWith({
        where: { id: 'reg-member-1' },
        data: { instituteIdCardPath: 'student-id-cards/team-B-uuid/user-uuid-1/card.pdf' }
      });
      expect(result.storagePath).toBe('student-id-cards/team-B-uuid/user-uuid-1/card.pdf');
    });

    it('joinTeam should abort and not create membership if storage move fails', async () => {
      mockStorage.move.mockResolvedValueOnce({ data: null, error: { message: 'Storage connection timeout' } });

      jest.spyOn(prisma.registration, 'findUnique').mockResolvedValueOnce({
        id: 'reg-member-1',
        supabaseUserId: 'user-uuid-1',
        instituteIdCardPath: 'student-id-cards/team-A-uuid/user-uuid-1/card.pdf'
      });
      jest.spyOn(prisma.teamMember, 'findUnique').mockResolvedValueOnce(null);
      jest.spyOn(prisma.team, 'findUnique').mockImplementation(async ({ where }) => {
        if (where.leaderId) return null;
        if (where.code) return { id: 'team-B-uuid', name: 'Beta', code: 'GCX-BETA01', _count: { members: 2 } };
        return null;
      });

      const txSpy = jest.spyOn(prisma, '$transaction');

      await expect(
        teamService.joinTeam('reg-member-1', 'GCX-BETA01')
      ).rejects.toThrow(/Failed to update ID card storage location/);

      expect(txSpy).not.toHaveBeenCalled();
    });

    it('joinTeam should roll back storage move if database transaction fails', async () => {
      // First move succeeds
      mockStorage.move.mockResolvedValueOnce({ data: { message: 'ok' }, error: null });
      // Rollback move succeeds
      mockStorage.move.mockResolvedValueOnce({ data: { message: 'rolled back' }, error: null });

      jest.spyOn(prisma.registration, 'findUnique').mockResolvedValueOnce({
        id: 'reg-member-1',
        supabaseUserId: 'user-uuid-1',
        instituteIdCardPath: 'student-id-cards/team-A-uuid/user-uuid-1/card.pdf'
      });
      jest.spyOn(prisma.teamMember, 'findUnique').mockResolvedValueOnce(null);
      jest.spyOn(prisma.team, 'findUnique').mockImplementation(async ({ where }) => {
        if (where.leaderId) return null;
        if (where.code) return { id: 'team-B-uuid', name: 'Beta', code: 'GCX-BETA01', _count: { members: 2 } };
        return null;
      });

      jest.spyOn(prisma, '$transaction').mockRejectedValueOnce(new Error('DB Constraint Violation'));

      await expect(
        teamService.joinTeam('reg-member-1', 'GCX-BETA01')
      ).rejects.toThrow('DB Constraint Violation');

      // Check both calls: move to B, then rollback move from B back to A
      expect(mockStorage.move).toHaveBeenCalledTimes(2);
      expect(mockStorage.move).toHaveBeenNthCalledWith(
        1,
        'team-A-uuid/user-uuid-1/card.pdf',
        'team-B-uuid/user-uuid-1/card.pdf'
      );
      expect(mockStorage.move).toHaveBeenNthCalledWith(
        2,
        'team-B-uuid/user-uuid-1/card.pdf',
        'team-A-uuid/user-uuid-1/card.pdf'
      );
    });

    it('leaveTeam should migrate member ID card to unassigned and update Registration', async () => {
      mockStorage.move.mockResolvedValueOnce({ data: { message: 'ok' }, error: null });

      jest.spyOn(prisma.teamMember, 'findFirst').mockResolvedValueOnce({
        id: 'mem-1',
        role: 'MEMBER',
        registrationId: 'reg-1',
        registration: {
          id: 'reg-1',
          supabaseUserId: 'user-1',
          instituteIdCardPath: 'student-id-cards/team-1/user-1/id.pdf'
        }
      });

      const mockTx = {
        teamMember: { delete: jest.fn().mockResolvedValue({}) },
        registration: { update: jest.fn().mockResolvedValue({}) }
      };
      jest.spyOn(prisma, '$transaction').mockImplementation(async (cb) => cb(mockTx));

      const res = await teamService.leaveTeam('team-1', 'reg-1');

      expect(res.success).toBe(true);
      expect(mockStorage.move).toHaveBeenCalledWith(
        'team-1/user-1/id.pdf',
        'unassigned/user-1/id.pdf'
      );
      expect(mockTx.teamMember.delete).toHaveBeenCalledWith({ where: { id: 'mem-1' } });
      expect(mockTx.registration.update).toHaveBeenCalledWith({
        where: { id: 'reg-1' },
        data: { instituteIdCardPath: 'student-id-cards/unassigned/user-1/id.pdf' }
      });
    });

    it('leaveTeam should roll back storage move if database transaction fails', async () => {
      mockStorage.move.mockResolvedValueOnce({ data: { message: 'ok' }, error: null });
      mockStorage.move.mockResolvedValueOnce({ data: { message: 'rollback ok' }, error: null });

      jest.spyOn(prisma.teamMember, 'findFirst').mockResolvedValueOnce({
        id: 'mem-1',
        role: 'MEMBER',
        registrationId: 'reg-1',
        registration: {
          id: 'reg-1',
          supabaseUserId: 'user-1',
          instituteIdCardPath: 'student-id-cards/team-1/user-1/id.pdf'
        }
      });

      jest.spyOn(prisma, '$transaction').mockRejectedValueOnce(new Error('Database lock error'));

      await expect(
        teamService.leaveTeam('team-1', 'reg-1')
      ).rejects.toThrow('Database lock error');

      expect(mockStorage.move).toHaveBeenCalledTimes(2);
      expect(mockStorage.move).toHaveBeenNthCalledWith(
        1,
        'team-1/user-1/id.pdf',
        'unassigned/user-1/id.pdf'
      );
      expect(mockStorage.move).toHaveBeenNthCalledWith(
        2,
        'unassigned/user-1/id.pdf',
        'team-1/user-1/id.pdf'
      );
    });

    it('removeMember should migrate removed member ID card to unassigned', async () => {
      mockStorage.move.mockResolvedValueOnce({ data: { message: 'ok' }, error: null });

      jest.spyOn(prisma.team, 'findUnique').mockResolvedValueOnce({
        id: 'team-1',
        leaderId: 'reg-leader'
      });

      jest.spyOn(prisma.teamMember, 'findFirst').mockResolvedValueOnce({
        id: 'mem-target',
        role: 'MEMBER',
        registrationId: 'reg-target',
        registration: {
          id: 'reg-target',
          supabaseUserId: 'user-target',
          instituteIdCardPath: 'student-id-cards/team-1/user-target/id.pdf'
        }
      });

      const mockTx = {
        teamMember: { delete: jest.fn().mockResolvedValue({}) },
        registration: { update: jest.fn().mockResolvedValue({}) }
      };
      jest.spyOn(prisma, '$transaction').mockImplementation(async (cb) => cb(mockTx));

      const res = await teamService.removeMember('team-1', 'mem-target', 'reg-leader');

      expect(res.success).toBe(true);
      expect(mockStorage.move).toHaveBeenCalledWith(
        'team-1/user-target/id.pdf',
        'unassigned/user-target/id.pdf'
      );
      expect(mockTx.teamMember.delete).toHaveBeenCalledWith({ where: { id: 'mem-target' } });
      expect(mockTx.registration.update).toHaveBeenCalledWith({
        where: { id: 'reg-target' },
        data: { instituteIdCardPath: 'student-id-cards/unassigned/user-target/id.pdf' }
      });
    });

    it('removeMember should roll back storage move if database transaction fails', async () => {
      mockStorage.move.mockResolvedValueOnce({ data: { message: 'ok' }, error: null });
      mockStorage.move.mockResolvedValueOnce({ data: { message: 'rollback ok' }, error: null });

      jest.spyOn(prisma.team, 'findUnique').mockResolvedValueOnce({
        id: 'team-1',
        leaderId: 'reg-leader'
      });

      jest.spyOn(prisma.teamMember, 'findFirst').mockResolvedValueOnce({
        id: 'mem-target',
        role: 'MEMBER',
        registrationId: 'reg-target',
        registration: {
          id: 'reg-target',
          supabaseUserId: 'user-target',
          instituteIdCardPath: 'student-id-cards/team-1/user-target/id.pdf'
        }
      });

      jest.spyOn(prisma, '$transaction').mockRejectedValueOnce(new Error('DB failure'));

      await expect(
        teamService.removeMember('team-1', 'mem-target', 'reg-leader')
      ).rejects.toThrow('DB failure');

      expect(mockStorage.move).toHaveBeenCalledTimes(2);
      expect(mockStorage.move).toHaveBeenNthCalledWith(
        1,
        'team-1/user-target/id.pdf',
        'unassigned/user-target/id.pdf'
      );
      expect(mockStorage.move).toHaveBeenNthCalledWith(
        2,
        'unassigned/user-target/id.pdf',
        'team-1/user-target/id.pdf'
      );
    });
  });
});
