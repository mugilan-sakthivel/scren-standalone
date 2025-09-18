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

  const userEmail = session.user.email;

  // TODO: Performance optimization - memoize/cache this result or move to server-only auth layer
  // to avoid querying on every render. Consider using React cache or moving to middleware.
  let ua;
  try {
    ua = await prisma.userAccess.findUnique({
      where: { email: userEmail },
      select: { access: true, submittedAt: true },
    });
  } catch (error) {
    console.error("Failed to check user access:", error);
    // On database error, redirect to root for safety
    redirect("/");
  }

  if (!ua?.access) {
    // If user has not requested access yet or access was denied, send them to the root to request
    redirect("/");
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-between">
      <Nav session={session} />
      <main className="flex w-full max-w-5xl flex-1 flex-col">{children}</main>
    </div>
  );
}
