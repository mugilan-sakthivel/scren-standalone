import fs from "fs";
import path from "path";
import ffmpeg from "fluent-ffmpeg";
import fetch from "node-fetch";
import { logError, logInfo } from "./logger.js";

// --- S3 Video Downloader ---

/**
 * Download the video from the provided URL.
 */
async function downloadFromUrl(videoUrl, destinationPath) {
  logInfo(`Downloading video from URL: ${videoUrl}`);

  try {
    const response = await fetch(videoUrl);
    if (!response.ok) {
      throw new Error(
        `Failed to download video: ${response.status} ${response.statusText}`,
      );
    }

    const dest = fs.createWriteStream(destinationPath);
    return new Promise((resolve, reject) => {
      response.body
        .on("error", (err) => {
          logError("Download stream error", err);
          reject(err);
        })
        .pipe(dest)
        .on("finish", () => {
          logInfo(`Successfully downloaded video to ${destinationPath}`);
          resolve(destinationPath);
        })
        .on("error", (err) => {
          logError("File write stream error", err);
          reject(err);
        });
    });
  } catch (error) {
    logError("Download failed", error);
    throw error;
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

// Extract audio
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

// Main orchestrator
async function prepareMedia(videoUrl, format) {
  const baseTmp = process.env.TMPDIR || "/tmp";
  const tempDir = path.join(baseTmp, "scren-worker-temp");
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
    logInfo(`Created temp directory: ${tempDir}`);
  }

  const inputPath = path.join(tempDir, "input_media.mp4");
  const audioPath = path.join(tempDir, "extracted_audio.mp3");

  try {
    // Download the video from the provided URL
    logInfo("Downloading video from provided URL.");
    await downloadFromUrl(videoUrl, inputPath);

    validateFile(inputPath);

    if (format === "Video" || format === "ScreenShare") {
      await extractAudioWithValidation(inputPath, audioPath);
      return audioPath;
    } else {
      logInfo("Using voice-only format, skipping audio extraction");
      return inputPath;
    }
  } catch (error) {
    logError("Media preparation failed", error);
    throw error;
  }
}

export {
  extractAudioWithValidation,
  prepareMedia,
  validateFile,
  downloadFromUrl,
};
