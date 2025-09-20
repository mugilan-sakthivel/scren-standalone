import { ChatGoogleGenerativeAI } from "@langchain/google-genai";

/**
 * Initialize and return a Gemini chat model client.
 * Uses the GEMINI_API_KEY environment variable.
 */
export function initializeGemini() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set in environment variables.");
  }

  return new ChatGoogleGenerativeAI({
    model: "gemini-1.5-flash-latest",
    apiKey,
  });
}
