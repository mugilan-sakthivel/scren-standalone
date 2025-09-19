import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { config } from "../config/config.js";

/**
 * Initialize and return a Gemini chat model client.
 * One-liner: Creates a `gemini-2.5-flash` client using `GOOGLE_API_KEY` for downstream transcription/evaluation.
 */
function initializeGemini() {
  return new ChatGoogleGenerativeAI({
    modelName: "gemini-2.5-flash",
    apiKey: config.googleApiKey,
  });
}

export { initializeGemini };
