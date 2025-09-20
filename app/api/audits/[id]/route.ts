import { NextResponse } from "next/server";
import prisma from "@/app/lib/prisma";
import { auth } from "@/auth";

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
