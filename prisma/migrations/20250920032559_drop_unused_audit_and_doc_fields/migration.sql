/*
  Warnings:

  - You are about to drop the column `audioSampleRate` on the `Audit` table. All the data in the column will be lost.
  - You are about to drop the column `durationSeconds` on the `Audit` table. All the data in the column will be lost.
  - You are about to drop the column `text` on the `SupportingDoc` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "public"."Audit" DROP COLUMN "audioSampleRate",
DROP COLUMN "durationSeconds";

-- AlterTable
ALTER TABLE "public"."SupportingDoc" DROP COLUMN "text";
