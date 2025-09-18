import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import prisma from "@/app/lib/prisma";

// GET /api/access - Get user's access status
export const GET = auth(async function GET(req) {
  if (!req.auth) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }

  try {
    const userEmail = req.auth.user?.email;
    if (!userEmail) {
      return NextResponse.json(
        { message: "User email not found" },
        { status: 400 },
      );
    }

    const userAccess = await prisma.userAccess.findUnique({
      where: { email: userEmail },
      select: {
        id: true,
        email: true,
        name: true,
        companyWebsite: true,
        companyIndustry: true,
        notes: true,
        access: true,
        submittedAt: true,
        createdAt: true,
      },
    });

    if (!userAccess) {
      return NextResponse.json({
        hasRequestedAccess: false,
        access: false,
        profile: null,
      });
    }

    return NextResponse.json({
      hasRequestedAccess: !!userAccess.submittedAt,
      access: userAccess.access,
      profile: {
        name: userAccess.name,
        companyWebsite: userAccess.companyWebsite,
        companyIndustry: userAccess.companyIndustry,
        notes: userAccess.notes,
        submittedAt: userAccess.submittedAt,
      },
    });
  } catch (error) {
    console.error("Failed to fetch user access:", error);
    return NextResponse.json(
      { error: "Failed to fetch access status" },
      { status: 500 },
    );
  } finally {
    // Prisma is a singleton now; do not disconnect per request
  }
});

// POST /api/access - Submit access request form
export const POST = auth(async function POST(req) {
  if (!req.auth) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }

  try {
    const userEmail = req.auth.user?.email;
    if (!userEmail) {
      return NextResponse.json(
        { message: "User email not found" },
        { status: 400 },
      );
    }

    const body = await req.json();
    const { name, companyWebsite, companyIndustry, notes } = body;

    // Validate required fields
    if (!name || !companyWebsite || !companyIndustry) {
      return NextResponse.json(
        { error: "Name, company website, and company industry are required" },
        { status: 400 },
      );
    }

    // Check if user already has an access record
    const existingRecord = await prisma.userAccess.findUnique({
      where: { email: userEmail },
    });

    if (existingRecord) {
      // Update existing record
      const updatedRecord = await prisma.userAccess.update({
        where: { email: userEmail },
        data: {
          name,
          companyWebsite,
          companyIndustry,
          notes: notes || null,
          submittedAt: existingRecord.submittedAt || new Date(),
        },
        select: {
          id: true,
          email: true,
          name: true,
          companyWebsite: true,
          companyIndustry: true,
          notes: true,
          access: true,
          submittedAt: true,
        },
      });

      return NextResponse.json({
        success: true,
        message: "Access request updated successfully",
        data: updatedRecord,
      });
    } else {
      // Create new record
      const newRecord = await prisma.userAccess.create({
        data: {
          email: userEmail,
          name,
          companyWebsite,
          companyIndustry,
          notes: notes || null,
          submittedAt: new Date(),
        },
        select: {
          id: true,
          email: true,
          name: true,
          companyWebsite: true,
          companyIndustry: true,
          notes: true,
          access: true,
          submittedAt: true,
        },
      });

      return NextResponse.json({
        success: true,
        message: "Access request submitted successfully",
        data: newRecord,
      });
    }
  } catch (error) {
    console.error("Failed to submit access request:", error);
    return NextResponse.json(
      { error: "Failed to submit access request" },
      { status: 500 },
    );
  } finally {
    // Prisma is a singleton now; do not disconnect per request
  }
});
