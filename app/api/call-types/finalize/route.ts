import { NextResponse } from "next/server";
import prisma from "@/app/lib/prisma";
import { auth } from "@/auth";

// POST /api/call-types/finalize - link uploaded files and mark call type complete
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
    const body = await req.json();
    const { callTypeId, documents } = body as {
      callTypeId?: string;
      documents?: Array<{ name: string; s3Key: string }>;
    };

    if (!callTypeId) {
      return NextResponse.json(
        { error: "Missing required field: callTypeId" },
        { status: 400 },
      );
    }

    // Verify ownership
    const callType = await (prisma as any).callTypeDef.findFirst({
      where: { id: callTypeId, createdByEmail: userEmail },
      select: { id: true },
    });
    if (!callType) {
      return NextResponse.json(
        { error: "Call type not found or access denied" },
        { status: 404 },
      );
    }

    // Link uploaded documents (if provided). We only update docs that exist for this callType.
    if (Array.isArray(documents) && documents.length) {
      await Promise.all(
        documents.map((doc) =>
          (prisma as any).callTypeDoc.updateMany({
            where: { callTypeId, name: doc.name },
            data: { s3Key: doc.s3Key },
          }),
        ),
      );
    }

    // Nothing else to "mark complete" in schema, but this endpoint is the final step
    return NextResponse.json({ message: "Call type finalized" });
  } catch (err) {
    console.error("Failed to finalize call type", err);
    return NextResponse.json(
      { error: "Failed to finalize call type" },
      { status: 500 },
    );
  }
});
