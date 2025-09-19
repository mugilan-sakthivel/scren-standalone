import { ReactNode } from "react";

import { redirect } from "next/navigation";

import { auth } from "@/auth";

import { prisma } from "@/app/lib/prisma";

import Nav from "@/app/components/nav";

export default async function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth();

  console.log("Session:", session);

  if (!session?.user?.email) {
    redirect("/");
  }

  // First check session access (faster and already fetched in auth.ts)
  if (!session?.user?.access) {
    console.log(
      "User does not have access according to session, redirecting to root",
    );
    redirect("/");
  }

  // Optional: Double-check access from database for critical security
  // Only do this if you need real-time access revocation
  const userEmail = session.user.email;
  try {
    const ua = await prisma.userAccess.findUnique({
      where: { email: userEmail },
      select: { access: true },
    });

    // If database shows access revoked, redirect (but don't fail on DB errors)
    if (ua && !ua.access) {
      console.log("User access revoked in database, redirecting to root");
      redirect("/");
    }
  } catch (error) {
    console.error("Failed to check user access from database:", error);
    // On database error, trust the session data instead of redirecting
    // This prevents redirect loops when DB is temporarily unavailable
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-between">
      <Nav session={session} />
      <main className="flex w-full max-w-5xl flex-1 flex-col">{children}</main>
    </div>
  );
}
