import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

import { prisma } from "@/app/lib/prisma";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [Google],
  callbacks: {
    async session({ session, token }) {
      // Add user access information to the session
      if (session.user?.email) {
        try {
          const userAccess = await prisma.userAccess.findUnique({
            where: { email: session.user.email },
            select: {
              access: true,
              submittedAt: true,
              name: true,
              companyWebsite: true,
              companyIndustry: true,
              notes: true,
            },
          });

          // Add access information to the session user object
          session.user.access = userAccess?.access ?? false;
          session.user.hasRequestedAccess = userAccess !== null;
          session.user.accessDetails = userAccess
            ? {
                submittedAt: userAccess.submittedAt,
                name: userAccess.name,
                companyWebsite: userAccess.companyWebsite,
                companyIndustry: userAccess.companyIndustry,
                notes: userAccess.notes,
              }
            : null;
        } catch (error) {
          console.error("Failed to fetch user access:", error);
          // Set default access to false on error
          session.user.access = false;
          session.user.accessDetails = null;
        }
      }

      return session;
    },
    async jwt({ token, user }) {
      // Pass user information to session callback
      if (user) {
        token.email = user.email;
        token.access = user.access;
        token.hasRequestedAccess = user.hasRequestedAccess;
        token.accessDetails = user.accessDetails;
      }
      return token;
    },
    authorized: async ({ auth }) => {
      // Check if user is authenticated
      if (!auth?.user?.email) {
        return false;
      }

      // Check if user has access to the service
      const hasAccess = auth.user.access ?? false;

      console.log("Auth callback:", {
        email: auth.user.email,
        hasAccess,
        hasRequestedAccess: auth.user.hasRequestedAccess,
        accessDetails: auth.user.accessDetails,
      });

      return hasAccess;
    },
  },
});
