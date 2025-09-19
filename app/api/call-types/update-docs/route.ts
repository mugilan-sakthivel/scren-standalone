import { NextResponse } from "next/server";
import prisma from "@/app/lib/prisma";
import { auth } from "@/auth";

// POST /api/call-types/update-docs - update call type documents with S3 keys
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
    const { callTypeId, required_documents } = body;

    // Validate required fields
    if (!callTypeId || !required_documents) {
      return NextResponse.json(
        { error: "Missing required fields: callTypeId, required_documents" },
        { status: 400 },
      );
    }

    // Verify the call type belongs to the user
    const callType = await (prisma as any).callTypeDef.findFirst({
      where: {
        id: callTypeId,
        createdByEmail: userEmail,
      },
    });

    if (!callType) {
      return NextResponse.json(
        { error: "Call type not found or access denied" },
        { status: 404 },
      );
    }

    // Update documents with S3 keys
    await Promise.all(
      required_documents.map(async (doc: any) => {
        await (prisma as any).callTypeDoc.updateMany({
          where: {
            callTypeId: callTypeId,
            name: doc.name,
            s3Key: null, // Only update documents that don't have S3 keys yet
          },
          data: {
            s3Key: doc.s3Key,
          },
        });
      }),
    );

    return NextResponse.json({
      message: "Documents updated successfully",
    });
  } catch (err) {
    console.error("Failed to update documents", err);
    return NextResponse.json(
      { error: "Failed to update documents" },
      { status: 500 },
    );
  }
});
