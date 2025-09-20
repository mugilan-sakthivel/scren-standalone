import fs from "fs";
import path from "path";
import ffmpeg from "fluent-ffmpeg";
import { google } from "googleapis";
import { config } from "../config/config.js";
import { logError, logInfo } from "./logger.js";

// --- Service Account-based Google Drive Downloader ---

/**
 * Checks if a URL is a Google Drive URL.
 */
function isGoogleDriveUrl(url) {
  return typeof url === "string" && url.includes("drive.google.com");
}

/**
 * Extract the Google Drive file ID from common URL formats.
 */
function getDriveFileId(url) {
  const patterns = [
    /https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/,
    /https:\/\/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/,
    /https:\/\/drive\.google\.com\/uc\?(?:export=[^&]*&)?id=([a-zA-Z0-9_-]+)/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  try {
    const u = new URL(url);
    if (u.hostname.endsWith("drive.google.com")) {
      const id = u.searchParams.get("id");
      if (id) return id;
    }
  } catch {}
  return null;
}

/**
 * Download a file from Google Drive using a Service Account.
 */
async function downloadFromGoogleDrive(fileId, destinationPath) {
  logInfo(
    `Downloading from Google Drive using Service Account. File ID: ${fileId}`,
  );

  if (
    !config.gcloudServiceAccountEmail ||
    !config.gcloudServiceAccountPrivateKey
  ) {
    throw new Error(
      "Google Service Account credentials are not configured in the environment.",
    );
  }

  logInfo(`Using Service Account: ${config.gcloudServiceAccountEmail}`);
  if (config.quotaProjectId)
    logInfo(`Using quota project: ${config.quotaProjectId}`);
  if (config.gcloudProjectId)
    logInfo(`Using client project: ${config.gcloudProjectId}`);

  const googleAuth = new google.auth.GoogleAuth({
    credentials: {
      client_email: config.gcloudServiceAccountEmail,
      private_key: config.gcloudServiceAccountPrivateKey,
    },
    scopes: ["https://www.googleapis.com/auth/drive"],
    projectId: config.gcloudProjectId,
    quotaProjectId: config.quotaProjectId,
  });
  const authClient = await googleAuth.getClient();
  const drive = google.drive({ version: "v3", auth: authClient });

  // Preflight metadata
  let metaData = null;
  try {
    const meta = await drive.files.get({
      fileId,
      fields:
        "id,name,mimeType,size,owners(emailAddress),permissions(emailAddress,role,type),capabilities(canDownload),contentRestrictions(readOnly,reason),copyRequiresWriterPermission,driveId,shared,trashed,spaces,parents",
      supportsAllDrives: true,
    });
    metaData = meta.data;
    const d = metaData;
    logInfo(
      `GDrive file: name='${d.name}', mimeType='${d.mimeType}', size='${d.size || "unknown"}', canDownload=${d.capabilities?.canDownload}, shared=${d.shared}, trashed=${d.trashed}, spaces=${d.spaces}`,
    );
    if (Array.isArray(d.contentRestrictions) && d.contentRestrictions.length) {
      logInfo(`Content restrictions: ${JSON.stringify(d.contentRestrictions)}`);
    }
    if (d.copyRequiresWriterPermission) {
      logInfo(
        "copyRequiresWriterPermission is enabled; downloads may be restricted by owner policy.",
      );
    }
    if (d.driveId) {
      logInfo(
        `Shared Drive detected. driveId=${d.driveId}. Ensure the Service Account is a member of this drive with at least Viewer.`,
      );
    }
  } catch (e) {
    const status = e.response?.status;
    const data = e.response?.data;
    const reason = Array.isArray(data?.error?.errors)
      ? data.error.errors.map((er) => er.reason).join(",")
      : undefined;
    const message = data?.error?.message || e.message;

    if (status === 403 && /unregistered callers/i.test(message)) {
      logError(
        "Drive API rejected call as unregistered. Ensure Drive API + billing enabled on the quota project (GOOGLE_CLOUD_QUOTA_PROJECT) and the Service Account has serviceUsageConsumer on it.",
        new Error(`status=${status}; reason=${reason}; msg=${message}`),
      );
    } else {
      logError(
        "Preflight metadata access failed. Check sharing and Shared Drive membership for the Service Account.",
        new Error(
          `status=${status}; reason=${reason}; sa=${config.gcloudServiceAccountEmail}; body=${message}`,
        ),
      );
    }
    throw e;
  }

  // Google Workspace file export
  const isApps = metaData?.mimeType?.startsWith("application/vnd.google-apps");
  if (isApps) {
    const appsType = metaData.mimeType;
    const pickExportMimeType = (t) => {
      switch (t) {
        case "application/vnd.google-apps.document":
          return { mimeType: "application/pdf" };
        case "application/vnd.google-apps.spreadsheet":
          return { mimeType: "text/csv" };
        case "application/vnd.google-apps.presentation":
          return { mimeType: "application/pdf" };
        case "application/vnd.google-apps.drawing":
          return { mimeType: "image/png" };
        default:
          return { mimeType: "application/pdf" };
      }
    };
    const { mimeType } = pickExportMimeType(appsType);
    logInfo(
      `Google Apps file detected (${appsType}). Exporting as ${mimeType}.`,
    );

    try {
      const response = await drive.files.export(
        { fileId, mimeType, supportsAllDrives: true },
        { responseType: "stream" },
      );
      const dest = fs.createWriteStream(destinationPath);
      return new Promise((resolve, reject) => {
        response.data
          .on("error", (err) => {
            logError("Google Drive export stream error", err);
            reject(err);
          })
          .pipe(dest)
          .on("finish", () => {
            logInfo(`Successfully exported file to ${destinationPath}`);
            resolve(destinationPath);
          })
          .on("error", (err) => {
            logError("File write stream error", err);
            reject(err);
          });
      });
    } catch (e) {
      const status = e.response?.status;
      const data = e.response?.data;
      const reason = Array.isArray(data?.error?.errors)
        ? data.error.errors.map((er) => er.reason).join(",")
        : undefined;
      const message = data?.error?.message || e.message;
      logError(
        "Export failed",
        new Error(`status=${status}; reason=${reason}; body=${message}`),
      );
      throw e;
    }
  }

  // Binary download for blob types
  try {
    const response = await drive.files.get(
      { fileId, alt: "media", supportsAllDrives: true, acknowledgeAbuse: true },
      { responseType: "stream" },
    );

    const dest = fs.createWriteStream(destinationPath);

    return new Promise((resolve, reject) => {
      response.data
        .on("error", (err) => {
          logError("Google Drive download stream error", err);
          reject(err);
        })
        .pipe(dest)
        .on("finish", () => {
          logInfo(`Successfully downloaded file to ${destinationPath}`);
          resolve(destinationPath);
        })
        .on("error", (err) => {
          logError("File write stream error", err);
          reject(err);
        });
    });
  } catch (e) {
    const status = e.response?.status;
    const data = e.response?.data;
    const reason = Array.isArray(data?.error?.errors)
      ? data.error.errors.map((er) => er.reason).join(",")
      : undefined;
    const message = data?.error?.message || e.message;

    if (status === 403 || status === 404) {
      if (metaData?.driveId) {
        logInfo(
          `Download blocked. File is in Shared Drive ${metaData.driveId}. Confirm Service Account membership on that drive.`,
        );
      }
      logError(
        "Download failed",
        new Error(`status=${status}; reason=${reason}; body=${message}`),
      );
    }
    throw e;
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

  const inputPath = path.join(tempDir, "input_media");
  const audioPath = path.join(tempDir, "extracted_audio.mp3");

  try {
    if (isGoogleDriveUrl(videoUrl)) {
      logInfo("Detected Google Drive URL, using Service Account downloader.");
      const fileId = getDriveFileId(videoUrl);
      if (!fileId)
        throw new Error("Could not extract Google Drive File ID from URL.");
      await downloadFromGoogleDrive(fileId, inputPath);
    } else {
      throw new Error("Only Google Drive URLs are supported by this worker.");
    }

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
  isGoogleDriveUrl,
  downloadFromGoogleDrive,
  getDriveFileId,
};
