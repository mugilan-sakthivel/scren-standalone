// Environment variables configuration
const config = {
  // Input: Audit ID to process
  auditId: process.env.AUDIT_ID,

  // Gemini key (unrelated to Drive); keep available for AI parts of the worker
  geminiApiKey: process.env.GEMINI_API_KEY,

  // Database
  databaseUrl: process.env.DATABASE_URL,
};

// Validate required environment variables
function validateConfig() {
  const required = ["auditId", "databaseUrl"];
  const missing = required.filter((key) => !config[key]);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`,
    );
  }

  console.log("Configuration validated successfully");
  console.log("Audit ID:", config.auditId);
  if (config.s3BucketName) {
    console.log("S3 Bucket:", config.s3BucketName);
    console.log("S3 Region:", config.s3Region);
  }
}

export { config, validateConfig };
