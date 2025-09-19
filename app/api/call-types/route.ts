import { NextResponse } from "next/server";
import prisma from "@/app/lib/prisma";
import { auth } from "@/auth";

// GET /api/call-types - list call types for current user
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

  try {
    const list = await (prisma as any).callTypeDef.findMany({
      where: { createdByEmail: userEmail },
      select: { id: true, name: true, description: true },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json(list);
  } catch (err) {
    console.error("Failed to list call types", err);
    return NextResponse.json(
      { error: "Failed to list call types" },
      { status: 500 },
    );
  }
});

// POST /api/call-types - analyze auditing questions and return required documents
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

    // TODO: Analyze auditing_questions with LangChain + Gemini
    // For now, hard-code the required documents based on the example

    const required_documents = [
      {
        document_name: "Sales Playbook / Call Script",
        document_description:
          "The official internal guide for sales agents. It should contain the approved call structure, key talking points, value propositions for products, and instructions for handling objections.",
        reason:
          "This is critical for auditing if the agent followed the BANT framework and stated the correct value proposition for 'Product X'.",
      },
      {
        document_name: "CRM Lead/Contact Information Guidelines",
        document_description:
          "A document or data export that shows the information available to the agent before the call, such as the lead's name, company, and expressed interest.",
        reason:
          "Needed to verify if the agent had the necessary information from the CRM to correctly identify the caller and their company at the start of the call.",
      },
    ];

    return NextResponse.json({ required_documents });
  } catch (err) {
    console.error("Failed to analyze call type", err);
    return NextResponse.json(
      { error: "Failed to analyze call type" },
      { status: 500 },
    );
  }
});
