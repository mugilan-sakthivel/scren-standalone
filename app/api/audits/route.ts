import { NextRequest, NextResponse } from "next/server";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { ECSClient, RunTaskCommand } from "@aws-sdk/client-ecs";
import prisma from "@/app/lib/prisma";
import { auth } from "@/auth";

// Using shared Prisma instance

// Helper function to check user access
async function checkUserAccess(userEmail: string): Promise<boolean> {
  try {
    const userAccess = await prisma.userAccess.findUnique({
      where: { email: userEmail },
      select: { access: true },
    });
    return userAccess?.access === true;
  } catch (error) {
    console.error("Error checking user access:", error);
    return false;
  }
}

// GET /api/audits
export const GET = auth(async function GET(req) {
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

  // Check if user has access
  const hasAccess = await checkUserAccess(userEmail);
  if (!hasAccess) {
    return NextResponse.json(
      { message: "Access denied. Please request access first." },
      { status: 403 },
    );
  }

  try {
    const audits = await prisma.audit.findMany({
      where: { createdByEmail: userEmail },
      include: {
        supportingDocs: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // Transform database records to match UI expectations
    const transformedAudits = audits.map((audit: any) => ({
      id: audit.id,
      videoUrl: audit.videoUrl,
      status:
        audit.status === "COMPLETED"
          ? "Completed"
          : audit.status === "FAILED"
            ? "Failed"
            : "Processing",
      created: audit.createdAt.toISOString(),
      callType: audit.callType,
      format: audit.format,
      goal: audit.goal,
      behaviors: audit.behaviors,
      documentUrl:
        audit.supportingDocs.length > 0
          ? audit.supportingDocs[0].s3Key
          : undefined,
      transcription: audit.transcription,
      evaluation: audit.evaluation,
    }));

    return NextResponse.json(transformedAudits);
  } catch (error) {
    console.error("Failed to fetch audits:", error);
    return NextResponse.json(
      { error: "Failed to fetch audits" },
      { status: 500 },
    );
  } finally {
    // Prisma is a singleton now; do not disconnect per request
  }
});

// POST /api/audits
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

  // Check if user has access
  const hasAccess = await checkUserAccess(userEmail);
  if (!hasAccess) {
    return NextResponse.json(
      { message: "Access denied. Please request access first." },
      { status: 403 },
    );
  }

  try {
    const formData = await req.formData();

    const videoUrl = String(formData.get("videoUrl") || "");
    const callType = String(formData.get("callType") || "Sales");
    const format = String(formData.get("format") || "Video");
    const goal = String(formData.get("goal") || "");
    const behaviors = String(formData.get("behaviors") || ""); // comma-separated
    const additionalContext = String(formData.get("additionalContext") || "");
    const document = formData.get("document") as File | null;

    if (!videoUrl) {
      return NextResponse.json(
        { error: "videoUrl is required" },
        { status: 400 },
      );
    }

    // Optional: upload TXT file to S3/R2
    let uploadedS3Key: string | undefined;
    if (document) {
      const fileName = document.name;
      if (!fileName.toLowerCase().endsWith(".txt")) {
        return NextResponse.json(
          { error: "Only .txt files are supported" },
          { status: 400 },
        );
      }

      const accountBucket = process.env.S3_BUCKET_NAME!;
      if (!accountBucket) {
        return NextResponse.json(
          { error: "S3_BUCKET_NAME not configured" },
          { status: 500 },
        );
      }

      const s3Key = `audits/${Date.now()}_${fileName}`;
      const arrayBuffer = await document.arrayBuffer();
      const body = Buffer.from(arrayBuffer);

      const s3 = new S3Client({
        region: process.env.S3_REGION || "auto",
        endpoint: process.env.S3_ENDPOINT,
        credentials:
          process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
            ? {
                accessKeyId: process.env.S3_ACCESS_KEY_ID,
                secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
              }
            : undefined,
        forcePathStyle: !!process.env.S3_ENDPOINT, // needed for many S3-compatible providers
      });

      await s3.send(
        new PutObjectCommand({
          Bucket: accountBucket,
          Key: s3Key,
          Body: body,
          ContentType: "text/plain",
        }),
      );

      uploadedS3Key = s3Key;
    }

    // Trigger ECS Fargate task
    const ecsCluster =
      process.env.ECS_CLUSTER_ARN || process.env.ECS_CLUSTER_NAME;
    const taskDefinition =
      process.env.ECS_TASK_DEFINITION_ARN ||
      process.env.ECS_TASK_DEFINITION_NAME;
    const subnets = (process.env.ECS_SUBNET_IDS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const securityGroups = (process.env.ECS_SECURITY_GROUP_IDS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const launchType = (process.env.ECS_LAUNCH_TYPE || "FARGATE") as
      | "FARGATE"
      | "EC2";
    const platformVersion = process.env.ECS_PLATFORM_VERSION || "LATEST";

    if (!ecsCluster || !taskDefinition || subnets.length === 0) {
      return NextResponse.json(
        { error: "ECS configuration missing (cluster/taskDefinition/subnets)" },
        { status: 500 },
      );
    }

    const ecs = new ECSClient({
      region: process.env.AWS_REGION || "us-east-1",
    });

    // Container overrides: pass env vars the worker expects
    const containerName = process.env.ECS_CONTAINER_NAME || "app";
    const allowedBehaviors = behaviors
      .split(",")
      .map((b) => b.trim())
      .filter(Boolean)
      .join(",");

    const envVars = [
      { name: "VIDEO_URL", value: videoUrl },
      { name: "USER_EMAIL", value: userEmail },
      { name: "CALL_TYPE", value: callType },
      { name: "FORMAT", value: format },
      { name: "GOAL", value: goal },
      { name: "ALLOWED_BEHAVIORS", value: allowedBehaviors },
      {
        name: "SUPPORTING_DOCUMENTS",
        value: uploadedS3Key ? uploadedS3Key : "",
      },
      {
        name: "ADDITIONAL_CONTEXT",
        value: additionalContext,
      },
      {
        name: "GOOGLE_API_KEY",
        value: process.env.WORKER_GOOGLE_API_KEY || "",
      },
      { name: "S3_BUCKET_NAME", value: process.env.S3_BUCKET_NAME || "" },
      { name: "S3_REGION", value: process.env.S3_REGION || "auto" },
      { name: "S3_ENDPOINT", value: process.env.S3_ENDPOINT || "" },
      { name: "S3_ACCESS_KEY_ID", value: process.env.S3_ACCESS_KEY_ID || "" },
      {
        name: "S3_SECRET_ACCESS_KEY",
        value: process.env.S3_SECRET_ACCESS_KEY || "",
      },
      { name: "DATABASE_URL", value: process.env.DATABASE_URL || "" },
    ].filter((e) => e.value !== undefined);

    const runTask = await ecs.send(
      new RunTaskCommand({
        cluster: ecsCluster,
        taskDefinition,
        launchType,
        platformVersion,
        networkConfiguration: {
          awsvpcConfiguration: {
            subnets,
            securityGroups:
              securityGroups.length > 0 ? securityGroups : undefined,
            assignPublicIp: (process.env.ECS_ASSIGN_PUBLIC_IP || "ENABLED") as
              | "ENABLED"
              | "DISABLED",
          },
        },
        overrides: {
          containerOverrides: [
            {
              name: containerName,
              environment: envVars,
            },
          ],
        },
      }),
    );

    const taskArn = runTask.tasks?.[0]?.taskArn;
    return NextResponse.json({ ok: true, taskArn, uploadedS3Key });
  } catch (err: any) {
    console.error("API /api/audits error", err);
    return NextResponse.json(
      { error: err.message || "Unexpected error" },
      { status: 500 },
    );
  }
});
