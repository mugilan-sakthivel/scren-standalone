/*
  Warnings:

  - You are about to drop the `SupportingDoc` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "public"."SupportingDoc" DROP CONSTRAINT "SupportingDoc_auditId_fkey";

-- DropTable
DROP TABLE "public"."SupportingDoc";
