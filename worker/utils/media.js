import fs from "fs";
import path from "path";
import ffmpeg from "fluent-ffmpeg";
import fetch from "node-fetch";
import { logError, logInfo } from "./logger.js";

// Convert Google Drive sharing URL to direct download URL
function convertGoogleDriveUrl(url) {
  // If it's already a direct download URL, return as is
  if (
    url.includes("drive.google.com/uc?") ||
    url.includes("docs.google.com/uc?")
  ) {
    return url;
  }

  // Handle different Google Drive URL formats
  const patterns = [
    // https://drive.google.com/file/d/FILE_ID/view?usp=sharing
    /https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)\/view/,
    // https://drive.google.com/open?id=FILE_ID
    /https:\/\/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      const fileId = match[1];
      return `https://drive.google.com/uc?export=download&id=${fileId}`;
    }
  }

  // Not a Google Drive URL, return as is
  return url;
}

// Check if URL is a Google Drive URL
function isGoogleDriveUrl(url) {
  return url.includes("drive.google.com") || url.includes("docs.google.com");
}

// Download video/audio from URL with Google Drive support
async function downloadMedia(url, outputPath) {
  logInfo(`Downloading media from: ${url}`);

  // Convert Google Drive URLs to direct download format
  const downloadUrl = convertGoogleDriveUrl(url);
  if (downloadUrl !== url) {
    logInfo(`Converted Google Drive URL to: ${downloadUrl}`);
  }

  // Set headers to handle Google Drive downloads
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
  };

  // For Google Drive, we might need to handle confirmation
  if (downloadUrl.includes("drive.google.com/uc?")) {
    headers["Referer"] = "https://drive.google.com/";
  }

  const response = await fetch(downloadUrl, { headers });

  if (!response.ok) {
    throw new Error(
      `Failed to download media: ${response.status} ${response.statusText}`,
    );
  }

  // Handle Google Drive's confirmation page for large files
  const contentType = response.headers.get("content-type");
  const contentDisposition = response.headers.get("content-disposition");

  if (contentType && contentType.includes("text/html")) {
    const html = await response.text();

    // Check if this is Google Drive's confirmation page
    if (
      html.includes("download_warning") ||
      html.includes("uc-download-link") ||
      html.includes("confirm=")
    ) {
      logInfo(
        "Detected Google Drive confirmation page, attempting to get direct download link...",
      );

      // Try to extract the confirmation token from the HTML
      const confirmMatch = html.match(/confirm=([a-zA-Z0-9_-]+)/);
      if (confirmMatch) {
        const confirmToken = confirmMatch[1];
        const confirmUrl = `${downloadUrl}&confirm=${confirmToken}`;
        logInfo("Retrying with confirmation token...");

        const confirmResponse = await fetch(confirmUrl, {
          headers: {
            ...headers,
            Referer: downloadUrl,
          },
        });

        if (!confirmResponse.ok) {
          throw new Error(
            `Failed to download with confirmation: ${confirmResponse.status} ${confirmResponse.statusText}`,
          );
        }

        // Check if we still got HTML (might need different approach)
        const confirmContentType = confirmResponse.headers.get("content-type");
        if (confirmContentType && confirmContentType.includes("text/html")) {
          throw new Error(
            "Still receiving HTML after confirmation. The file might be too large or access might be restricted.",
          );
        }

        const buffer = Buffer.from(await confirmResponse.arrayBuffer());
        fs.writeFileSync(outputPath, buffer);
        logInfo(`Media downloaded to: ${outputPath} (${buffer.length} bytes)`);
        return outputPath;
      }
    }

    // Check for common Google Drive error messages
    if (html.includes("Sorry, you can't view or download this file")) {
      throw new Error(
        "Google Drive file is not publicly accessible. Please make sure the file is shared publicly.",
      );
    }

    if (html.includes("This item has been flagged")) {
      throw new Error(
        "Google Drive file has been flagged as inappropriate and cannot be downloaded.",
      );
    }

    throw new Error(
      "Received HTML response instead of media file. The file might not be publicly accessible or the URL might be invalid.",
    );
  }

  // Validate content type for media files
  if (
    contentType &&
    !contentType.includes("video/") &&
    !contentType.includes("audio/") &&
    !contentType.includes("application/octet-stream")
  ) {
    logInfo(`Unexpected content type: ${contentType}. Proceeding anyway...`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(outputPath, buffer);
  logInfo(`Media downloaded to: ${outputPath} (${buffer.length} bytes)`);
  return outputPath;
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

// Enhanced download with retry logic and Google Drive support
async function downloadMediaWithRetry(url, outputPath, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      logInfo(`Download attempt ${attempt}/${maxRetries} for: ${url}`);
      await downloadMedia(url, outputPath);
      validateFile(outputPath);
      return outputPath;
    } catch (error) {
      logError(`Download attempt ${attempt}`, error);

      // If it's the last attempt, throw the error
      if (attempt === maxRetries) {
        throw new Error(
          `Failed to download after ${maxRetries} attempts: ${error.message}`,
        );
      }

      // For Google Drive specific errors, we might want different retry logic
      if (error.message.includes("publicly accessible")) {
        logError("File appears to be private or not publicly accessible");
        throw error; // Don't retry for access issues
      }

      // Wait before retry with exponential backoff
      const waitTime = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
      logInfo(`Waiting ${waitTime}ms before retry...`);
      await new Promise((resolve) => setTimeout(resolve, waitTime));
    }
  }
}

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

// Prepare media for processing with enhanced Google Drive support
async function prepareMedia(videoUrl, format) {
  const tempDir = path.join(process.cwd(), "temp");
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir);
    logInfo(`Created temp directory: ${tempDir}`);
  }

  const inputPath = path.join(tempDir, "input_media");
  const audioPath = path.join(tempDir, "extracted_audio.mp3");

  try {
    // Log URL type for debugging
    if (isGoogleDriveUrl(videoUrl)) {
      logInfo(
        "Detected Google Drive URL - will convert to direct download format",
      );
    } else {
      logInfo("Processing regular URL");
    }

    // Download the media with retry
    await downloadMediaWithRetry(videoUrl, inputPath);
    validateFile(inputPath);

    // Extract audio if it's a video
    if (format === "Video" || format === "ScreenShare") {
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

export {
  downloadMedia,
  downloadMediaWithRetry,
  extractAudioWithValidation,
  prepareMedia,
  validateFile,
  convertGoogleDriveUrl,
  isGoogleDriveUrl,
};
