BEGIN;
-- Keep configured periods and irreversible locks recoverable after a downgrade.
ALTER TABLE evaluation_periods RENAME TO evaluation_periods_rollback;
ALTER TABLE evaluation_periods_rollback RENAME CONSTRAINT evaluation_periods_pkey TO evaluation_periods_rollback_pkey;
CREATE TABLE virtual_locks_rollback AS SELECT id FROM teams WHERE "virtualScoresLocked";
ALTER TABLE teams DROP COLUMN "virtualScoresLocked";
COMMIT;
