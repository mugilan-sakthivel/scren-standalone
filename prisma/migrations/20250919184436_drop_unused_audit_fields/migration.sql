/*
  Warnings:

  - You are about to drop the column `additionalContext` on the `Audit` table. All the data in the column will be lost.
  - You are about to drop the column `behaviors` on the `Audit` table. All the data in the column will be lost.
  - You are about to drop the column `goal` on the `Audit` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "public"."Audit" DROP COLUMN "additionalContext",
DROP COLUMN "behaviors",
DROP COLUMN "goal";
