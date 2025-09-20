import fs from "fs";
import { StateGraph, START, END } from "@langchain/langgraph";
import { z } from "zod";
import { logError, logInfo } from "./utils/logger.js";
import { downloadAllFiles, extractDocumentContent } from "./lib/s3.js";
import { initializeGemini } from "./lib/gemini.js";

// AI pipeline overview:
// - transcriptionNode: Gemini transcribes base64 audio guided by prompt using call type/format; outputs text transcription.
// - evaluationNode: Gemini evaluates the call using transcription and supporting docs content; outputs evaluation text.

// Define the state structure for LangGraph (Zod schema)
const State = z.object({
  audioPath: z.string(),
  transcription: z.string().nullable(),
  evaluation: z.string().nullable(),
  callType: z.string(),
  format: z.string(),
  supportingDocuments: z.array(z.string()).nullable(), // S3 keys
  supportingDocumentPaths: z.record(z.string()).nullable(), // Local file paths
  supportingDocumentContents: z.record(z.string()).nullable(), // Extracted text content
  errors: z.array(z.string()),
});

// Supporting documents processing node
async function supportingDocumentsNode(state) {
  logInfo("Processing supporting documents...");

  try {
    // Download supporting documents from S3
    const documentPaths = await downloadAllFiles(state.supportingDocuments);

    // Extract content from documents
    const documentContents = await extractDocumentContent(documentPaths);

    logInfo("Supporting documents processed successfully");

    return {
      ...state,
      supportingDocumentPaths: documentPaths,
      supportingDocumentContents: documentContents,
    };
  } catch (error) {
    logError("Supporting documents processing", error);
    return {
      ...state,
      errors: [...state.errors, `Supporting documents error: ${error.message}`],
      supportingDocumentPaths: {},
      supportingDocumentContents: {},
    };
  }
}

// Transcription node
async function transcriptionNode(state) {
  console.log("Starting transcription...");

  try {
    const geminiModel = initializeGemini(); // AI model instance for all Gemini calls

    // Read audio file
    const audioBuffer = fs.readFileSync(state.audioPath);
    const audioBase64 = audioBuffer.toString("base64");

    // Create transcription prompt
    const transcriptionPrompt = `
Please transcribe the following audio file completely and accurately.
Include timestamps for key sections and note any important context.
Audio format: ${state.format}
Call type: ${state.callType}

Please provide:
1. Full transcription with timestamps
2. Key topics discussed
3. Speaker identification if multiple speakers
4. Any notable pauses or interruptions
`;

    // AI: Transcribe base64-encoded audio using prompt with call type/format; returns full text transcription
    const response = await geminiModel.invoke([
      { type: "text", text: transcriptionPrompt },
      {
        type: "media",
        mimeType: "audio/mp3",
        data: audioBase64,
      },
    ]);

    const transcription = response.content;
    console.log("Transcription completed");

    return {
      ...state,
      transcription,
    };
  } catch (error) {
    console.error("Transcription failed:", error);
    return {
      ...state,
      errors: [...state.errors, `Transcription error: ${error.message}`],
    };
  }
}

// Evaluation and auditing node
async function evaluationNode(state) {
  console.log("Starting evaluation and auditing...");

  try {
    const geminiModel = initializeGemini(); // AI model instance for all Gemini calls

    // Build supporting documents context
    let supportingDocsContext = "";
    if (
      state.supportingDocumentContents &&
      Object.keys(state.supportingDocumentContents).length > 0
    ) {
      supportingDocsContext = "\n\nSupporting Documents Content:\n";
      for (const [docKey, content] of Object.entries(
        state.supportingDocumentContents,
      )) {
        supportingDocsContext += `\n--- ${docKey} ---\n${content}\n`;
      }
    }

    // Create evaluation prompt based on call type and supporting docs
    const evaluationPrompt = `
Please evaluate the following ${state.callType} call based on the transcription provided.

Call Details:
- Type: ${state.callType}
- Format: ${state.format}
  

Transcription:
${state.transcription}

${supportingDocsContext}

Please provide a comprehensive evaluation including:

1. **Overall Performance Score** (1-10): Rate the call quality
2. **Communication Quality**: Clarity, structure, empathy, and conciseness
3. **Content Alignment**: How well did the call content align with supporting documents?
4. **Outcomes**: What concrete outcomes or next steps were established?
5. **Strengths**: What was done well
6. **Areas for Improvement**: Specific recommendations
7. **Key Insights**: Important observations from the call
8. **Compliance Check**: Did the call meet ${state.callType} call standards?

Provide detailed, actionable feedback based on both the call content and supporting documentation.
`;

    // AI: Evaluate call using transcription, format, and supporting docs content; returns evaluation text
    const response = await geminiModel.invoke([
      { type: "text", text: evaluationPrompt },
    ]);

    const evaluation = response.content;
    console.log("Evaluation completed");

    return {
      ...state,
      evaluation,
    };
  } catch (error) {
    console.error("Evaluation failed:", error);
    return {
      ...state,
      errors: [...state.errors, `Evaluation error: ${error.message}`],
    };
  }
}

// Create LangGraph workflow
function createWorkflow() {
  const workflow = new StateGraph(State);

  // Add nodes
  workflow.addNode("supporting_docs", supportingDocumentsNode);
  workflow.addNode("transcription", transcriptionNode);
  workflow.addNode("evaluation", evaluationNode);

  // Define edges
  workflow.addEdge(START, "supporting_docs");
  workflow.addEdge("supporting_docs", "transcription");
  workflow.addEdge("transcription", "evaluation");
  workflow.addEdge("evaluation", END);

  return workflow.compile();
}

export { State, createWorkflow };
