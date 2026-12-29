/**
 * Evaluator Scoring & Evaluation Lifecycle Unit Tests
 * Verifies score validation, total score calculation, draft/finalized states, and period boundaries.
 */

const { prisma } = require('../src/config/db');
const evaluatorService = require('../src/modules/evaluators/evaluator.service');

describe('Evaluator Evaluation Lifecycle Service', () => {
  const evaluatorL1 = {
    id: 'eval-l1-id',
    email: 'evaluator1@gcet.ac.in',
    role: 'EVALUATOR_L1',
    status: 'ACTIVE'
  };

  const sampleTeam = {
    id: 'team-1',
    name: 'Byte Force',
    code: 'GCET-101'
  };

  const sampleAssignment = {
    id: 'assign-1',
    teamId: sampleTeam.id,
    evaluatorId: evaluatorL1.id,
    round: 'ROUND_1',
    team: sampleTeam
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.evaluationCriteria.findUniqueOrThrow = jest.fn(async () => ({
      revision: 1, items: require('../src/modules/evaluators/evaluator.constants').ROUND_1_CRITERIA
    }));
    prisma.$transaction = jest.fn(work => work(prisma));
    prisma.$queryRaw = jest.fn(async ([sql]) => {
      if (sql.includes('clock_timestamp')) return [{ instant: new Date(2000) }];
      if (sql.includes('evaluation_periods')) return [{ startsAt: new Date(1000), endsAt: new Date(3000) }];
      return [sampleTeam];
    });
    prisma.systemAuditLog.create = jest.fn().mockResolvedValue({ id: 'audit-log-1' });
  });

  test('Fails to access team evaluation if team is not assigned', async () => {
    prisma.teamEvaluatorAssignment.findUnique = jest.fn().mockResolvedValue(null);

    await expect(
      evaluatorService.getTeamForEvaluation(evaluatorL1, 'unassigned-team-id')
    ).rejects.toThrow('Team is not assigned to you for this evaluation round.');
  });

  test('Saves evaluation draft and calculates authoritative total score', async () => {
    prisma.teamEvaluatorAssignment.findUnique = jest.fn().mockResolvedValue(sampleAssignment);
    prisma.teamEvaluation.findUnique = jest.fn().mockResolvedValue(null);
    prisma.teamEvaluation.upsert = jest.fn().mockImplementation(({ create }) => Promise.resolve({
      id: 'eval-rec-1',
      ...create
    }));

    const result = await evaluatorService.saveEvaluation(evaluatorL1, sampleTeam.id, {
      scores: {
        innovation: 25, // max 35
        feasibility: 30  // max 35
      },
      feedback: 'Solid prototype approach',
      finalize: false
    });

    expect(result.status).toBe('DRAFT');
    expect(result.totalScore).toBe(55); // 25 + 30
    expect(result.scores.innovation).toBe(25);
    expect(result.scores.feasibility).toBe(30);
  });

  test('Rejects score exceeding criterion maxScore', async () => {
    prisma.teamEvaluatorAssignment.findUnique = jest.fn().mockResolvedValue(sampleAssignment);
    prisma.teamEvaluation.findUnique = jest.fn().mockResolvedValue(null);

    await expect(
      evaluatorService.saveEvaluation(evaluatorL1, sampleTeam.id, {
        scores: {
          innovation: 45 // Max is 35!
        },
        finalize: false
      })
    ).rejects.toThrow(/Score must be between 0 and 35/);
  });

  test('Fails to finalize evaluation if required criteria are missing', async () => {
    prisma.teamEvaluatorAssignment.findUnique = jest.fn().mockResolvedValue(sampleAssignment);
    prisma.teamEvaluation.findUnique = jest.fn().mockResolvedValue(null);

    await expect(
      evaluatorService.saveEvaluation(evaluatorL1, sampleTeam.id, {
        scores: {
          innovation: 30
          // Missing feasibility and technicalApproach
        },
        finalize: true // Strict finalization
      })
    ).rejects.toThrow(/Missing required score for/);
  });

  test('Successfully finalizes evaluation when all criteria scores are provided', async () => {
    prisma.teamEvaluatorAssignment.findUnique = jest.fn().mockResolvedValue(sampleAssignment);
    prisma.teamEvaluation.findUnique = jest.fn().mockResolvedValue(null);
    prisma.teamEvaluation.upsert = jest.fn().mockImplementation(({ create }) => Promise.resolve({
      id: 'eval-rec-1',
      ...create
    }));

    const result = await evaluatorService.saveEvaluation(evaluatorL1, sampleTeam.id, {
      scores: {
        innovation: 30, // max 35
        feasibility: 32, // max 35
        technicalApproach: 26 // max 30
      },
      feedback: 'Excellent work and clean architecture!',
      finalize: true
    });

    expect(result.status).toBe('SUBMITTED');
    expect(result.totalScore).toBe(88); // 30 + 32 + 26
    expect(result.submittedAt).toBeDefined();
    expect(prisma.systemAuditLog.create).toHaveBeenCalled();
  });

  test('Allows a finalized score to be revised inside the period', async () => {
    prisma.teamEvaluation.findUnique = jest.fn().mockResolvedValue({ status: 'SUBMITTED' });
    prisma.teamEvaluation.upsert = jest.fn(({ update }) => update);
    const result = await evaluatorService.saveEvaluation(evaluatorL1, sampleTeam.id, {
      scores: { innovation: 20, feasibility: 30, technicalApproach: 20 }, finalize: true
    });
    expect(result.status).toBe('SUBMITTED');
    expect(result.totalScore).toBe(70);
  });

  test.each([999, 3000, 3001])('rejects saves at server time %i outside [1000,3000)', async instant => {
    prisma.$queryRaw.mockResolvedValueOnce([sampleTeam])
      .mockResolvedValueOnce([{ startsAt: new Date(1000), endsAt: new Date(3000) }])
      .mockResolvedValueOnce([{ instant: new Date(instant) }]);
    await expect(evaluatorService.saveEvaluation(evaluatorL1, sampleTeam.id, { scores: {} }))
      .rejects.toMatchObject({ statusCode: 423 });
    expect(prisma.teamEvaluation.upsert).not.toHaveBeenCalled();
  });

  test('allows the exact start and aborts if a queued write reaches the exact end', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([sampleTeam])
      .mockResolvedValueOnce([{ startsAt: new Date(1000), endsAt: new Date(3000) }])
      .mockResolvedValueOnce([{ instant: new Date(1000) }])
      .mockResolvedValueOnce([{ instant: new Date(3000) }]);
    prisma.teamEvaluation.findUnique = jest.fn().mockResolvedValue(null);
    prisma.teamEvaluation.upsert = jest.fn(({ create }) => create);
    await expect(evaluatorService.saveEvaluation(evaluatorL1, sampleTeam.id, { scores: {} }))
      .rejects.toMatchObject({ period: { status: 'ENDED' } });
    expect(prisma.teamEvaluation.upsert).toHaveBeenCalled();
  });
});
