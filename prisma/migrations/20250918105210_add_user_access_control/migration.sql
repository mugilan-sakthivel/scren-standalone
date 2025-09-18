/*
  Warnings:

  - You are about to drop the column `accessGrantedAt` on the `User` table. All the data in the column will be lost.
  - You are about to drop the column `accessRequestedAt` on the `User` table. All the data in the column will be lost.
  - You are about to drop the column `companyIndustry` on the `User` table. All the data in the column will be lost.
  - You are about to drop the column `companyWebsite` on the `User` table. All the data in the column will be lost.
  - You are about to drop the column `createdAt` on the `User` table. All the data in the column will be lost.
  - You are about to drop the column `hasAccess` on the `User` table. All the data in the column will be lost.
  - You are about to drop the column `notes` on the `User` table. All the data in the column will be lost.
  - You are about to drop the column `updatedAt` on the `User` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "public"."User" DROP COLUMN "accessGrantedAt",
DROP COLUMN "accessRequestedAt",
DROP COLUMN "companyIndustry",
DROP COLUMN "companyWebsite",
DROP COLUMN "createdAt",
DROP COLUMN "hasAccess",
DROP COLUMN "notes",
DROP COLUMN "updatedAt";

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

-- CreateIndex
CREATE UNIQUE INDEX "UserAccess_email_key" ON "public"."UserAccess"("email");

-- CreateIndex
CREATE INDEX "UserAccess_email_idx" ON "public"."UserAccess"("email");

-- CreateIndex
CREATE INDEX "UserAccess_access_idx" ON "public"."UserAccess"("access");
