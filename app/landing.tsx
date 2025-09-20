"use client";

import { useEffect, useState } from "react";

import { signIn, useSession } from "next-auth/react";

import Nav from "@/app/components/nav";

export default function Landing() {
  const { data: session, status } = useSession();
  const [accessStatus, setAccessStatus] = useState<{
    hasRequestedAccess: boolean;
    access: boolean;
    profile: any;
  } | null>(null);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    companyWebsite: "",
    companyIndustry: "",
    notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Check user access when session is available
  useEffect(() => {
    const checkAccess = async () => {
      if (!session) return;
      setCheckingAccess(true);
      try {
        const res = await fetch("/api/access", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setAccessStatus(data);
          if (data.profile) {
            setFormData({
              name: data.profile.name || "",
              companyWebsite: data.profile.companyWebsite || "",
              companyIndustry: data.profile.companyIndustry || "",
              notes: data.profile.notes || "",
            });
          }
        }
      } catch (error) {
        console.error("Failed to check access:", error);
      } finally {
        setCheckingAccess(false);
      }
    };
    checkAccess();
  }, [session]);

  if (status === "loading" || (session && !accessStatus)) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-lg">Loading...</div>
      </div>
    );
  }

  // Show marketing + sign in if not authenticated
  if (!session) {
    return (
      <div>
        <Nav session={null} />
        <div className="flex flex-col items-center h-[calc(100vh-144px)] justify-center">
          <h1 className="text-4xl font-serif font-medium text-center mb-6">
            Our AI agents cut the time spend on <br />{" "}
            <i className="pr-1.5 underline decoration-dotted text-blue-600 font-medium">
              sales call
            </i>{" "}
            audits by half.
          </h1>
          <button
            onClick={() => signIn("google")}
            className="px-4 mb-8 w-fit py-2 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-blue-700 bg-blue-500 text-white hover:border-blue-800 hover:bg-blue-600 disabled:opacity-50 flex items-center gap-1.5 disabled:cursor-not-allowed"
          >
            <svg
              className="h-4 w-4"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
            >
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#fff"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#fff"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#fff"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#fff"
              />
              <path d="M1 1h22v22H1z" fill="none" />
            </svg>{" "}
            Continue with Google
          </button>
        </div>

        <div className="py-12 px-4">
          <div className="mx-auto flex items-center flex-col">
            <h2 className="text-3xl font-serif font-medium text-center mb-12">
              Our Pricing
            </h2>
            <div className="flex items-center justify-center">
              {/* Pro Plan */}
              <div className="border flex flex-col rounded-xl border-gray-300 p-4 w-sm">
                <h3 className="text font-medium border w-fit px-2 bg-black text-white border-gray-200 rounded-lg mb-3">
                  Pro
                </h3>
                <div className="flex flex-col mt-3">
                  <p className="text-2xl leading-2 font-bold mb-1">
                    $200{" "}
                    <span className="font-medium text-gray-700 text-sm">
                      /per month
                    </span>
                  </p>
                  <span className="text-md text-gray-700 font-normal">
                    + additional usage
                  </span>
                </div>
                <ul className="text-sm text-gray-600 space-y-2 mb-8 mt-6">
                  <li>50 hours of call auditing included</li>
                  <li>
                    Additional hour charged at{" "}
                    <span className="text-black font-medium">$4</span> per hour
                  </li>
                </ul>
                <button
                  onClick={() => signIn("google")}
                  className="w-full py-1.5 mt-auto text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-blue-700 bg-blue-500 text-white hover:border-blue-800 hover:bg-blue-600"
                >
                  Get started
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex py-5 mt-20 px-12 items-center justify-between border-t border-gray-200">
          <div className="text-lg font-semibold">scren</div>
          <div className="text-sm text-gray-600">
            © 2025 scren. All rights reserved.
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to submit request");
      }
      setSubmitted(true);
      const accessRes = await fetch("/api/access", { cache: "no-store" });
      if (accessRes.ok) setAccessStatus(await accessRes.json());
    } catch (error) {
      console.error("Submission error:", error);
      alert("Failed to submit request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (
    (submitted && !accessStatus?.access) ||
    session.user?.hasRequestedAccess
  ) {
    return (
      <div className="flex min-h-screen flex-col">
        <Nav session={session} />
        <div className="flex flex-col items-center mt-32 justify-center">
          <div className="text-center space-y-4 max-w-md">
            <h1 className="text-3xl font-serif mb-3 font-medium text-green-600">
              Request Submitted!
            </h1>
            <p className="text-gray-600 leading-tight text-sm">
              Your access request has been submitted. We'll review your
              application and get back to you soon.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Nav session={session} />
      <div className="flex flex-col items-center justify-center px-4">
        <div className="max-w-md w-full space-y-8 mb-20 mt-6">
          <div className="text-center">
            <h1 className="text-3xl font-serif font-medium mb-3">
              Request Access
            </h1>
            <p className="text-gray-600 leading-tight text-sm">
              Fill out this form to. We will reach <br /> to you shortly with
              our demo.
            </p>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="name"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Full Name *
              </label>
              <input
                type="text"
                id="name"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                className="w-full px-3 py-2 border border-gray-300 text-sm rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label
                htmlFor="companyWebsite"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Company Website *
              </label>
              <input
                type="url"
                id="companyWebsite"
                value={formData.companyWebsite}
                onChange={(e) =>
                  setFormData({ ...formData, companyWebsite: e.target.value })
                }
                placeholder="https://example.com"
                className="w-full px-3 py-2 border border-gray-300 text-sm rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label
                htmlFor="companyIndustry"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Company Industry *
              </label>
              <select
                id="companyIndustry"
                value={formData.companyIndustry}
                onChange={(e) =>
                  setFormData({ ...formData, companyIndustry: e.target.value })
                }
                className="w-full px-3 py-2 border border-gray-300 text-sm rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              >
                <option value="">Select an industry</option>
                {[
                  "Technology",
                  "Healthcare",
                  "Finance",
                  "Education",
                  "Retail",
                  "Manufacturing",
                  "Consulting",
                  "Real Estate",
                  "Other",
                ].map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="notes"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Additional Notes
              </label>
              <textarea
                id="notes"
                value={formData.notes}
                onChange={(e) =>
                  setFormData({ ...formData, notes: e.target.value })
                }
                placeholder="Tell us more about your use case..."
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 text-sm rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full text-center py-1.5 text-sm font-medium cursor-pointer rounded-lg border border-r-2 border-b-2 border-blue-700 bg-blue-500 text-white hover:border-blue-800 hover:bg-blue-600 disabled:opacity-50 gap-1.5 disabled:cursor-not-allowed"
            >
              {submitting ? "Submitting..." : "Request access"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
