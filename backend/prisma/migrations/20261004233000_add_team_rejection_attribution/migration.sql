-- AlterTable
ALTER TABLE "teams" ADD COLUMN "rejectedByAdminId" TEXT,
ADD COLUMN "rejectedAt" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_rejectedByAdminId_fkey" FOREIGN KEY ("rejectedByAdminId") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
