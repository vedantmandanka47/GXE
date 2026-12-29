-- AlterTable
ALTER TABLE "system_configs" ADD COLUMN "problemStatementPdfPath" TEXT,
ADD COLUMN "problemStatementPdfUrl" TEXT,
ADD COLUMN "problemStatementPdfName" TEXT,
ADD COLUMN "problemStatementPdfUploadedAt" TIMESTAMP(3),
ADD COLUMN "problemStatementPdfUploadedById" TEXT;
