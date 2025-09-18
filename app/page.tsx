import { redirect } from "next/navigation";

import { auth } from "@/auth";

import Landing from "./landing";

export default async function Page() {
  const session = await auth();

  // Check if user is authenticated and has access
  // Only redirect if we're confident about the access status
  if (session?.user?.email && session?.user?.access === true) {
    redirect("/home");
  }

  // Unauthenticated users or authenticated without access see sign-in/request UI
  return <Landing />;
}
