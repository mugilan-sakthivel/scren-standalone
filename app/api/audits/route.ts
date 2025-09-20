import { NextRequest, NextResponse } from "next/server";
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
      include: { callType: { select: { name: true } } } as any,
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
      callType: (audit as any).callType?.name ?? audit.callType,
      format: audit.format,
      // No per-audit document; docs live on call type now
      documentUrl: undefined,
      transcription: audit.transcription,
      // structured results now in related tables; keep listing lean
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
    const callTypeId = String(formData.get("callTypeId") || "");

    if (!videoUrl) {
      return NextResponse.json(
        { error: "videoUrl is required" },
        { status: 400 },
      );
    }

    if (!callTypeId) {
      return NextResponse.json(
        { error: "callTypeId is required" },
        { status: 400 },
      );
    }

    // Load the call type definition for this user
    const callType = await (prisma as any).callTypeDef.findFirst({
      where: { id: callTypeId, createdByEmail: userEmail },
      include: { docs: true },
    });

    if (!callType) {
      return NextResponse.json(
        { error: "Call type not found" },
        { status: 404 },
      );
    }

    // Trigger ECS Fargate task
    const ecsCluster = process.env.ECS_CLUSTER_NAME;
    const taskDefinition = process.env.ECS_TASK_DEFINITION_ARN;

    if (!ecsCluster || !taskDefinition) {
      return NextResponse.json(
        {
          error:
            "ECS configuration missing (ECS_CLUSTER_NAME/ECS_TASK_DEFINITION_ARN)",
        },
        { status: 500 },
      );
    }

    // Network configuration (required for Fargate tasks with awsvpc)
    const subnetEnv = process.env.ECS_SUBNETS; // comma-separated subnet IDs
    const securityGroupEnv = process.env.ECS_SECURITY_GROUPS; // optional comma-separated SG IDs
    const assignPublicIpEnv = process.env.ECS_ASSIGN_PUBLIC_IP || "ENABLED"; // ENABLED | DISABLED

    if (!subnetEnv) {
      return NextResponse.json(
        {
          error:
            "ECS network configuration missing (ECS_SUBNETS). Provide comma-separated subnet IDs.",
        },
        { status: 500 },
      );
    }

    const subnets = subnetEnv
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const securityGroups = (securityGroupEnv || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const assignPublicIp: "ENABLED" | "DISABLED" =
      assignPublicIpEnv === "DISABLED" ? "DISABLED" : "ENABLED";

    const ecs = new ECSClient({
      region: process.env.AWS_REGION || "ap-south-1",
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
      },
    });

    // Hardcode container name as requested
    const containerName = "scren-worker";

    // Create audit first to get the ID
    const audit = await (prisma as any).audit.create({
      data: {
        createdByEmail: userEmail,
        videoUrl,
        callType: { connect: { id: callType.id } },
        status: "PROCESSING", // Set to processing immediately
      },
      include: { callType: true },
    });

    // Only pass custom env AUDIT_ID as requested
    const envVars = [{ name: "AUDIT_ID", value: audit.id }];

    const runTask = await ecs.send(
      new RunTaskCommand({
        cluster: ecsCluster,
        taskDefinition,
        launchType: "FARGATE",
        platformVersion: "LATEST",
        networkConfiguration: {
          awsvpcConfiguration: {
            subnets,
            ...(securityGroups.length ? { securityGroups } : {}),
            assignPublicIp,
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

    return NextResponse.json({ ok: true, taskArn, auditId: audit.id });
  } catch (err: any) {
    console.error("API /api/audits error", err);
    return NextResponse.json(
      { error: err.message || "Unexpected error" },
      { status: 500 },
    );
  }
});
