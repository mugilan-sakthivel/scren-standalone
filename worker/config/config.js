// Environment variables configuration
const config = {
  // Input: Audit ID to process
  auditId: process.env.AUDIT_ID,

  // Gemini key (unrelated to Drive); keep available for AI parts of the worker
  geminiApiKey: process.env.GEMINI_API_KEY,

  // Google Drive Service Account
  gcloudServiceAccountEmail:
    process.env.GCLOUD_LABS_SERVICE_ACCOUNT_CLIENT_EMAIL,
  gcloudServiceAccountPrivateKey:
    process.env.GCLOUD_LABS_SERVICE_ACCOUNT_PRIVATE_KEY
      // Convert escaped newlines ("\n") into real newlines
      ?.replace(/\\n/g, "\n"),

  // Optional: GCP project identifiers for quota/billing headers

  // S3/R2 Configuration
  s3BucketName: process.env.S3_BUCKET_NAME,
  s3Region: process.env.S3_REGION || "auto", // 'auto' for R2
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID,
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  s3Endpoint: process.env.S3_ENDPOINT, // For R2: https://<account-id>.r2.cloudflarestorage.com

  // Database
  databaseUrl: process.env.DATABASE_URL,
};

// Validate required environment variables
function validateConfig() {
  // GOOGLE_API_KEY is not required for Service Account Drive access
  const required = ["auditId", "databaseUrl"];
  const missing = required.filter((key) => !config[key]);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`,
    );
  }

  if (
    config.gcloudServiceAccountEmail &&
    config.gcloudServiceAccountPrivateKey
  ) {
    console.log("Google Drive Service Account credentials loaded.");
    console.log(`Using Service Account: ${config.gcloudServiceAccountEmail}`);
  } else {
    console.log(
      "Google Drive Service Account credentials not found. Downloads from Google Drive will fail.",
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
