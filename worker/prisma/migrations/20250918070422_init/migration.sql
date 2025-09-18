-- CreateEnum
CREATE TYPE "public"."CallType" AS ENUM ('SALES', 'DEMO', 'SUPPORT', 'FOLLOW_UP');

-- CreateEnum
CREATE TYPE "public"."FormatType" AS ENUM ('VOICE_ONLY', 'VIDEO', 'SCREEN_SHARE');

-- CreateEnum
CREATE TYPE "public"."GoalType" AS ENUM ('INFORM', 'CLOSE_THE_DEAL', 'CREATE_WARM_LEAD', 'QUALIFY_PROSPECT', 'GATHER_REQUIREMENTS');

-- CreateEnum
CREATE TYPE "public"."AuditStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "public"."users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."audits" (
    "id" TEXT NOT NULL,
    "videoUrl" TEXT NOT NULL,
    "callType" "public"."CallType" NOT NULL,
    "format" "public"."FormatType" NOT NULL,
    "goal" "public"."GoalType",
    "behaviors" TEXT[],
    "additionalContext" TEXT,
    "status" "public"."AuditStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "userId" TEXT NOT NULL,

    CONSTRAINT "audits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."supporting_documents" (
    "id" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "s3Key" TEXT NOT NULL,
    "content" TEXT,
    "fileSize" INTEGER NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "auditId" TEXT NOT NULL,

    CONSTRAINT "supporting_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."audit_results" (
    "id" TEXT NOT NULL,
    "transcription" TEXT,
    "evaluation" TEXT,
    "errors" TEXT[],
    "processingTime" INTEGER,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "auditId" TEXT NOT NULL,

    CONSTRAINT "audit_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "public"."users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "supporting_documents_s3Key_key" ON "public"."supporting_documents"("s3Key");

-- CreateIndex
CREATE UNIQUE INDEX "audit_results_auditId_key" ON "public"."audit_results"("auditId");

-- AddForeignKey
ALTER TABLE "public"."audits" ADD CONSTRAINT "audits_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."supporting_documents" ADD CONSTRAINT "supporting_documents_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "public"."audits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."audit_results" ADD CONSTRAINT "audit_results_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "public"."audits"("id") ON DELETE CASCADE ON UPDATE CASCADE;
