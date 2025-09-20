import fs from "node:fs/promises";
import path from "node:path";
import { StateGraph, START, END } from "@langchain/langgraph";
import { z } from "zod";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { logError, logInfo } from "./utils/logger.js";
import { downloadAllFiles, extractDocumentContent } from "./lib/s3.js";
import { initializeGemini } from "./lib/gemini.js";

// New AI pipeline overview:
// - supportingDocumentsNode: downloads and reads TXT docs from S3 (no AI)
// - transcriptionNode: Gemini -> structured romanized diarized lines array
// - analysisNode: Gemini -> answers to configured questions (boolean/enum)
// - feedbackNode: Gemini -> objective, actionable coaching feedback (3 items)

// Question schema used in analysis
const QuestionSchema = z.object({
  question: z.string(),
  type: z.enum(["boolean", "enum", "text"]),
  labels: z.array(z.string()).default([]),
});

// Define the state structure for LangGraph (Zod schema)
const State = z.object({
  audioPath: z.string(),
  callType: z.string(),
  format: z.string(),

  // Transcript as array and joined string for DB
  lines: z.array(z.string()).nullable(),
  transcription: z.string().nullable(),

  // Analysis and feedback objects (stored as JSON string in evaluation)
  analysisQuestions: z.array(QuestionSchema).default([]),
  analysisContext: z.string().default(""),
  analysis: z
    .object({ answers: z.array(z.any()) })
    .nullable()
    .default(null),
  feedback: z
    .object({ actionable: z.array(z.any()) })
    .nullable()
    .default(null),
  evaluation: z.string().nullable(),

  // Supporting docs
  supportingDocuments: z.array(z.string()).nullable(), // S3 keys
  supportingDocumentPaths: z.record(z.string()).nullable(), // Local file paths
  supportingDocumentContents: z.record(z.string()).nullable(), // Extracted text content

  errors: z.array(z.string()),
});

// Supporting documents processing node (download + plain-text extraction)
async function supportingDocumentsNode(state) {
  logInfo("Processing supporting documents...");

  try {
    // Download supporting documents from S3
    const documentPaths = await downloadAllFiles(state.supportingDocuments);

    // Extract content from documents (TXT only)
    const documentContents = await extractDocumentContent(documentPaths);

    return {
      ...state,
      supportingDocumentPaths: documentPaths,
      supportingDocumentContents: documentContents,
    };
  } catch (error) {
    logError("Supporting documents processing", error);
    return {
      ...state,
      errors: [
        ...state.errors,
        `Supporting documents error: ${error?.message || String(error)}`,
      ],
      supportingDocumentPaths: {},
      supportingDocumentContents: {},
    };
  }
}

// Transcription node -> structured romanized diarized lines
async function transcriptionNode(state) {
  logInfo("Starting transcription (structured romanized lines)...");

  try {
    const geminiModel = initializeGemini();

    // Read audio file and convert to base64
    const abs = path.isAbsolute(state.audioPath)
      ? state.audioPath
      : path.resolve(process.cwd(), state.audioPath);
    const data = await fs.readFile(abs);
    const audioBase64 = data.toString("base64");

    // Best-effort mime type based on file extension
    const ext = path.extname(abs).replace(".", "").toLowerCase();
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

    const lines = Array.isArray(response?.lines) ? response.lines : [];
    logInfo(`Transcription completed with ${lines.length} lines.`);

    const transcription = lines.join("\n");

    return {
      ...state,
      lines,
      transcription,
    };
  } catch (error) {
    console.error("Transcription failed:", error);
    return {
      ...state,
      errors: [
        ...state.errors,
        `Transcription error: ${error?.message || String(error)}`,
      ],
    };
  }
}

// Analysis node -> answer questions based on transcript + context
async function analysisNode(state) {
  logInfo("Starting analysis against configured questions...");
  try {
    const geminiModel = initializeGemini();

    // Structured output schema for answers (position-aligned)
    const AnswersSchema = z.object({
      answers: z.array(
        z.object({
          question: z.string().describe("Original question text"),
          type: z.enum(["boolean", "enum", "text"]).describe("Question type"),
          answer: z
            .string()
            .describe(
              "If type is enum/boolean: must be one of provided labels. If text: short free-text answer.",
            ),
          justification: z
            .string()
            .describe(
              "One or two sentences citing specific evidence with timestamps and speakers (e.g., [00:00:05] agent ...)",
            ),
        }),
      ),
    });

    const structuredModel = geminiModel.withStructuredOutput(AnswersSchema, {
      name: "CallAnalysisAnswers",
    });

    const transcriptBlock = Array.isArray(state.lines)
      ? state.lines.join("\n")
      : state.transcription || "";

    // Build a questions description to strongly constrain label choices
    const questions = state.analysisQuestions || [];
    const questionsBlock = questions
      .map((q, idx) => {
        const labelList = (q.labels || []).map((l) => `"${l}"`).join(", ");
        const labelsLine =
          q.type === "text" ? "labels=[free-text]" : `labels=[${labelList}]`;
        return `${idx + 1}.\n   type=${q.type}\n   ${labelsLine}\n   text=${q.question}`;
      })
      .join("\n\n");

    // Build context including supporting docs content if available
    let contextBlock = state.analysisContext || "";
    if (
      state.supportingDocumentContents &&
      Object.keys(state.supportingDocumentContents).length > 0
    ) {
      contextBlock += "\n\nSupporting Documents Content:\n";
      for (const [docKey, content] of Object.entries(
        state.supportingDocumentContents,
      )) {
        contextBlock += `\n--- ${docKey} ---\n${content}\n`;
      }
    }

    const analysisInstructions = [
      "You are a call QA analyst. Analyze the following call transcript lines.",
      "Important:",
      "- The transcript lines are romanized (Latin letters) and include language codes, speakers, and timestamps.",
      "- For enum/boolean questions: strictly answer using ONLY one of the provided labels.",
      "- For text questions: provide a concise free-text answer (respect any character limit implicitly).",
      "- If evidence is ambiguous, pick the closest label from the provided list. Do not invent new labels.",
      "- Provide a concise justification that points to specific evidence, including timestamps and speakers when possible.",
    ].join("\n");

    const response = await structuredModel.invoke([
      new SystemMessage(
        "You are precise and conservative. You always adhere to schemas and choose answers strictly from allowed labels.",
      ),
      new HumanMessage({
        content: [
          {
            type: "text",
            text: `${analysisInstructions}\n\nContext:\n${contextBlock}`,
          },
          { type: "text", text: `\n\nQuestions:\n${questionsBlock}` },
          {
            type: "text",
            text: `\n\nTranscript lines (format [lang][speaker][HH:MM:SS][utterance]):\n${transcriptBlock}`,
          },
        ],
      }),
    ]);

    // Post-validation: align by position or question text, enforce labels
    const cleaned = (response.answers || []).map((a, i) => {
      const q =
        questions[i] || questions.find((qq) => qq.question === a.question);
      const allowed = q?.labels || [];
      const normalized = (a.answer || "").trim();
      let finalAnswer = normalized;
      const typ = (a.type || q?.type || "enum").toLowerCase();
      if (typ === "enum" || typ === "boolean") {
        finalAnswer = allowed.includes(normalized)
          ? normalized
          : (allowed[0] ?? normalized);
      }
      return {
        question: a.question || q?.question || `Q${i + 1}`,
        type: a.type || q?.type || "enum",
        answer: finalAnswer,
        justification: a.justification || "",
      };
    });

    const analysis = { answers: cleaned };
    logInfo("Analysis completed");

    return { ...state, analysis };
  } catch (error) {
    console.error("Analysis failed:", error);
    return {
      ...state,
      errors: [
        ...state.errors,
        `Analysis error: ${error?.message || String(error)}`,
      ],
    };
  }
}

// Feedback node -> objective actionable coaching (3 items)
async function feedbackNode(state) {
  logInfo("Starting coaching feedback generation...");
  try {
    const geminiModel = initializeGemini();

    const FeedbackSchema = z.object({
      actionable: z
        .array(
          z.object({
            title: z
              .string()
              .describe(
                'Short, specific behavior to improve (e.g., "Confirm customer name within first 15s")',
              ),
            recommendation: z
              .string()
              .describe(
                "Concrete next-time instruction, imperative voice, no subjectivity.",
              ),
            evidence: z
              .string()
              .describe(
                "Quote or reference transcript with timestamps/speakers showing the issue (e.g., [00:00:12] agent ...).",
              ),
            priority: z
              .enum(["high", "medium", "low"]) // impact to CX/compliance/outcome
              .describe("Priority of the recommendation"),
            metric: z
              .string()
              .optional()
              .describe(
                'Optional measurable indicator to track (e.g., "Greeting within 10s").',
              ),
          }),
        )
        .min(1)
        .describe("Return exactly 3 items."),
    });

    const structuredModel = geminiModel.withStructuredOutput(FeedbackSchema, {
      name: "AgentCoachingFeedback",
    });

    const transcriptBlock = Array.isArray(state.lines)
      ? state.lines.join("\n")
      : state.transcription || "";
    const analysisBlock = state.analysis
      ? JSON.stringify(state.analysis, null, 2)
      : "";

    const coachingInstructions = [
      "You are a call coaching assistant. Produce objective, actionable feedback for the agent.",
      "Requirements:",
      '- Focus on observable behaviors. Avoid subjective language (no "seems", "maybe", "felt").',
      "- Each actionable item must include a clear recommendation and evidence from the transcript with timestamps/speakers.",
      "- Examples should use romanized style consistent with the transcript when quoting or suggesting phrasing.",
    ].join("\n");

    const response = await structuredModel.invoke([
      new SystemMessage(
        "You produce concise, objective, schema-compliant coaching feedback.",
      ),
      new HumanMessage({
        content: [
          {
            type: "text",
            text: `${coachingInstructions}\n\nContext:\n${state.analysisContext || ""}`,
          },
          state.analysis
            ? {
                type: "text",
                text: `\n\nPrior analysis (for reference):\n${analysisBlock}`,
              }
            : { type: "text", text: "" },
          { type: "text", text: `\n\nTranscript lines:\n${transcriptBlock}` },
        ].filter(Boolean),
      }),
    ]);

    const actionable = Array.isArray(response.actionable)
      ? response.actionable.slice(0, 3)
      : [];

    const feedback = { actionable };
    const combined = { answers: state.analysis?.answers || [], feedback };
    const evaluation = JSON.stringify(combined, null, 2);

    logInfo("Feedback generation completed");
    return { ...state, feedback, evaluation };
  } catch (error) {
    console.error("Feedback generation failed:", error);
    return {
      ...state,
      errors: [
        ...state.errors,
        `Feedback error: ${error?.message || String(error)}`,
      ],
    };
  }
}

// Create LangGraph workflow
function createWorkflow() {
  const workflow = new StateGraph(State);

  // Add nodes
  workflow.addNode("supporting_docs", supportingDocumentsNode);
  // Note: Node names must not collide with state attribute (channel) names
  workflow.addNode("transcribe", transcriptionNode);
  workflow.addNode("analyze", analysisNode);
  workflow.addNode("generate_feedback", feedbackNode);

  // Define edges
  workflow.addEdge(START, "supporting_docs");
  workflow.addEdge("supporting_docs", "transcribe");
  workflow.addEdge("transcribe", "analyze");
  workflow.addEdge("analyze", "generate_feedback");
  workflow.addEdge("generate_feedback", END);

  return workflow.compile();
}

export { State, createWorkflow };
