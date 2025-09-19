import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

function initializeS3() {
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  const bucketName = process.env.S3_BUCKET_NAME;
  const region = process.env.S3_REGION || "auto";
  const endpoint = process.env.S3_ENDPOINT;

  if (!accessKeyId || !secretAccessKey || !bucketName) {
    throw new Error(
      "S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, and S3_BUCKET_NAME are required",
    );
  }

  const s3Config: any = {
    region,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  };

  // If endpoint is provided (for R2), use it
  if (endpoint) {
    s3Config.endpoint = endpoint;
    s3Config.forcePathStyle = true; // needed for many S3-compatible providers
  }

  return new S3Client(s3Config);
}

export async function uploadFileToS3(file: File, key: string): Promise<string> {
  const s3 = initializeS3();
  const bucketName = process.env.S3_BUCKET_NAME!;

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const params = {
    Bucket: bucketName,
    Key: key,
    Body: buffer,
    ContentType: file.type,
  };

  const command = new PutObjectCommand(params);
  await s3.send(command);

  return key;
}
