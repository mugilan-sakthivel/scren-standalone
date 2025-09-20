import "dotenv/config";

import fs from "fs";
import path from "path";

import { config, validateConfig } from "./config/config.js";
import {
  fetchAuditById,
  markAuditProcessing,
  updateAuditResults,
} from "./lib/prisma.js";
import { prepareMedia } from "./utils/media.js";
import { createWorkflow } from "./workflow.js";

// Main execution function
async function main() {
  let audit = null;

  try {
    console.log("Starting video audit process...");

    // Validate configuration
    validateConfig();

    // Fetch audit details from database
    console.log("Fetching audit details...");
    audit = await fetchAuditById(config.auditId);

    // Update audit status to PROCESSING
    await markAuditProcessing(audit.id);

    console.log("Audit details fetched:");
    console.log("- Video URL:", audit.videoUrl);
    console.log("- Call Type:", audit.callType.name);
    console.log("- Format:", audit.format);
    console.log("- Call Type Docs:", (audit.callType?.docs || []).length);

    // Prepare media for processing
    console.log("Preparing media...");
    const audioPath = await prepareMedia(audit.videoUrl, audit.format);

    // Create workflow (LangGraph with AI steps for transcription and evaluation)
    const workflow = createWorkflow();

    // Directly build the contents object from the database records
    const supportingDocumentContents = (audit.callType?.docs || []).reduce(
      (acc, doc) => {
        if (doc.content) {
          // Use doc.name as a key for context in the AI prompt
          acc[doc.name] = doc.content;
        }
        return acc;
      },
      {},
    );

    // Prepare initial state
    const initialState = {
      audioPath,
      lines: null,
      transcription: null,
      evaluation: null,
      callType: audit.callType.name,
      format: audit.format,
      // Analysis inputs derived from CallTypeDef
      analysisQuestions: (audit.callType?.questions || []).map((q) => {
        // Map DB schema to analysis schema (boolean/enum + labels)
        if (q.answerType === "MULTIPLE_CHOICE") {
          return {
            question: q.question,
            type: "enum",
            labels:
              Array.isArray(q.options) && q.options.length > 0
                ? q.options
                : ["Yes", "No"],
          };
        }
        // TEXT -> turn into a binary presence check to fit the schema
        return {
          question: q.question,
          type: "boolean",
          labels: ["Yes", "No"],
        };
      }),
      analysisContext: audit.callType?.description || "",
      analysis: null,
      feedback: null,
      // S3-related fields are no longer needed, content is passed directly
      supportingDocuments: null,
      supportingDocumentPaths: null,
      supportingDocumentContents,
      errors: [],
    };

    // Execute the workflow
    console.log("Executing LangGraph workflow...");
    const result = await workflow.invoke(initialState); // One-liner: Runs AI transcription (audio -> text) then AI evaluation (text + behaviors/docs -> feedback)

    // Handle results
    if (result.errors && result.errors.length > 0) {
      console.error("Workflow completed with errors:", result.errors);
    }

    if (result.transcription) {
      console.log("\n=== TRANSCRIPTION ===");
      console.log(result.transcription);
    }

    if (result.analysis) {
      console.log("\n=== ANALYSIS (answers) ===");
      console.log(JSON.stringify(result.analysis, null, 2));
    }
    if (result.feedback) {
      console.log("\n=== FEEDBACK (actionable) ===");
      console.log(JSON.stringify(result.feedback, null, 2));
    }
    // evaluation is no longer stored directly; we build rows instead

    // Save results to database (store AI outputs: transcription, answers, feedback, plus any errors)
    console.log("Saving audit results to database...");
    await updateAuditResults(audit.id, {
      transcription: result.transcription,
      analysis: result.analysis,
      feedback: result.feedback,
      errors: result.errors || [],
    });

    console.log("Process completed successfully");
  } catch (error) {
    console.error("Error in main process:", error.message);

    // Update audit status to FAILED if we have an audit ID
    if (audit?.id) {
      try {
        await updateAuditResults(audit.id, { errors: [error.message] });
      } catch (updateError) {
        console.error("Failed to update audit status:", updateError.message);
      }
    }

    process.exit(1);
  } finally {
    // Cleanup temp files
    const tempDir = path.join(process.cwd(), "temp");
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      console.log("Temporary files cleaned up");
    }
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
