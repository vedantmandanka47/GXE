-- AlterEnum
ALTER TYPE "AppRole" ADD VALUE IF NOT EXISTS 'EVALUATOR_L1';
ALTER TYPE "AppRole" ADD VALUE IF NOT EXISTS 'EVALUATOR_L2';

-- CreateEnum
CREATE TYPE "EvaluationRound" AS ENUM ('ROUND_1', 'ROUND_2');

-- CreateEnum
CREATE TYPE "EvaluationStatus" AS ENUM ('DRAFT', 'SUBMITTED');

-- CreateTable
CREATE TABLE "team_evaluator_assignments" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "evaluatorId" TEXT NOT NULL,
    "round" "EvaluationRound" NOT NULL,
    "assignedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_evaluator_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_evaluations" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "evaluatorId" TEXT NOT NULL,
    "round" "EvaluationRound" NOT NULL,
    "status" "EvaluationStatus" NOT NULL DEFAULT 'DRAFT',
    "totalScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "scores" JSONB NOT NULL,
    "feedback" TEXT,
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "team_evaluator_assignments_teamId_evaluatorId_round_key" ON "team_evaluator_assignments"("teamId", "evaluatorId", "round");
CREATE INDEX "team_evaluator_assignments_evaluatorId_round_idx" ON "team_evaluator_assignments"("evaluatorId", "round");
CREATE INDEX "team_evaluator_assignments_teamId_round_idx" ON "team_evaluator_assignments"("teamId", "round");

-- CreateIndex
CREATE UNIQUE INDEX "team_evaluations_teamId_evaluatorId_round_key" ON "team_evaluations"("teamId", "evaluatorId", "round");
CREATE INDEX "team_evaluations_evaluatorId_round_idx" ON "team_evaluations"("evaluatorId", "round");
CREATE INDEX "team_evaluations_teamId_round_idx" ON "team_evaluations"("teamId", "round");

-- AddForeignKey
ALTER TABLE "team_evaluator_assignments" ADD CONSTRAINT "team_evaluator_assignments_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "team_evaluator_assignments" ADD CONSTRAINT "team_evaluator_assignments_evaluatorId_fkey" FOREIGN KEY ("evaluatorId") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "team_evaluator_assignments" ADD CONSTRAINT "team_evaluator_assignments_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_evaluations" ADD CONSTRAINT "team_evaluations_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "team_evaluations" ADD CONSTRAINT "team_evaluations_evaluatorId_fkey" FOREIGN KEY ("evaluatorId") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
