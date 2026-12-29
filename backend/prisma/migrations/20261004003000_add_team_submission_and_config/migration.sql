-- CreateTable
CREATE TABLE "system_configs" (
    "id" TEXT NOT NULL DEFAULT 'global',
    "submissionOpen" BOOLEAN NOT NULL DEFAULT false,
    "submissionOpenedAt" TIMESTAMP(3),
    "submissionOpenedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_submissions" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "problemStatementId" TEXT NOT NULL,
    "githubUrl" TEXT NOT NULL,
    "driveUrl" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "submittedById" TEXT NOT NULL,

    CONSTRAINT "team_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "team_submissions_teamId_key" ON "team_submissions"("teamId");

-- AddForeignKey
ALTER TABLE "team_submissions" ADD CONSTRAINT "team_submissions_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
