BEGIN;
LOCK TABLE team_submissions, system_configs IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  RAISE NOTICE 'Virtual round backfill: % submissions, % shared PDFs',
    (SELECT count(*) FROM team_submissions),
    (SELECT count(*) FROM system_configs WHERE id='global' AND "problemStatementPdfPath" IS NOT NULL);
END $$;

CREATE TABLE round_problems (
  id TEXT PRIMARY KEY,
  round "EvaluationRound" NOT NULL,
  slot INTEGER NOT NULL CHECK (slot BETWEEN 1 AND 3),
  path TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "uploadedById" TEXT,
  UNIQUE (round, slot),
  UNIQUE (id, round)
);

-- The shared file may cover multiple legacy codes. Keep those codes verbatim.
INSERT INTO round_problems
SELECT 'virtual-shared', 'ROUND_1', 1, "problemStatementPdfPath",
       COALESCE("problemStatementPdfName", 'Problem statements.pdf'),
       COALESCE("problemStatementPdfUploadedAt","updatedAt"), "problemStatementPdfUploadedById"
FROM system_configs WHERE id='global' AND "problemStatementPdfPath" IS NOT NULL;

ALTER TABLE team_submissions ADD COLUMN round "EvaluationRound" NOT NULL DEFAULT 'ROUND_1',
  ADD COLUMN "problemId" TEXT;
ALTER TABLE team_submissions ALTER COLUMN round DROP DEFAULT;
UPDATE team_submissions SET "problemId" = (SELECT id FROM round_problems);
DROP INDEX "team_submissions_teamId_key";
CREATE UNIQUE INDEX "team_submissions_teamId_round_key" ON team_submissions ("teamId",round);
CREATE INDEX "team_submissions_problemId_round_idx" ON team_submissions ("problemId",round);
ALTER TABLE team_submissions ADD CONSTRAINT "team_submissions_problemId_round_fkey"
  FOREIGN KEY ("problemId",round) REFERENCES round_problems(id,round) ON DELETE RESTRICT ON UPDATE RESTRICT;
COMMIT;
