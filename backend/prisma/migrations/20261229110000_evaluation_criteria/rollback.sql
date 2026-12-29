BEGIN;
LOCK TABLE evaluation_periods, team_evaluations, evaluation_criteria IN ACCESS EXCLUSIVE MODE;
-- Older servers only understand the original keys and weights.
DO $$
BEGIN
  IF EXISTS (SELECT FROM evaluation_criteria c JOIN team_evaluations e USING (round) WHERE c.revision > 1) THEN
    RAISE EXCEPTION 'Cannot downgrade scored custom criteria safely. Restore the pre-migration backup separately.';
  END IF;
END $$;
UPDATE evaluation_criteria c SET locked = TRUE FROM evaluation_periods p
WHERE p.round = c.round AND p."startsAt" <= clock_timestamp();
DROP TRIGGER lock_on_period ON evaluation_periods;
DROP TRIGGER lock_on_score ON team_evaluations;
DROP FUNCTION remember_criteria_lock();
ALTER TABLE evaluation_criteria RENAME TO evaluation_criteria_rollback;
ALTER TABLE evaluation_criteria_rollback RENAME CONSTRAINT evaluation_criteria_pkey TO evaluation_criteria_rollback_pkey;
COMMIT;
