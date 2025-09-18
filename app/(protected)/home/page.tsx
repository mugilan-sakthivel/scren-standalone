"use client";

import { useState, useEffect } from "react";

import { formatDistanceToNow } from "date-fns";

import { EllipsisVertical, ChevronDown } from "lucide-react";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";

import * as Select from "@radix-ui/react-select";

import AddAuditModal from "./AddAuditModal";

type Audit = {
  id: string;
  videoUrl: string;
  status: "Processing" | "Completed" | "Failed";
  created: string; // ISO string from API
  callType?: string;
  format?: string;
  goal?: string;
  behaviors?: string[];
  documentUrl?: string;
  transcription?: string;
  evaluation?: string;
};

export default function Home() {
  const [audits, setAudits] = useState<Audit[]>([]);
  const [sortBy, setSortBy] = useState<string>("latest");
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchAudits = async () => {
    try {
      setError(null);
      const res = await fetch("/api/audits", { cache: "no-store" });
      if (!res.ok) throw new Error(`Failed to fetch audits: ${res.status}`);
      const data = await res.json();
      setAudits(data);
    } catch (e) {
      console.error("Failed to fetch audits:", e);
      setError("Failed to load audits. Please try again.");
      setAudits([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAudits();
  }, []);

  const sortedAudits = [...audits].sort((a, b) => {
    const at = new Date(a.created).getTime();
    const bt = new Date(b.created).getTime();
    if (sortBy === "latest") return bt - at;
    if (sortBy === "oldest") return at - bt;
    if (sortBy === "completed first") {
      if (a.status === "Completed" && b.status !== "Completed") return -1;
      if (a.status !== "Completed" && b.status === "Completed") return 1;
      return bt - at;
    }
    if (sortBy === "processing first") {
      if (a.status === "Processing" && b.status !== "Processing") return -1;
      if (a.status !== "Processing" && b.status === "Processing") return 1;
      return bt - at;
    }
    return 0;
  });

  const handleSubmit = async (formData: any) => {
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("videoUrl", formData.videoUrl);
      fd.append("callType", formData.callType);
      fd.append("format", formData.format);
      fd.append("goal", formData.goal || "");
      fd.append("behaviors", (formData.behaviors || []).join(","));
      fd.append("additionalContext", formData.additionalContext || "");
      if (formData.document) fd.append("document", formData.document);

      const res = await fetch("/api/audits", { method: "POST", body: fd });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to submit: ${res.status}`);
      }
      setShowModal(false);
      setTimeout(fetchAudits, 800);
    } catch (e) {
      console.error(e);
      alert((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteLocal = (id: string) => {
    setAudits((a) => a.filter((x) => x.id !== id));
  };

  return (
    <>
      <div className="flex justify-between items-center mb-6 mt-10">
        <h2 className="font-medium text-xl">Your audits</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowModal(true)}
            disabled={submitting}
            className="px-2.5 py-1 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-blue-700 bg-blue-500 text-white hover:border-blue-800 hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? "Submitting..." : "Add New Audit"}
          </button>
          <Select.Root value={sortBy} onValueChange={setSortBy}>
            <Select.Trigger className="border border-gray-300 rounded-md px-3 py-2 text-sm font-medium flex items-center justify-between w-40 h-8">
              <Select.Value />
              <Select.Icon>
                <ChevronDown className="h-4 w-4" />
              </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content className="bg-white border-2 border-gray-200 rounded-lg p-1 z-10">
                <Select.Viewport>
                  {[
                    { v: "latest", l: "Latest" },
                    { v: "oldest", l: "Oldest" },
                    { v: "completed first", l: "Completed First" },
                    { v: "processing first", l: "Processing First" },
                  ].map((opt) => (
                    <Select.Item
                      key={opt.v}
                      value={opt.v}
                      className="px-2.5 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                    >
                      <Select.ItemText>{opt.l}</Select.ItemText>
                      <Select.ItemIndicator className="ml-auto">
                        ✅
                      </Select.ItemIndicator>
                    </Select.Item>
                  ))}
                </Select.Viewport>
              </Select.Content>
            </Select.Portal>
          </Select.Root>
        </div>
      </div>

      <div className="border border-gray-300 rounded-md w-full">
        <div
          className="grid border-b py-1.5 border-gray-300 gap-4 text-gray-500 justify-center text-xs px-4"
          style={{ gridTemplateColumns: "0.5fr 2fr 1fr 1fr 1fr" }}
        >
          <div>ID</div>
          <div>Video URL</div>
          <div>Status</div>
          <div>Created</div>
          <div>Actions</div>
        </div>

        {loading ? (
          <div className="text-center py-8 text-gray-500">
            Loading audits...
          </div>
        ) : error ? (
          <div className="text-center py-8 text-red-500">
            {error}
            <button
              onClick={fetchAudits}
              className="ml-2 px-3 py-1 bg-blue-500 text-white rounded text-sm hover:bg-blue-600"
            >
              Retry
            </button>
          </div>
        ) : audits.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            No audits found. Add your first audit!
          </div>
        ) : (
          sortedAudits.map((audit) => (
            <div
              key={audit.id}
              className="grid gap-4 border-b border-gray-200 last:border-b-0 items-center justify-center text-sm px-4 py-3"
              style={{ gridTemplateColumns: "0.5fr 2fr 1fr 1fr 1fr" }}
            >
              <div className="text-gray-900 font-medium">{audit.id}</div>
              <div className="text-blue-600 flex items-center underline">
                <a
                  href={audit.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate max-w-xs inline-block"
                >
                  {audit.videoUrl.length > 40
                    ? `${audit.videoUrl.substring(0, 40)}...`
                    : audit.videoUrl}
                </a>
              </div>
              <div>
                <span
                  className={`px-2 py-1 rounded-full text-xs font-medium ${
                    audit.status === "Processing"
                      ? "bg-yellow-100 text-yellow-800"
                      : audit.status === "Completed"
                        ? "bg-green-100 text-green-800"
                        : "bg-red-100 text-red-800"
                  }`}
                >
                  {audit.status}
                </span>
              </div>
              <div className="text-gray-700 text-xs">
                {formatDistanceToNow(new Date(audit.created), {
                  addSuffix: true,
                })}
              </div>
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button className="cursor-pointer border border-gray-300 rounded p-1 w-fit flex items-center">
                    <EllipsisVertical className="h-3.5 w-3.5" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content className="min-w-32 bg-white border-2 border-gray-200 rounded-lg p-1 z-10">
                    <DropdownMenu.Item
                      onClick={() => handleDeleteLocal(audit.id)}
                      className="px-2 py-1.5 text-xs text-red-600 cursor-pointer hover:bg-gray-100 rounded"
                    >
                      Delete (local)
                    </DropdownMenu.Item>
                    <DropdownMenu.Item className="px-2 py-1.5 text-xs text-gray-900 cursor-pointer hover:bg-gray-100 rounded">
                      View Details
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
          ))
        )}
      </div>

      <AddAuditModal
        open={showModal}
        onOpenChange={setShowModal}
        onSubmit={handleSubmit}
      />
    </>
  );
}
