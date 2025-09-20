import fs from "fs";
import path from "node:path";
import { StateGraph, START, END } from "@langchain/langgraph";
import { z } from "zod";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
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

    // Read audio file and convert to base64
    const audioBuffer = fs.readFileSync(state.audioPath);
    const audioBase64 = audioBuffer.toString("base64");

    // Best-effort mime type based on file extension
    const ext = path.extname(state.audioPath).replace(".", "").toLowerCase();
    const mimeMap = {
      mp3: "audio/mp3",
      wav: "audio/wav",
      m4a: "audio/m4a",
      aac: "audio/aac",
      flac: "audio/flac",
      ogg: "audio/ogg",
      webm: "audio/webm",
      mp4: "audio/mp4",
      m4b: "audio/m4b",
    };
    const mimeType = mimeMap[ext] || "audio/wav";

    // Structured response schema: { lines: string[] }
    const LinesObjectSchema = z.object({
      lines: z
        .array(z.string())
        .describe(
          "Array of strings. Each string must strictly follow: [<langCode>][agent|customer][HH:MM:SS][<romanized utterance>]. " +
            "langCode examples: ta (Tamil), hi (Hindi), ml (Malayalam), fr (French). " +
            "Use Latin letters only for the utterance; do NOT translate meaning (e.g., Tamil -> Tanglish).",
        ),
    });

    const structuredModel = geminiModel.withStructuredOutput(
      LinesObjectSchema,
      {
        name: "RomanizedTurnList",
      },
    );

    // Transcription prompt: diarized, romanized, strict array-of-lines JSON object
    const transcriptionPrompt = [
      'Task: Diarize and transcribe the audio, outputting ONLY a JSON object with a single key "lines" that is an array of strings.',
      "Romanize the spoken words into Latin letters (Tanglish-style if Tamil, etc.). Do NOT translate meaning.",
      "Each string MUST be formatted exactly as: [<langCode>][agent|customer][HH:MM:SS][<romanized utterance>].",
      "Rules:",
      "- <langCode>: ISO 639-1 if possible (ta, hi, ml, fr, en, etc.).",
      '- Speaker: "agent" or "customer". If unsure, infer from context; keep consistent.',
      "- Timestamp: approximate start time of the utterance in HH:MM:SS (00-padded).",
      "- Utterance: Romanized (Latin letters), no native script, no translation, no brackets inside.",
    ].join("\n");

    const response = await structuredModel.invoke([
      new SystemMessage(
        "You are an expert in phonetic transcription, transliteration and diarization. " +
          "Always output Latin script and adhere to the requested object format strictly. " +
          "Do not include explanations or markdown.",
      ),
      new HumanMessage({
        content: [
          { type: "text", text: transcriptionPrompt },
          { type: "media", mimeType, data: audioBase64 },
        ],
      }),
    ]);

    const lines = response?.lines || [];
    console.log("Transcription completed. Structured romanized lines:\n");
    for (const line of lines) console.log(line);

    // Persist transcription as a newline-joined string for downstream nodes
    const transcription = Array.isArray(lines) ? lines.join("\n") : "";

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
