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

// Mark audit as PROCESSING and clear errors
async function markAuditProcessing(auditId) {
  const prisma = initializePrisma();
  try {
    const audit = await prisma.audit.update({
      where: { id: auditId },
      data: { status: "PROCESSING", errors: [] },
    });
    console.log(`Audit marked PROCESSING: ${audit.id}`);
    return audit;
  } catch (error) {
    console.error("Failed to mark audit processing:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Update audit results in database: transcription + structured answers/feedback
// payload = { transcription, analysis: { answers: [...] }, feedback: { actionable: [...] }, errors: [] }
async function updateAuditResults(auditId, payload = {}) {
  const prisma = initializePrisma();

  const {
    transcription = null,
    analysis = null,
    feedback = null,
    errors = [],
  } = payload || {};

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Load audit with questions to map answers by text/index
      const audit = await tx.audit.findUnique({
        where: { id: auditId },
        include: { callType: { include: { questions: true } } },
      });
      if (!audit) throw new Error(`Audit not found: ${auditId}`);

      // Clear any previous results for idempotency
      await tx.auditAnswer.deleteMany({ where: { auditId } });
      await tx.auditFeedback.deleteMany({ where: { auditId } });

      // Build question lookup by text and index
      const questions = audit.callType?.questions || [];
      const byText = new Map(questions.map((q) => [q.question, q.id]));

      // Prepare answers
      const answers = Array.isArray(analysis?.answers) ? analysis.answers : [];
      const answerRows = answers
        .map((a, idx) => {
          const qid = byText.get(a.question) || questions[idx]?.id;
          if (!qid) return null;
          return {
            auditId,
            questionId: qid,
            answer: String(a.answer ?? ""),
            justification: a.justification ? String(a.justification) : null,
          };
        })
        .filter(Boolean);

      if (answerRows.length > 0) {
        await tx.auditAnswer.createMany({ data: answerRows });
      }

      // Prepare feedback
      const actionable = Array.isArray(feedback?.actionable)
        ? feedback.actionable
        : [];
      const toPriority = (p) => {
        const up = String(p || "MEDIUM").toUpperCase();
        return ["HIGH", "MEDIUM", "LOW"].includes(up) ? up : "MEDIUM";
      };
      const feedbackRows = actionable.map((f) => ({
        auditId,
        title: String(f.title || ""),
        recommendation: String(f.recommendation || ""),
        evidence: String(f.evidence || ""),
        priority: toPriority(f.priority),
        metric: String(f.metric || ""),
      }));

      if (feedbackRows.length > 0) {
        await tx.auditFeedback.createMany({ data: feedbackRows });
      }

      // Update parent audit
      const updated = await tx.audit.update({
        where: { id: auditId },
        data: {
          transcription: transcription || null,
          status: errors.length > 0 ? "FAILED" : "COMPLETED",
          errors: errors,
        },
        include: { answers: true, feedback: true },
      });

      return updated;
    });

    console.log(`Audit results persisted for ID: ${auditId}`);
    return result;
  } catch (error) {
    console.error("Failed to update audit in database:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

export {
  initializePrisma,
  fetchAuditById,
  markAuditProcessing,
  updateAuditResults,
};
