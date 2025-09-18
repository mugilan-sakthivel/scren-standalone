import "dotenv/config";

import fs from "fs";
import path from "path";

import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";

import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { StateGraph, START, END } from "@langchain/langgraph";

import { PrismaClient } from "@prisma/client";

import ffmpeg from "fluent-ffmpeg";
import fetch from "node-fetch";

// Environment variables configuration
const config = {
  // Input: video/audio URL
  videoUrl: process.env.VIDEO_URL,

  // Select: Call type (Sales / Demo / Support / Follow-up)
  callType: process.env.CALL_TYPE,

  // Select: Format (Voice-only / Video / Screen share)
  format: process.env.FORMAT,

  // Goal from UI
  goal: process.env.GOAL,

  // Upload: Supporting document(s) (S3 keys) - comma separated
  supportingDocuments:
    process.env.SUPPORTING_DOCUMENTS?.split(",").map((key) => key.trim()) || [],

  // Multiple select: Allowed behavior/style (friendly, concise, thoughtful, etc.) - comma separated
  allowedBehaviors:
    process.env.ALLOWED_BEHAVIORS?.split(",").map((behavior) =>
      behavior.trim(),
    ) || [],

  // Additional context from UI
  additionalContext: process.env.ADDITIONAL_CONTEXT,

  // API Keys and configuration
  googleApiKey: process.env.GOOGLE_API_KEY,
  langchainApiKey: process.env.LANGCHAIN_API_KEY,

  // S3/R2 Configuration
  s3BucketName: process.env.S3_BUCKET_NAME,
  s3Region: process.env.S3_REGION || "auto", // 'auto' for R2
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID,
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  s3Endpoint: process.env.S3_ENDPOINT, // For R2: https://<account-id>.r2.cloudflarestorage.com

  // Database
  databaseUrl: process.env.DATABASE_URL,
  // User association (from API layer)
  userEmail: process.env.USER_EMAIL,
};

// Validate required environment variables
function validateConfig() {
  const required = ["videoUrl", "callType", "format", "googleApiKey"];
  const missing = required.filter((key) => !config[key]);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`,
    );
  }

  // Validate call type
  if (!["Sales", "Demo", "Support", "Follow-up"].includes(config.callType)) {
    throw new Error(
      'CALL_TYPE must be one of: "Sales", "Demo", "Support", "Follow-up"',
    );
  }

  // Validate format
  if (!["Voice-only", "Video", "Screen share"].includes(config.format)) {
    throw new Error(
      'FORMAT must be one of: "Voice-only", "Video", "Screen share"',
    );
  }

  // Validate S3 configuration if supporting documents are provided
  if (config.supportingDocuments && config.supportingDocuments.length > 0) {
    const s3Required = ["s3BucketName", "s3AccessKeyId", "s3SecretAccessKey"];
    const missingS3 = s3Required.filter((key) => !config[key]);

    if (missingS3.length > 0) {
      throw new Error(
        `Missing S3 configuration for supporting documents: ${missingS3.join(", ")}`,
      );
    }

    // Validate that all supporting documents are TXT files
    const invalidFiles = config.supportingDocuments.filter(
      (doc) => !doc.toLowerCase().endsWith(".txt"),
    );
    if (invalidFiles.length > 0) {
      throw new Error(
        `Only .txt files are supported for supporting documents. Invalid files: ${invalidFiles.join(", ")}`,
      );
    }
  }

  console.log("Configuration validated successfully");
  console.log("Video URL:", config.videoUrl);
  console.log("Call Type:", config.callType);
  console.log("Format:", config.format);
  console.log("Supporting Documents (S3 keys):", config.supportingDocuments);
  console.log("Allowed Behaviors:", config.allowedBehaviors);
  if (config.s3BucketName) {
    console.log("S3 Bucket:", config.s3BucketName);
    console.log("S3 Region:", config.s3Region);
  }
}

// Initialize Prisma client
function initializePrisma() {
  return new PrismaClient();
}

// Initialize Gemini model
function initializeGemini() {
  return new ChatGoogleGenerativeAI({
    modelName: "gemini-1.5-pro",
    apiKey: config.googleApiKey,
  });
}

// Save audit results to database
async function saveAuditResults(
  videoUrl,
  callType,
  format,
  goal,
  behaviors,
  additionalContext,
  supportingDocs,
  transcription,
  evaluation,
  errors = [],
) {
  const prisma = initializePrisma();

  try {
    // Map UI values to database enums
    const callTypeMap = {
      Sales: "Sales",
      Demo: "Demo",
      Support: "Support",
      "Follow-up": "FollowUp",
    };

    const formatMap = {
      "Voice-only": "VoiceOnly",
      Video: "Video",
      "Screen share": "ScreenShare",
    };

    const audit = await prisma.audit.create({
      data: {
        createdByEmail: config.userEmail,
        videoUrl,
        callType: callTypeMap[callType] || "Sales",
        format: formatMap[format] || "Video",
        goal: goal || null,
        behaviors: behaviors || [],
        additionalContext: additionalContext || null,
        status: errors.length > 0 ? "FAILED" : "COMPLETED",
        errors: errors,
        transcription: transcription || null,
        evaluation: evaluation || null,
        supportingDocs: {
          create: supportingDocs.map((doc) => ({
            s3Key: doc,
            text: null, // We'll update this after processing
          })),
        },
      },
      include: {
        supportingDocs: true,
      },
    });

    console.log(`Audit saved to database with ID: ${audit.id}`);
    return audit;
  } catch (error) {
    console.error("Failed to save audit to database:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Initialize S3 client for R2
function initializeS3() {
  if (
    !config.s3AccessKeyId ||
    !config.s3SecretAccessKey ||
    !config.s3BucketName
  ) {
    throw new Error(
      "S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, and S3_BUCKET_NAME are required for supporting documents",
    );
  }

  const s3Config = {
    region: config.s3Region,
    credentials: {
      accessKeyId: config.s3AccessKeyId,
      secretAccessKey: config.s3SecretAccessKey,
    },
  };

  // If endpoint is provided (for R2), use it
  if (config.s3Endpoint) {
    s3Config.endpoint = config.s3Endpoint;
    s3Config.forcePathStyle = true; // needed for many S3-compatible providers
  }

  return new S3Client(s3Config);
}

// Download supporting document from S3
async function downloadSupportingDocument(s3Key, outputPath) {
  const s3 = initializeS3();

  const params = {
    Bucket: config.s3BucketName,
    Key: s3Key,
  };

  logInfo(`Downloading supporting document from S3: ${s3Key}`);

  try {
    const command = new GetObjectCommand(params);
    const data = await s3.send(command);
    const buffer = await data.Body.transformToByteArray();
    fs.writeFileSync(outputPath, buffer);
    logInfo(`Supporting document downloaded: ${outputPath}`);
    return outputPath;
  } catch (error) {
    logError(`S3 download for ${s3Key}`, error);
    throw new Error(
      `Failed to download supporting document ${s3Key}: ${error.message}`,
    );
  }
}

// Download all supporting documents
async function downloadAllSupportingDocuments() {
  if (!config.supportingDocuments || config.supportingDocuments.length === 0) {
    logInfo("No supporting documents to download");
    return {};
  }

  const tempDir = path.join(__dirname, "temp");
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir);
  }

  const documents = {};

  for (const s3Key of config.supportingDocuments) {
    try {
      const fileName = path.basename(s3Key);
      const outputPath = path.join(tempDir, `supporting_${fileName}`);
      await downloadSupportingDocument(s3Key, outputPath);
      documents[s3Key] = outputPath;
    } catch (error) {
      logError(`Failed to download ${s3Key}`, error);
      // Continue with other documents even if one fails
    }
  }

  return documents;
}

// Extract text content from supporting documents (for evaluation)
// NOTE: Only TXT files are supported for maximum efficiency and cost savings
async function extractDocumentContent(documents) {
  const documentContents = {};

  for (const [s3Key, filePath] of Object.entries(documents)) {
    try {
      const extension = path.extname(filePath).toLowerCase();

      if (extension === ".txt") {
        // For TXT files, read directly without AI processing
        const content = fs.readFileSync(filePath, "utf8");
        documentContents[s3Key] = content;
        logInfo(
          `Read TXT content from ${s3Key} (${content.length} characters)`,
        );
      } else {
        // Only TXT files are supported
        logError(
          `Unsupported file type: ${extension}`,
          new Error(`Only .txt files are supported. Found: ${extension}`),
        );
        documentContents[s3Key] =
          `Error: Unsupported file type ${extension}. Only .txt files are supported.`;
      }
    } catch (error) {
      logError(`Failed to extract content from ${s3Key}`, error);
      documentContents[s3Key] = `Error extracting content: ${error.message}`;
    }
  }

  return documentContents;
}

// Download video/audio from URL
async function downloadMedia(url, outputPath) {
  console.log(`Downloading media from: ${url}`);

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download media: ${response.statusText}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(outputPath, buffer);
  console.log(`Media downloaded to: ${outputPath}`);
  return outputPath;
}

// Enhanced error handling and logging
function logError(context, error) {
  const timestamp = new Date().toISOString();
  console.error(`[${timestamp}] ERROR in ${context}:`, error.message);
  if (error.stack) {
    console.error("Stack trace:", error.stack);
  }
}

function logInfo(message, data = null) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] INFO: ${message}`);
  if (data) {
    console.log("Data:", JSON.stringify(data, null, 2));
  }
}

// Validate file exists and is readable
function validateFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`File does not exist: ${filePath}`);
  }

  const stats = fs.statSync(filePath);
  if (stats.size === 0) {
    throw new Error(`File is empty: ${filePath}`);
  }

  logInfo(`File validated: ${filePath} (${stats.size} bytes)`);
}

// Enhanced download with retry logic
async function downloadMediaWithRetry(url, outputPath, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      logInfo(`Download attempt ${attempt}/${maxRetries} for: ${url}`);
      await downloadMedia(url, outputPath);
      validateFile(outputPath);
      return outputPath;
    } catch (error) {
      logError(`Download attempt ${attempt}`, error);
      if (attempt === maxRetries) {
        throw new Error(
          `Failed to download after ${maxRetries} attempts: ${error.message}`,
        );
      }
      // Wait before retry
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
}

// (Removed legacy extractAudio in favor of extractAudioWithValidation)

// Enhanced extract audio with validation
function extractAudioWithValidation(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    logInfo("Starting audio extraction...");

    ffmpeg(inputPath)
      .audioCodec("libmp3lame")
      .audioBitrate(128)
      .audioChannels(1)
      .audioFrequency(16000)
      .format("mp3")
      .output(outputPath)
      .on("progress", (progress) => {
        logInfo(`Extraction progress: ${progress.percent}% done`);
      })
      .on("end", () => {
        logInfo("Audio extraction completed");
        validateFile(outputPath);
        resolve(outputPath);
      })
      .on("error", (err) => {
        logError("Audio extraction", err);
        reject(new Error(`Audio extraction failed: ${err.message}`));
      })
      .run();
  });
}

// Prepare media for processing
async function prepareMedia() {
  const tempDir = path.join(__dirname, "temp");
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir);
    logInfo(`Created temp directory: ${tempDir}`);
  }

  const inputPath = path.join(tempDir, "input_media");
  const audioPath = path.join(tempDir, "extracted_audio.mp3");

  try {
    // Download the media with retry
    await downloadMediaWithRetry(config.videoUrl, inputPath);
    validateFile(inputPath);

    // Extract audio if it's a video
    if (config.format === "Video" || config.format === "Screen share") {
      await extractAudioWithValidation(inputPath, audioPath);
      return audioPath;
    } else {
      // For voice-only, assume it's already audio
      logInfo("Using voice-only format, skipping audio extraction");
      return inputPath;
    }
  } catch (error) {
    logError("Media preparation", error);
    throw error;
  }
}

// Define the state structure for LangGraph
const State = {
  audioPath: null,
  transcription: null,
  evaluation: null,
  callType: null,
  format: null,
  supportingDocuments: null, // S3 keys
  supportingDocumentPaths: null, // Local file paths
  supportingDocumentContents: null, // Extracted text content
  allowedBehaviors: null,
  errors: [],
};

// Supporting documents processing node
async function supportingDocumentsNode(state) {
  logInfo("Processing supporting documents...");

  try {
    // Download supporting documents from S3
    const documentPaths = await downloadAllSupportingDocuments();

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
    const geminiModel = initializeGemini();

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

    // Use Gemini for transcription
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
    const geminiModel = initializeGemini();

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

    // Create evaluation prompt based on call type and behaviors
    const evaluationPrompt = `
Please evaluate the following ${state.callType} call based on the transcription provided.

Call Details:
- Type: ${state.callType}
- Format: ${state.format}
- Required behaviors: ${state.allowedBehaviors.join(", ")}

Transcription:
${state.transcription}

${supportingDocsContext}

Please provide a comprehensive evaluation including:

1. **Overall Performance Score** (1-10): Rate the call quality
2. **Behavior Analysis**: How well did the speaker adhere to required behaviors (${state.allowedBehaviors.join(", ")})
3. **Content Alignment**: How well did the call content align with supporting documents?
4. **Strengths**: What was done well
5. **Areas for Improvement**: Specific recommendations
6. **Key Insights**: Important observations from the call
7. **Compliance Check**: Did the call meet ${state.callType} call standards?

Provide detailed, actionable feedback based on both the call content and supporting documentation.
`;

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

// Main execution function
async function main() {
  try {
    console.log("Starting video audit process...");

    // Validate configuration
    validateConfig();

    // Prepare media for processing
    console.log("Preparing media...");
    const audioPath = await prepareMedia();

    // Create workflow
    const workflow = createWorkflow();

    // Prepare initial state
    const initialState = {
      audioPath,
      transcription: null,
      evaluation: null,
      callType: config.callType,
      format: config.format,
      supportingDocuments: config.supportingDocuments,
      supportingDocumentPaths: null,
      supportingDocumentContents: null,
      allowedBehaviors: config.allowedBehaviors,
      errors: [],
    };

    // Execute the workflow
    console.log("Executing LangGraph workflow...");
    const result = await workflow.invoke(initialState);

    // Handle results
    if (result.errors && result.errors.length > 0) {
      console.error("Workflow completed with errors:", result.errors);
    }

    if (result.transcription) {
      console.log("\n=== TRANSCRIPTION ===");
      console.log(result.transcription);
    }

    if (result.evaluation) {
      console.log("\n=== EVALUATION & AUDITING ===");
      console.log(result.evaluation);
    }

    // Save results to database
    console.log("Saving audit results to database...");
    await saveAuditResults(
      config.videoUrl,
      config.callType,
      config.format,
      config.goal,
      config.allowedBehaviors,
      config.additionalContext,
      config.supportingDocuments,
      result.transcription,
      result.evaluation,
      result.errors || [],
    );

    // Cleanup temp files
    const tempDir = path.join(__dirname, "temp");
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      console.log("Temporary files cleaned up");
    }

    console.log("Process completed successfully");
  } catch (error) {
    console.error("Error in main process:", error.message);
    process.exit(1);
  }
}

// Export for testing
export {
  config,
  validateConfig,
  initializeGemini,
  initializeS3,
  downloadSupportingDocument,
  downloadAllSupportingDocuments,
  extractDocumentContent,
  extractAudioWithValidation,
};

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
