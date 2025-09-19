import { NextResponse } from "next/server";
import prisma from "@/app/lib/prisma";
import { auth } from "@/auth";

// POST /api/call-types/create - create call type and return generated required documents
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

  // Access gate: ensure user has access to the platform
  const access = await (prisma as any).userAccess.findFirst({
    where: { email: userEmail, access: true },
    select: { id: true },
  });
  if (!access) {
    return NextResponse.json(
      { error: "Access denied. Please request access to use this feature." },
      { status: 403 },
    );
  }

  try {
    const body = await req.json();
    const { call_type_name, call_type_description, auditing_questions } = body;

    // Validate required fields
    if (!call_type_name || !call_type_description || !auditing_questions) {
      return NextResponse.json(
        {
          error:
            "Missing required fields: call_type_name, call_type_description, auditing_questions",
        },
        { status: 400 },
      );
    }

    // Hardcoded analysis placeholder - later replaced with LangChain + Gemini
    const generatedDocs: Array<{ name: string; reason: string }> = [
      {
        name: "Sales Playbook / Call Script",
        reason:
          "This is critical for auditing if the agent followed the BANT framework and stated the correct value proposition for 'Product X'.",
      },
      {
        name: "CRM Lead/Contact Information Guidelines",
        reason:
          "Needed to verify if the agent had the necessary information from the CRM to correctly identify the caller and their company at the start of the call.",
      },
    ];

    // Create call type with questions and generated document placeholders (no S3 keys yet)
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
      await Promise.all(
        auditing_questions.map((q: any) => {
          // Map UI answer types to Prisma enum + fields
          let answerType: "MULTIPLE_CHOICE" | "TEXT" = "TEXT";
          let options: string[] = [];
          let characterLimit: number | null = null;

          if (q.answer_type === "Multiple Choice") {
            answerType = "MULTIPLE_CHOICE";
            options =
              Array.isArray(q.options) && q.options.length
                ? q.options
                : ["Option1", "Option2"]; // sensible default
          } else if (q.answer_type === "Boolean") {
            answerType = "MULTIPLE_CHOICE";
            options = ["Yes", "No"]; // force boolean as multiple choice
          } else {
            // Text
            answerType = "TEXT";
            characterLimit = q.character_limit || null;
            options = [];
          }

          return tx.callTypeQuestion.create({
            data: {
              callTypeId: callType.id,
              question: q.question,
              questionDescription: q.description,
              answerType,
              options,
              characterLimit,
            },
          });
        }),
      );

      // Create generated document placeholders (without S3 keys)
      await Promise.all(
        generatedDocs.map((doc) =>
          tx.callTypeDoc.create({
            data: {
              callTypeId: callType.id,
              name: doc.name,
              reason: doc.reason,
              s3Key: null,
            },
          }),
        ),
      );

      return { callType };
    });

    return NextResponse.json({
      message: "Call type created successfully",
      callTypeId: result.callType.id,
      required_documents: generatedDocs,
    });
  } catch (err) {
    console.error("Failed to create call type", err);
    return NextResponse.json(
      { error: "Failed to create call type" },
      { status: 500 },
    );
  }
});
