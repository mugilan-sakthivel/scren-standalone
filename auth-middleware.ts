import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

// This secret should match AUTH_SECRET in your environment
const secret = process.env.AUTH_SECRET;

export async function isAuthenticated(req: NextRequest) {
  // Try to get the session token from cookies
  const token = await getToken({ req, secret });
  return !!token;
}
