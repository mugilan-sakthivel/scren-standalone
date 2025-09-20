import { NextResponse } from "next/server";
import prisma from "@/app/lib/prisma";
import { auth } from "@/auth";
import { z } from "zod";
import { initializeGemini } from "@/app/lib/gemini";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";

// POST /api/call-types/create - create call type and return generated documents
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

    // Validate auditing_questions structure
    if (!Array.isArray(auditing_questions) || auditing_questions.length === 0) {
      return NextResponse.json(
        { error: "auditing_questions must be a non-empty array" },
        { status: 400 },
      );
    }

    let generatedDocs: Array<{ name: string; reason: string }> = [];

    try {
      const SuggestedDocsSchema = z.object({
        documents: z
          .array(
            z.object({
              name: z
                .string()
                .describe(
                  "A concise, descriptive name for the required document.",
                ),
              reason: z
                .string()
                .describe(
                  "A brief, clear explanation of why this document is necessary to answer the provided auditing questions.",
                ),
            }),
          )
          .describe(
            "An array of documents that are required to audit the call.",
          ),
      });

      const gemini = initializeGemini();
      const structuredModel = gemini.withStructuredOutput(SuggestedDocsSchema);

      const systemPrompt = `
        You are an expert in business process management and quality assurance for customer-facing teams (sales, support, etc.).
        Your task is to identify the essential reference documents needed to accurately audit a call based on a given set of criteria.

        Analyze the user's goal (call type name and description) and the specific auditing questions they have provided.
        Based on this, determine what documents an auditor would need to have on hand.

        For example:
        - If a question is about "mentioning the latest discount," you would need a "Pricing and Promotions Sheet."
        - If a question is about "following the BANT framework," you would need the "Sales Call Playbook."
        - If a question is about "correctly logging the call outcome," you would need the "CRM Usage Guidelines."

        Return a list of 2 to 4 essential documents. Do not suggest generic documents unless they are clearly required.
      `;

      const userPrompt = `
        Call Type Name: "${call_type_name}"
        Call Type Description: "${call_type_description}"

        Auditing Questions:
        ${auditing_questions
          .map(
            (q: any) =>
              `- ${q.question} (${q.description || "No description"})`,
          )
          .join("\n")}
      `;

      const messages = [
        new SystemMessage(systemPrompt),
        new HumanMessage(userPrompt),
      ];

      console.log("Invoking AI to generate required documents...");
      const aiResponse = await structuredModel.invoke(messages);
      generatedDocs = aiResponse.documents;
      console.log("Successfully generated documents via AI.");
    } catch (aiError) {
      console.error(
        "AI document generation failed. Proceeding with an empty list.",
        aiError,
      );
      // Fallback to an empty array if AI fails
      generatedDocs = [];
    }

    // Create call type with questions and generated document placeholders (no S3 keys yet)
    const result = await prisma.$transaction(async (tx) => {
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

      // Create generated document placeholders (content will be added in the finalize step)
      await Promise.all(
        generatedDocs.map((doc) =>
          tx.callTypeDoc.create({
            data: {
              callTypeId: callType.id,
              name: doc.name,
              reason: doc.reason,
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
