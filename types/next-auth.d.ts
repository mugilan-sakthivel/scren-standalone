import NextAuth from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id?: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      access?: boolean;
      hasRequestedAccess?: boolean;
      accessDetails?: {
        submittedAt?: Date | null;
        name?: string;
        companyWebsite?: string;
        companyIndustry?: string;
        notes?: string | null;
      } | null;
    };
  }

  interface User {
    access?: boolean;
    hasRequestedAccess?: boolean;
    accessDetails?: {
      submittedAt?: Date | null;
      name?: string;
      companyWebsite?: string;
      companyIndustry?: string;
      notes?: string | null;
    } | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    access?: boolean;
    hasRequestedAccess?: boolean;
    accessDetails?: {
      submittedAt?: Date | null;
      name?: string;
      companyWebsite?: string;
      companyIndustry?: string;
      notes?: string | null;
    } | null;
  }
}
