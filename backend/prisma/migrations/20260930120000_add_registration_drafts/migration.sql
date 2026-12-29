-- In-progress registration wizard state, persisted per authenticated Supabase user.
-- The ID card binary lives in Supabase Storage; only the object path is stored here.
CREATE TABLE IF NOT EXISTS "registration_drafts" (
    "id" TEXT NOT NULL,
    "supabaseUserId" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "mobileNumber" TEXT,
    "college" TEXT,
    "branch" TEXT,
    "university" TEXT,
    "state" TEXT,
    "city" TEXT,
    "enrollmentNumber" TEXT,
    "idCardPath" TEXT,
    "teamRole" TEXT,
    "teamName" TEXT,
    "teamCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "registration_drafts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "registration_drafts_supabaseUserId_key"
    ON "registration_drafts"("supabaseUserId");
