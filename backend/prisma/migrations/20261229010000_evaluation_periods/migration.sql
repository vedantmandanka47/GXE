BEGIN;
CREATE TABLE evaluation_periods (
  round "EvaluationRound" PRIMARY KEY,
  "startsAt" TIMESTAMPTZ(3) NOT NULL,
  "endsAt" TIMESTAMPTZ(3) NOT NULL,
  CHECK ("startsAt" < "endsAt")
);
ALTER TABLE teams ADD COLUMN "virtualScoresLocked" BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE teams SET "virtualScoresLocked" = TRUE
WHERE "finalSelected" OR id IN (
  SELECT "targetId" FROM system_audit_logs
  WHERE "targetType" = 'TEAM' AND action IN ('TEAM_FINAL_SELECTED', 'TEAM_FINAL_DESELECTED')
);
-- Reapplying after the companion rollback restores the saved configuration.
DO $$
BEGIN
  IF to_regclass('evaluation_periods_rollback') IS NOT NULL THEN
    INSERT INTO evaluation_periods SELECT * FROM evaluation_periods_rollback;
    UPDATE teams SET "virtualScoresLocked" = TRUE WHERE id IN (SELECT id FROM virtual_locks_rollback);
    DROP TABLE evaluation_periods_rollback, virtual_locks_rollback;
  END IF;
END $$;
COMMIT;
