import { NextResponse } from "next/server";
import prisma from "@/app/lib/prisma";
import { auth } from "@/auth";

// Helper function to extract text from a file
async function extractText(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (file.type === "application/pdf") {
    const pdf = (await import("pdf-parse")).default;
    const data = await pdf(buffer);
    return data.text;
  } else if (
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    file.name.endsWith(".docx")
  ) {
    const mammoth = (await import("mammoth")).default;
    const { value } = await mammoth.extractRawText({ buffer });
    return value;
  } else if (file.type === "text/plain" || file.name.endsWith(".txt")) {
    return buffer.toString("utf-8");
  } else {
    if (file.name.endsWith(".doc")) {
      return `Unsupported file type: '.doc' files are not supported. Please convert to .docx, .pdf, or .txt.`;
    }
    throw new Error(`Unsupported file type: ${file.type || file.name}`);
  }
}

// POST /api/call-types/finalize - parse uploaded files, extract content, and save to DB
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
    const callTypeId = formData.get("callTypeId") as string;

    if (!callTypeId) {
      return NextResponse.json(
        { error: "Missing required field: callTypeId" },
        { status: 400 },
      );
    }

    // Verify ownership and get the names of the documents we expect to receive
    const callType = await (prisma as any).callTypeDef.findFirst({
      where: { id: callTypeId, createdByEmail: userEmail },
      select: { id: true, docs: { select: { name: true } } },
    });

    if (!callType) {
      return NextResponse.json(
        { error: "Call type not found or access denied" },
        { status: 404 },
      );
    }

    const expectedDocNames = callType.docs.map((d: any) => d.name);
    const updatePromises = [];

    for (const docName of expectedDocNames) {
      const file = formData.get(docName) as File | null;

      if (file) {
        const promise = extractText(file)
          .then((content) => {
            return (prisma as any).callTypeDoc.updateMany({
              where: { callTypeId, name: docName },
              data: { content },
            });
          })
          .catch((error: any) => {
            console.error(`Failed to process file for "${docName}":`, error);
            // Save the error message as content so the user knows it failed
            return (prisma as any).callTypeDoc.updateMany({
              where: { callTypeId, name: docName },
              data: { content: `Error processing file: ${error.message}` },
            });
          });
        updatePromises.push(promise);
      }
    }

    await Promise.all(updatePromises);

    return NextResponse.json({ message: "Call type finalized successfully" });
  } catch (err: any) {
    console.error("Failed to finalize call type", err);
    return NextResponse.json(
      { error: err.message || "Failed to finalize call type" },
      { status: 500 },
    );
  }
});
