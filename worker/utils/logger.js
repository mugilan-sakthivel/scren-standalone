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

export { logError, logInfo };
