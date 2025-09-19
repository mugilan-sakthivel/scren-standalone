/*
  Warnings:

  - You are about to drop the column `callType` on the `Audit` table. All the data in the column will be lost.
  - Added the required column `callTypeId` to the `Audit` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "public"."AnswerType" AS ENUM ('MULTIPLE_CHOICE', 'TEXT');

-- AlterTable
ALTER TABLE "public"."Audit" DROP COLUMN "callType",
ADD COLUMN     "callTypeId" TEXT NOT NULL,
ALTER COLUMN "format" SET DEFAULT 'Video';

-- DropEnum
DROP TYPE "public"."CallType";

-- CreateTable
CREATE TABLE "public"."CallTypeDef" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdByEmail" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "CallTypeDef_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CallTypeQuestion" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "callTypeId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "questionDescription" TEXT,
    "answerType" "public"."AnswerType" NOT NULL,
    "options" TEXT[],
    "characterLimit" INTEGER,

    CONSTRAINT "CallTypeQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CallTypeDoc" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "callTypeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "s3Key" TEXT,

    CONSTRAINT "CallTypeDoc_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CallTypeDef_createdByEmail_idx" ON "public"."CallTypeDef"("createdByEmail");

-- CreateIndex
CREATE UNIQUE INDEX "CallTypeDef_createdByEmail_name_key" ON "public"."CallTypeDef"("createdByEmail", "name");

-- CreateIndex
CREATE INDEX "CallTypeQuestion_callTypeId_idx" ON "public"."CallTypeQuestion"("callTypeId");

-- CreateIndex
CREATE INDEX "CallTypeDoc_callTypeId_idx" ON "public"."CallTypeDoc"("callTypeId");

-- CreateIndex
CREATE INDEX "Audit_callTypeId_idx" ON "public"."Audit"("callTypeId");

-- AddForeignKey
ALTER TABLE "public"."Audit" ADD CONSTRAINT "Audit_callTypeId_fkey" FOREIGN KEY ("callTypeId") REFERENCES "public"."CallTypeDef"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CallTypeQuestion" ADD CONSTRAINT "CallTypeQuestion_callTypeId_fkey" FOREIGN KEY ("callTypeId") REFERENCES "public"."CallTypeDef"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CallTypeDoc" ADD CONSTRAINT "CallTypeDoc_callTypeId_fkey" FOREIGN KEY ("callTypeId") REFERENCES "public"."CallTypeDef"("id") ON DELETE CASCADE ON UPDATE CASCADE;
