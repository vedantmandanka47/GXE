BEGIN;
LOCK TABLE team_submissions, round_problems, system_configs IN ACCESS EXCLUSIVE MODE;
-- Refuse a lossy downgrade once the original schema can no longer represent the data.
DO $$
BEGIN
  IF EXISTS (SELECT FROM team_submissions WHERE round='ROUND_2')
     OR EXISTS (SELECT FROM round_problems WHERE id <> 'virtual-shared')
     OR EXISTS (SELECT FROM system_configs WHERE id='ROUND_2')
     OR EXISTS (SELECT FROM system_configs WHERE id='global' AND "problemStatementPdfPath" IS NOT NULL
                AND NOT EXISTS (SELECT FROM round_problems WHERE id='virtual-shared')) THEN
    RAISE EXCEPTION 'New round data cannot be downgraded safely. Retain this database and restore the pre-migration backup separately.';
  END IF;
END $$;
ALTER TABLE team_submissions DROP COLUMN "problemId", DROP COLUMN round;
CREATE UNIQUE INDEX "team_submissions_teamId_key" ON team_submissions ("teamId");
DROP TABLE round_problems;
COMMIT;
