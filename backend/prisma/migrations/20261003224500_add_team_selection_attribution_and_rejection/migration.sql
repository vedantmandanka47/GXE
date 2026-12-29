-- AlterTable
ALTER TABLE "teams" ADD COLUMN "selectedByAdminId" TEXT,
ADD COLUMN "superAdminRejected" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "rejectionReason" TEXT;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_selectedByAdminId_fkey" FOREIGN KEY ("selectedByAdminId") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
