/*
  Warnings:

  - You are about to drop the column `s3Key` on the `CallTypeDoc` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "public"."CallTypeDoc" DROP COLUMN "s3Key",
ADD COLUMN     "content" TEXT;
