-- AlterTable
ALTER TABLE "public"."Audit" ADD COLUMN     "createdByEmail" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "Audit_createdByEmail_idx" ON "public"."Audit"("createdByEmail");
