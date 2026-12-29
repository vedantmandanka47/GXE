BEGIN;
LOCK TABLE app_users IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT FROM app_users WHERE "pendingEditId" IS NOT NULL OR name IS NOT NULL OR "editVersion" > 0) THEN
    RAISE EXCEPTION 'Account edits exist. Retain this database and restore the pre-migration backup separately.';
  END IF;
END $$;
ALTER TABLE app_users DROP COLUMN name, DROP COLUMN "editVersion", DROP COLUMN "pendingEditId";
COMMIT;
