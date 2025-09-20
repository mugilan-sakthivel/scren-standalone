-- CreateEnum
CREATE TYPE "public"."CallFormat" AS ENUM ('VoiceOnly', 'Video', 'ScreenShare');

-- CreateEnum
CREATE TYPE "public"."AuditStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "public"."AnswerType" AS ENUM ('MULTIPLE_CHOICE', 'TEXT');

-- CreateTable
CREATE TABLE "public"."Audit" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdByEmail" TEXT NOT NULL DEFAULT '',
    "videoUrl" TEXT NOT NULL,
    "callTypeId" TEXT NOT NULL,
    "format" "public"."CallFormat" NOT NULL DEFAULT 'Video',
    "status" "public"."AuditStatus" NOT NULL DEFAULT 'PENDING',
    "errors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "transcription" TEXT,
    "evaluation" TEXT,

    CONSTRAINT "Audit_pkey" PRIMARY KEY ("id")
);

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

-- CreateTable
CREATE TABLE "public"."UserAccess" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "companyWebsite" TEXT NOT NULL,
    "companyIndustry" TEXT NOT NULL,
    "notes" TEXT,
    "access" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "UserAccess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Session" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "emailVerified" TIMESTAMP(3),
    "image" TEXT,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateIndex
CREATE INDEX "Audit_createdAt_idx" ON "public"."Audit"("createdAt");

-- CreateIndex
CREATE INDEX "Audit_status_idx" ON "public"."Audit"("status");

-- CreateIndex
CREATE INDEX "Audit_createdByEmail_idx" ON "public"."Audit"("createdByEmail");

-- CreateIndex
CREATE INDEX "Audit_callTypeId_idx" ON "public"."Audit"("callTypeId");

-- CreateIndex
CREATE INDEX "CallTypeDef_createdByEmail_idx" ON "public"."CallTypeDef"("createdByEmail");

-- CreateIndex
CREATE INDEX "CallTypeQuestion_callTypeId_idx" ON "public"."CallTypeQuestion"("callTypeId");

-- CreateIndex
CREATE INDEX "CallTypeDoc_callTypeId_idx" ON "public"."CallTypeDoc"("callTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "UserAccess_email_key" ON "public"."UserAccess"("email");

-- CreateIndex
CREATE INDEX "UserAccess_email_idx" ON "public"."UserAccess"("email");

-- CreateIndex
CREATE INDEX "UserAccess_access_idx" ON "public"."UserAccess"("access");

-- CreateIndex
CREATE UNIQUE INDEX "Account_provider_providerAccountId_key" ON "public"."Account"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "public"."Session"("sessionToken");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "public"."User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_token_key" ON "public"."VerificationToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_identifier_token_key" ON "public"."VerificationToken"("identifier", "token");

-- AddForeignKey
ALTER TABLE "public"."Audit" ADD CONSTRAINT "Audit_callTypeId_fkey" FOREIGN KEY ("callTypeId") REFERENCES "public"."CallTypeDef"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CallTypeQuestion" ADD CONSTRAINT "CallTypeQuestion_callTypeId_fkey" FOREIGN KEY ("callTypeId") REFERENCES "public"."CallTypeDef"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CallTypeDoc" ADD CONSTRAINT "CallTypeDoc_callTypeId_fkey" FOREIGN KEY ("callTypeId") REFERENCES "public"."CallTypeDef"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
