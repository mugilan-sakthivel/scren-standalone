import { NextResponse } from "next/server";
import prisma from "@/app/lib/prisma";
import { auth } from "@/auth";

// GET /api/audits/[id] - Fetch detailed audit results
export const GET = auth(async function GET(req, ctx: any) {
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

  // Check user access
  const hasAccess = await prisma.userAccess.findUnique({
    where: { email: userEmail },
    select: { access: true },
  });
  if (!hasAccess?.access) {
    return NextResponse.json(
      { message: "Access denied. Please request access first." },
      { status: 403 },
    );
  }

  const params = ctx?.params ? await ctx.params : {};
  const id = (params as any)?.id as string | undefined;
  if (!id) {
    return NextResponse.json(
      { error: "Audit id is required" },
      { status: 400 },
    );
  }

  try {
    const audit = await prisma.audit.findUnique({
      where: { id },
      include: {
        callType: { select: { name: true, description: true } },
        answers: {
          include: {
            question: {
              select: {
                question: true,
                answerType: true,
                options: true,
                characterLimit: true,
              },
            },
          },
        },
        feedback: true,
      },
    });

    if (!audit) {
      return NextResponse.json({ error: "Audit not found" }, { status: 404 });
    }

    if (audit.createdByEmail !== userEmail) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Transform for frontend
    const transformed = {
      id: audit.id,
      videoUrl: audit.videoUrl,
      status:
        audit.status === "COMPLETED"
          ? "Completed"
          : audit.status === "FAILED"
            ? "Failed"
            : "Processing",
      created: audit.createdAt.toISOString(),
      callType: audit.callType?.name || "",
      format: audit.format,
      transcription: audit.transcription,
      answers: audit.answers.map((a) => ({
        question: a.question.question,
        answerType: a.question.answerType,
        options: a.question.options,
        characterLimit: a.question.characterLimit,
        answer: a.answer,
        justification: a.justification,
      })),
      feedback: audit.feedback.map((f) => ({
        title: f.title,
        recommendation: f.recommendation,
        evidence: f.evidence,
        priority: f.priority,
        metric: f.metric,
      })),
      errors: audit.errors,
    };

    return NextResponse.json(transformed);
  } catch (error: any) {
    console.error("Failed to fetch audit details:", error);
    return NextResponse.json(
      { error: "Failed to fetch audit details" },
      { status: 500 },
    );
  }
});

// DELETE /api/audits/[id]
export const DELETE = auth(async function DELETE(req, ctx: any) {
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

  // Ensure user has access to the platform
  const access = await prisma.userAccess.findFirst({
    where: { email: userEmail, access: true },
    select: { id: true },
  });
  if (!access) {
    return NextResponse.json(
      { error: "Access denied. Please request access first." },
      { status: 403 },
    );
  }

  const params = ctx?.params ? await ctx.params : {};
  const id = (params as any)?.id as string | undefined;
  if (!id) {
    return NextResponse.json(
      { error: "Audit id is required" },
      { status: 400 },
    );
  }

  try {
    const audit = await prisma.audit.findUnique({
      where: { id },
      select: { id: true, createdByEmail: true, status: true },
    });

    if (!audit) {
      return NextResponse.json({ error: "Audit not found" }, { status: 404 });
    }

    if (audit.createdByEmail !== userEmail) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Allow delete only when finished (COMPLETED or FAILED)
    if (audit.status !== "COMPLETED" && audit.status !== "FAILED") {
      return NextResponse.json(
        { error: "Not allowed to delete while processing" },
        { status: 409 },
      );
    }

    await prisma.audit.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error("Failed to delete audit:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to delete audit" },
      { status: 500 },
    );
  }
});
