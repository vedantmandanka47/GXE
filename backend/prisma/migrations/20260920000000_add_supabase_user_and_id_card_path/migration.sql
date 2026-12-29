-- AlterTable
ALTER TABLE "registrations" ADD COLUMN "supabaseUserId" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "registrations_supabaseUserId_key" ON "registrations"("supabaseUserId");
