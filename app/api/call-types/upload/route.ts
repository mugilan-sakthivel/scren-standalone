import { NextResponse } from "next/server";
import { auth } from "@/auth";
import prisma from "@/app/lib/prisma";
import {
  S3Client,
  HeadObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";

function getS3Client() {
  const region = process.env.S3_REGION || "auto";
  const endpoint = process.env.S3_ENDPOINT;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) {
    throw new Error("S3 credentials missing");
  }
  const cfg: any = {
    region,
    credentials: { accessKeyId, secretAccessKey },
  };
  if (endpoint) {
    cfg.endpoint = endpoint;
    cfg.forcePathStyle = true;
  }
  return new S3Client(cfg);
}

async function ensureUniqueKey(
  s3: S3Client,
  bucket: string,
  baseKey: string,
): Promise<{ key: string; fileName: string }> {
  const parts = baseKey.split("/");
  const fileName = parts.pop() as string;
  const prefix = parts.join("/");

  const dot = fileName.lastIndexOf(".");
  const nameOnly = dot !== -1 ? fileName.slice(0, dot) : fileName;
  const ext = dot !== -1 ? fileName.slice(dot) : "";

  let attempt = 0;
  let candidate = `${prefix}/${nameOnly}${ext}`;

  while (true) {
    try {
      await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: candidate }));
      attempt += 1;
      const suffix = `(${attempt})`;
      candidate = `${prefix}/${nameOnly}${suffix}${ext}`;
    } catch (err: any) {
      return { key: candidate, fileName: candidate.split("/").pop() as string };
    }
  }
}

export const POST = auth(async function POST(req) {
  if (!req.auth) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }

  const userEmail = req.auth.user?.email;
  if (!userEmail) {
    return NextResponse.json(
      { message: "User email not found" },
      { status: 400 },
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const callTypeId = String(formData.get("callTypeId") || "");
    const providedFileName = String(formData.get("fileName") || "");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "file is required" }, { status: 400 });
    }
    if (!callTypeId) {
      return NextResponse.json(
        { error: "callTypeId is required" },
        { status: 400 },
      );
    }

    const ct = await (prisma as any).callTypeDef.findFirst({
      where: { id: callTypeId, createdByEmail: userEmail },
      select: { id: true },
    });
    if (!ct) {
      return NextResponse.json(
        { error: "Call type not found or access denied" },
        { status: 404 },
      );
    }

    const bucket = process.env.S3_BUCKET_NAME!;
    const s3 = getS3Client();

    const safeFileName = providedFileName || file.name;
    const randomId =
      Math.random().toString(36).substring(2, 15) +
      Math.random().toString(36).substring(2, 15);
    const baseKey = `docs/call-types/${callTypeId}/${safeFileName}_${randomId}`;

    const { key, fileName } = await ensureUniqueKey(s3, bucket, baseKey);

    const arrayBuffer = await file.arrayBuffer();
    const body = Buffer.from(arrayBuffer);

    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: file.type || "application/octet-stream",
      }),
    );

    return NextResponse.json({ key, fileName });
  } catch (err) {
    console.error("Upload failed", err);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
});
