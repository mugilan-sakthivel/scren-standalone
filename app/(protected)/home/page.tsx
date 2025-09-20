"use client";

import { useState, useEffect } from "react";

import { formatDistanceToNow } from "date-fns";

import { EllipsisVertical, ChevronDown } from "lucide-react";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";

import * as Select from "@radix-ui/react-select";

import AddAuditModal from "./AddAuditModal";
import AddCallTypeModal, { AddCallTypePayload } from "./AddCallTypeModal";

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
  const [showCallTypeModal, setShowCallTypeModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Backend now handles unique naming and storage pathing; no frontend checks required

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
      fd.append("callTypeId", formData.callTypeId);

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

  const handleCreateCallType = async (payload: AddCallTypePayload) => {
    // Modal now handles its own API calls (create, upload, finalize).
    // This callback exists for backward compatibility and can be used
    // to refresh lists or show a toast if needed later.
    return Promise.resolve();
  };

  const handleDelete = async (audit: Audit) => {
    if (audit.status === "Processing") {
      alert("Not allowed to delete while processing");
      return;
    }
    try {
      const res = await fetch(`/api/audits/${audit.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}) as any);
        const msg =
          (data as any)?.error || `Failed to delete (status ${res.status})`;
        alert(msg);
        return;
      }
      // Optimistically update UI
      setAudits((prev) => prev.filter((a) => a.id !== audit.id));
    } catch (e) {
      console.error(e);
      alert("Failed to delete. Please try again.");
    }
  };

  return (
    <>
      <div className="flex justify-between items-center mb-6 mt-10">
        <h2 className="font-medium text-xl">Your audits</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCallTypeModal(true)}
            disabled={submitting}
            className="px-2.5 py-1 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-green-700 bg-green-500 text-white hover:border-green-800 hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? "Submitting..." : "Add new call type"}
          </button>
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
          <div className="text-center text-sm py-8 text-gray-500">
            Loading audits...
          </div>
        ) : error ? (
          <div className="text-center text-sm py-8 text-red-500">
            {error}
            <br />
            <button
              onClick={fetchAudits}
              className="px-2.5 mt-3 py-1 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-gray-300 bg-white text-black hover:border-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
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
              className="grid gap-4 border-b border-gray-200 last:border-b-0 items-center justify-center text-sm px-4 py-3 min-w-0"
              style={{ gridTemplateColumns: "0.5fr 2fr 1fr 1fr 1fr" }}
            >
              <div
                className="text-gray-900 font-medium truncate min-w-0"
                title={audit.id}
              >
                {audit.id}
              </div>
              <div
                className="text-gray-700 truncate min-w-0"
                title={audit.videoUrl}
              >
                {audit.videoUrl}
              </div>
              <div
                className={`font-medium ${
                  audit.status === "Completed"
                    ? "text-green-600"
                    : audit.status === "Failed"
                      ? "text-red-600"
                      : "text-blue-600"
                }`}
              >
                {audit.status}
              </div>
              <div className="text-gray-500">
                {formatDistanceToNow(new Date(audit.created), {
                  addSuffix: true,
                })}
              </div>
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button className="p-1 hover:bg-gray-100 w-fit rounded cursor-pointer">
                    <EllipsisVertical className="h-4 w-4" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content className="bg-white border-2 border-gray-200 rounded-md p-1 z-10 min-w-32">
                    <DropdownMenu.Item
                      onClick={() => handleDelete(audit)}
                      className="px-2 py-1 text-sm cursor-pointer hover:bg-red-50 text-red-600 rounded"
                    >
                      Delete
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
      <AddCallTypeModal
        open={showCallTypeModal}
        onOpenChange={setShowCallTypeModal}
        onSubmit={handleCreateCallType}
      />
    </>
  );
}
