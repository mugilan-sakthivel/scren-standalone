import { PrismaClient } from "@prisma/client";
import { config } from "../config/config.js";

// Initialize Prisma client
function initializePrisma() {
  return new PrismaClient();
}

// Fetch audit details by ID
async function fetchAuditById(auditId) {
  const prisma = initializePrisma();

  try {
    const audit = await prisma.audit.findUnique({
      where: { id: auditId },
      include: {
        callType: {
          include: {
            docs: true,
            questions: true,
          },
        },
        supportingDocs: true,
      },
    });

    if (!audit) {
      throw new Error(`Audit not found with ID: ${auditId}`);
    }

    return audit;
  } catch (error) {
    console.error("Failed to fetch audit from database:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Update audit results in database
async function updateAuditResults(
  auditId,
  transcription,
  evaluation,
  errors = [],
) {
  const prisma = initializePrisma();

  try {
    const audit = await prisma.audit.update({
      where: { id: auditId },
      data: {
        status: errors.length > 0 ? "FAILED" : "COMPLETED",
        errors: errors,
        transcription: transcription || null,
        evaluation: evaluation || null,
      },
    });

    console.log(`Audit updated in database with ID: ${audit.id}`);
    return audit;
  } catch (error) {
    console.error("Failed to update audit in database:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

export { initializePrisma, fetchAuditById, updateAuditResults };
