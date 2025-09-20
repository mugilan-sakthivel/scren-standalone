/*
  Warnings:

  - You are about to drop the column `evaluation` on the `Audit` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "public"."FeedbackPriority" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- AlterTable
ALTER TABLE "public"."Audit" DROP COLUMN "evaluation";

-- CreateTable
CREATE TABLE "public"."AuditAnswer" (
    "id" TEXT NOT NULL,
    "auditId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "justification" TEXT,

    CONSTRAINT "AuditAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AuditFeedback" (
    "id" TEXT NOT NULL,
    "auditId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "recommendation" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "priority" "public"."FeedbackPriority" NOT NULL,
    "metric" TEXT NOT NULL,

    CONSTRAINT "AuditFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AuditAnswer_auditId_idx" ON "public"."AuditAnswer"("auditId");

-- CreateIndex
CREATE INDEX "AuditAnswer_questionId_idx" ON "public"."AuditAnswer"("questionId");

-- CreateIndex
CREATE INDEX "AuditFeedback_auditId_idx" ON "public"."AuditFeedback"("auditId");

-- AddForeignKey
ALTER TABLE "public"."AuditAnswer" ADD CONSTRAINT "AuditAnswer_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "public"."Audit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AuditAnswer" ADD CONSTRAINT "AuditAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "public"."CallTypeQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AuditFeedback" ADD CONSTRAINT "AuditFeedback_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "public"."Audit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
