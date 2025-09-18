import { NextRequest, NextResponse } from "next/server";
import { isAuthenticated } from "@/auth-middleware";

export default async function middleware(req: NextRequest) {
  const { nextUrl } = req;
  const isLoggedIn = await isAuthenticated(req);

  // Public: root and next-auth routes; Protected: everything else handled by server redirects too
  const isPublicRoute = nextUrl.pathname === "/";
  const isProtectedRoute = nextUrl.pathname !== "/";

  // If user is not logged in and trying to access a protected route
  if (!isLoggedIn && isProtectedRoute) {
    return NextResponse.redirect(new URL("/", nextUrl.origin));
  }

  // Allow authenticated users to stay on the root page (they'll handle access control there)
  // Other routes are still protected by the auth check above
  return NextResponse.next();
}

// Configure matcher to apply middleware to all routes except static files and API auth routes
export const config = {
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico).*)"],
};
