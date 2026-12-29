/**
 * Evaluator Role & Assignment Unit Tests
 * Verifies role-to-round validation, duplicate protection, and assignment workflows.
 */

const { prisma } = require('../src/config/db');
const evaluatorService = require('../src/modules/evaluators/evaluator.service');

describe('Evaluator Assignment Service', () => {
  const adminActor = {
    id: 'admin-user-id',
    email: 'admin@gcet.ac.in',
    role: 'ADMIN'
  };

  const evaluatorL1 = {
    id: 'eval-l1-id',
    email: 'evaluator1@gcet.ac.in',
    role: 'EVALUATOR_L1',
    status: 'ACTIVE'
  };

  const evaluatorL2 = {
    id: 'eval-l2-id',
    email: 'evaluator2@gcet.ac.in',
    role: 'EVALUATOR_L2',
    status: 'ACTIVE'
  };

  const sampleTeam = {
    id: 'team-1',
    name: 'Byte Force',
    code: 'GCET-101'
  };

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.systemAuditLog.create = jest.fn().mockResolvedValue({ id: 'audit-log-1' });
    prisma.$transaction = jest.fn(async (ops) => Promise.all(ops));
  });

  test('Successfully assigns team to EVALUATOR_L1 for ROUND_1', async () => {
    prisma.appUser.findUnique = jest.fn().mockResolvedValue(evaluatorL1);
    prisma.team.findMany = jest.fn().mockResolvedValue([sampleTeam]);
    prisma.teamEvaluatorAssignment.upsert = jest.fn().mockResolvedValue({
      id: 'assign-1',
      teamId: sampleTeam.id,
      evaluatorId: evaluatorL1.id,
      round: 'ROUND_1'
    });

    const res = await evaluatorService.assignTeamsToEvaluator({
      evaluatorId: evaluatorL1.id,
      teamIds: [sampleTeam.id],
      round: 'ROUND_1',
      adminAppUser: adminActor
    });

    expect(res.success).toBe(true);
    expect(res.round).toBe('ROUND_1');
    expect(res.assignedCount).toBe(1);
    expect(prisma.systemAuditLog.create).toHaveBeenCalled();
  });

  test('Rejects assignment if EVALUATOR_L1 is assigned to ROUND_2 (Mismatched Round)', async () => {
    prisma.appUser.findUnique = jest.fn().mockResolvedValue(evaluatorL1);

    await expect(
      evaluatorService.assignTeamsToEvaluator({
        evaluatorId: evaluatorL1.id,
        teamIds: [sampleTeam.id],
        round: 'ROUND_2', // Mismatch!
        adminAppUser: adminActor
      })
    ).rejects.toThrow('Mismatched round. Role EVALUATOR_L1 can only be assigned to ROUND_1.');
  });

  test('Successfully assigns team to EVALUATOR_L2 for ROUND_2', async () => {
    prisma.appUser.findUnique = jest.fn().mockResolvedValue(evaluatorL2);
    prisma.team.findMany = jest.fn().mockResolvedValue([sampleTeam]);
    prisma.teamEvaluatorAssignment.upsert = jest.fn().mockResolvedValue({
      id: 'assign-2',
      teamId: sampleTeam.id,
      evaluatorId: evaluatorL2.id,
      round: 'ROUND_2'
    });

    const res = await evaluatorService.assignTeamsToEvaluator({
      evaluatorId: evaluatorL2.id,
      teamIds: [sampleTeam.id],
      round: 'ROUND_2',
      adminAppUser: adminActor
    });

    expect(res.success).toBe(true);
    expect(res.round).toBe('ROUND_2');
    expect(res.assignedCount).toBe(1);
  });

  test('Rejects assignment if EVALUATOR_L2 is assigned to ROUND_1 (Mismatched Round)', async () => {
    prisma.appUser.findUnique = jest.fn().mockResolvedValue(evaluatorL2);

    await expect(
      evaluatorService.assignTeamsToEvaluator({
        evaluatorId: evaluatorL2.id,
        teamIds: [sampleTeam.id],
        round: 'ROUND_1', // Mismatch!
        adminAppUser: adminActor
      })
    ).rejects.toThrow('Mismatched round. Role EVALUATOR_L2 can only be assigned to ROUND_2.');
  });

  test('Rejects assignment if target user has ordinary USER role', async () => {
    prisma.appUser.findUnique = jest.fn().mockResolvedValue({
      id: 'user-id',
      email: 'student@example.com',
      role: 'USER',
      status: 'ACTIVE'
    });

    await expect(
      evaluatorService.assignTeamsToEvaluator({
        evaluatorId: 'user-id',
        teamIds: [sampleTeam.id],
        adminAppUser: adminActor
      })
    ).rejects.toThrow(/not an evaluator/);
  });

  test('Rejects assignment if target evaluator is DISABLED', async () => {
    prisma.appUser.findUnique = jest.fn().mockResolvedValue({
      ...evaluatorL1,
      status: 'DISABLED'
    });

    await expect(
      evaluatorService.assignTeamsToEvaluator({
        evaluatorId: evaluatorL1.id,
        teamIds: [sampleTeam.id],
        adminAppUser: adminActor
      })
    ).rejects.toThrow('Cannot assign teams to an inactive/disabled evaluator.');
  });

  test('Successfully removes an evaluator assignment', async () => {
    prisma.teamEvaluatorAssignment.findUnique = jest.fn().mockResolvedValue({
      id: 'assign-1',
      teamId: 'team-1',
      evaluatorId: 'eval-1',
      round: 'ROUND_1',
      team: { name: 'Byte Force' },
      evaluator: { email: 'eval@gcet.ac.in' }
    });
    prisma.teamEvaluatorAssignment.delete = jest.fn().mockResolvedValue({ id: 'assign-1' });

    const res = await evaluatorService.removeAssignment('assign-1', adminActor);
    expect(res.success).toBe(true);
    expect(prisma.teamEvaluatorAssignment.delete).toHaveBeenCalledWith({
      where: { id: 'assign-1' }
    });
    expect(prisma.systemAuditLog.create).toHaveBeenCalled();
  });
});

describe('Evaluator Account Creation (createEvaluator)', () => {
  const adminActor = {
    id: 'admin-user-id',
    email: 'admin@gcet.ac.in',
    role: 'ADMIN'
  };

  const { supabaseAdmin } = require('../src/config/supabase');

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction = jest.fn(work => work(prisma));
    prisma.appUser.findFirst = jest.fn().mockResolvedValue(null);
    prisma.registration.findFirst = jest.fn().mockResolvedValue(null);
    prisma.deletedAccount.findUnique = jest.fn().mockResolvedValue(null);
    prisma.systemAuditLog.create = jest.fn().mockResolvedValue({ id: 'audit-log-1' });
    supabaseAdmin.auth = {
      admin: {
        createUser: jest.fn().mockResolvedValue({ data: { user: { id: 'auth-eval-1' } }, error: null }),
        deleteUser: jest.fn().mockResolvedValue({ data: {}, error: null }),
        listUsers: jest.fn().mockResolvedValue({ data: { users: [] }, error: null }),
        updateUserById: jest.fn().mockResolvedValue({ data: {}, error: null })
      }
    };
  });

  test('Successfully creates an EVALUATOR_L1 account with valid inputs', async () => {
    prisma.appUser.findUnique = jest.fn().mockResolvedValue(null);
    prisma.appUser.create = jest.fn().mockResolvedValue({
      id: 'app-eval-1',
      email: 'eval.l1@gcet.ac.in',
      role: 'EVALUATOR_L1',
      status: 'ACTIVE'
    });

    const res = await evaluatorService.createEvaluator({
      name: 'Dr. John Doe',
      email: 'eval.l1@gcet.ac.in',
      role: 'EVALUATOR_L1',
      password: 'SecurePassword123',
      adminAppUser: adminActor
    });

    expect(res.email).toBe('eval.l1@gcet.ac.in');
    expect(res.role).toBe('EVALUATOR_L1');
    expect(res.round).toBe('ROUND_1');
    expect(supabaseAdmin.auth.admin.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'eval.l1@gcet.ac.in',
        password: 'SecurePassword123',
        user_metadata: expect.objectContaining({ role: 'EVALUATOR_L1' })
      })
    );
    expect(prisma.appUser.create).toHaveBeenCalled();
    expect(prisma.systemAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'CREATE_EVALUATOR',
          actorId: adminActor.id
        })
      })
    );
  });

  test('Successfully creates an EVALUATOR_L2 account with valid inputs', async () => {
    prisma.appUser.findUnique = jest.fn().mockResolvedValue(null);
    prisma.appUser.create = jest.fn().mockResolvedValue({
      id: 'app-eval-2',
      email: 'eval.l2@gcet.ac.in',
      role: 'EVALUATOR_L2',
      status: 'ACTIVE'
    });

    const res = await evaluatorService.createEvaluator({
      name: 'Dr. Jane Smith',
      email: 'eval.l2@gcet.ac.in',
      role: 'EVALUATOR_L2',
      password: 'SecurePassword123',
      adminAppUser: adminActor
    });

    expect(res.email).toBe('eval.l2@gcet.ac.in');
    expect(res.role).toBe('EVALUATOR_L2');
    expect(res.round).toBe('ROUND_2');
  });

  test('Rejects creation if email is missing or invalid', async () => {
    await expect(
      evaluatorService.createEvaluator({
        name: 'Tester',
        email: '',
        role: 'EVALUATOR_L1',
        password: 'SecurePassword123',
        adminAppUser: adminActor
      })
    ).rejects.toThrow('Both email and evaluator role are required.');

    await expect(
      evaluatorService.createEvaluator({
        name: 'Tester',
        email: 'invalid-email-format',
        role: 'EVALUATOR_L1',
        password: 'SecurePassword123',
        adminAppUser: adminActor
      })
    ).rejects.toThrow('Invalid email address format.');
  });

  test('Rejects creation if role is not EVALUATOR_L1 or EVALUATOR_L2', async () => {
    await expect(
      evaluatorService.createEvaluator({
        name: 'Tester',
        email: 'attacker@example.com',
        role: 'ADMIN', // Unauthorized role for this endpoint
        password: 'SecurePassword123',
        adminAppUser: adminActor
      })
    ).rejects.toThrow(/Invalid evaluator role/);
  });

  test('Rejects creation if password is shorter than 8 characters', async () => {
    await expect(
      evaluatorService.createEvaluator({
        name: 'Tester',
        email: 'shortpass@example.com',
        role: 'EVALUATOR_L1',
        password: '123',
        adminAppUser: adminActor
      })
    ).rejects.toThrow('Password must be at least 8 characters long.');
  });

  test('Rejects duplicate creation if user already exists with active privileged role', async () => {
    prisma.appUser.findFirst = jest.fn().mockResolvedValue({
      id: 'existing-id',
      email: 'existing@gcet.ac.in',
      role: 'EVALUATOR_L1',
      status: 'ACTIVE'
    });

    await expect(
      evaluatorService.createEvaluator({
        name: 'Existing',
        email: 'existing@gcet.ac.in',
        role: 'EVALUATOR_L1',
        password: 'SecurePassword123',
        adminAppUser: adminActor
      })
    ).rejects.toThrow(/already exists/);
  });

  test('Performs compensating cleanup if database persistence fails after Auth creation', async () => {
    prisma.appUser.findUnique = jest.fn().mockResolvedValue(null);
    prisma.appUser.create = jest.fn().mockRejectedValue(new Error('DB Connection Timeout'));

    await expect(
      evaluatorService.createEvaluator({
        name: 'Cleanup Tester',
        email: 'cleanup@gcet.ac.in',
        role: 'EVALUATOR_L1',
        password: 'SecurePassword123',
        adminAppUser: adminActor
      })
    ).rejects.toThrow(/Failed to persist evaluator account in database/);

    expect(supabaseAdmin.auth.admin.deleteUser).toHaveBeenCalledWith('auth-eval-1');
  });
});

