import { NextResponse } from "next/server";
import prisma from "@/app/lib/prisma";
import { auth } from "@/auth";

// POST /api/call-types/save - save call type with questions and documents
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
    const {
      call_type_name,
      call_type_description,
      auditing_questions,
      required_documents,
    } = body;

    // Validate required fields
    if (
      !call_type_name ||
      !call_type_description ||
      !auditing_questions ||
      !required_documents
    ) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    // Create call type with questions and documents in a transaction
    const result = await (prisma as any).$transaction(async (tx: any) => {
      // Create call type
      const callType = await tx.callTypeDef.create({
        data: {
          name: call_type_name,
          description: call_type_description,
          createdByEmail: userEmail,
        },
      });

      // Create questions
      const questions = await Promise.all(
        auditing_questions.map((q: any) =>
          tx.callTypeQuestion.create({
            data: {
              callTypeId: callType.id,
              question: q.question,
              questionDescription: q.description,
              answerType:
                q.answer_type === "Multiple Choice"
                  ? "MULTIPLE_CHOICE"
                  : "TEXT",
              options:
                q.options || (q.answer_type === "Boolean" ? ["Yes", "No"] : []),
              characterLimit: q.character_limit || null,
            },
          }),
        ),
      );

      // Create documents
      const documents = await Promise.all(
        required_documents.map((doc: any) =>
          tx.callTypeDoc.create({
            data: {
              callTypeId: callType.id,
              name: doc.name,
              reason: doc.reason,
              s3Key: doc.s3Key,
            },
          }),
        ),
      );

      return { callType, questions, documents };
    });

    return NextResponse.json({
      message: "Call type created successfully",
      callTypeId: result.callType.id,
    });
  } catch (err) {
    console.error("Failed to save call type", err);
    return NextResponse.json(
      { error: "Failed to save call type" },
      { status: 500 },
    );
  }
});
