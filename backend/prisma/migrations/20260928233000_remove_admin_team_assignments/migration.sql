-- DropForeignKey
ALTER TABLE "admin_team_assignments" DROP CONSTRAINT IF EXISTS "admin_team_assignments_adminUserId_fkey";
ALTER TABLE "admin_team_assignments" DROP CONSTRAINT IF EXISTS "admin_team_assignments_assignedBy_fkey";
ALTER TABLE "admin_team_assignments" DROP CONSTRAINT IF EXISTS "admin_team_assignments_teamId_fkey";

-- DropTable
DROP TABLE IF EXISTS "admin_team_assignments";

-- AlterTable
ALTER TABLE "system_audit_logs" ADD COLUMN IF NOT EXISTS "actorEmail" TEXT,
ADD COLUMN IF NOT EXISTS "actorName" TEXT,
ADD COLUMN IF NOT EXISTS "targetEmail" TEXT,
ADD COLUMN IF NOT EXISTS "targetName" TEXT;
