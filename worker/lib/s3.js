import fs from "fs";
import path from "path";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { config } from "../config/config.js";
import { logError, logInfo } from "../utils/logger.js";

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
async function downloadAllSupportingDocuments(supportingDocuments) {
  if (!supportingDocuments || supportingDocuments.length === 0) {
    logInfo("No supporting documents to download");
    return {};
  }

  const tempDir = path.join(process.cwd(), "temp");
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir);
  }

  const documents = {};

  for (const s3Key of supportingDocuments) {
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

export {
  initializeS3,
  downloadSupportingDocument,
  downloadAllSupportingDocuments,
  extractDocumentContent,
};
