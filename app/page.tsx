import { redirect } from "next/navigation";

import { auth } from "@/auth";

import Landing from "./landing";

export default async function Page() {
  const session = await auth();

  // Check if user is authenticated and has access (access info is already in session from auth.ts)
  if (session?.user?.access) {
    redirect("/home");
  }

  // Unauthenticated users or authenticated without access see sign-in/request UI
  return <Landing />;
}
