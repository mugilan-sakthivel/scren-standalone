"use client";

import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Select from "@radix-ui/react-select";
import { X, ChevronDown } from "lucide-react";
import { toast } from "sonner";

type FormData = {
  videoUrl: string;
  callTypeId: string; // chosen from user's available call types
};

type CallTypeItem = { id: string; name: string; description?: string };

type AddAuditModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: FormData) => Promise<void> | void;
};

export default function AddAuditModal({
  open,
  onOpenChange,
  onSubmit,
}: AddAuditModalProps) {
  const [formData, setFormData] = useState<FormData>({
    videoUrl: "",
    callTypeId: "",
  });
  const [callTypes, setCallTypes] = useState<CallTypeItem[]>([]);
  const [loadingCT, setLoadingCT] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const run = async () => {
      try {
        setLoadingCT(true);
        const res = await fetch("/api/call-types", { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to load call types");
        const data = await res.json();
        setCallTypes(data);
      } catch (e) {
        console.error(e);
        setCallTypes([]);
      } finally {
        setLoadingCT(false);
      }
    };
    run();
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit(formData);
      toast.success("Audit added successfully!");
      onOpenChange(false);
      setFormData({ videoUrl: "", callTypeId: "" });
    } catch (error) {
      toast.error((error as Error).message || "Failed to add audit");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/20" />
        <Dialog.Content className="fixed left-1/2 top-1/2 overflow-auto -translate-x-1/2 -translate-y-1/2 bg-white p-6 w-full max-w-2xl max-h-[90vh]">
          <div className="flex items-center justify-between mb-4">
            <Dialog.Title className="text-lg font-semibold">
              Add New Audit
            </Dialog.Title>
            <Dialog.Close asChild>
              <button className="p-1 cursor-pointer hover:bg-gray-100 rounded">
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Video/Audio URL
              </label>
              <input
                type="url"
                value={formData.videoUrl}
                onChange={(e) =>
                  setFormData({ ...formData, videoUrl: e.target.value })
                }
                className="w-full border border-gray-300 text-sm rounded-md px-3 py-2"
                placeholder="https://scren-call-vids.s3.ap-south-1.amazonaws.com/...."
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Call Type
              </label>
              {callTypes.length === 0 && !loadingCT ? (
                <div className="bg-red-50 border border-red-300 text-red-700 rounded-md px-3 py-2 mb-2">
                  <div className="font-medium">No call types available.</div>
                  <div className="text-xs mt-0.5">
                    Go to the Home page and add a call type to start auditing.
                  </div>
                </div>
              ) : (
                <>
                  <Select.Root
                    value={formData.callTypeId}
                    onValueChange={(value) =>
                      setFormData({ ...formData, callTypeId: value })
                    }
                  >
                    <Select.Trigger className="w-full border border-gray-300 rounded-lg px-3 py-2 flex items-center justify-between h-9">
                      <Select.Value
                        placeholder={
                          loadingCT ? "Loading..." : "Select a call type..."
                        }
                      />
                      <Select.Icon>
                        <ChevronDown className="h-4 w-4" />
                      </Select.Icon>
                    </Select.Trigger>
                    <Select.Portal>
                      <Select.Content className="bg-white border-2 border-gray-200 rounded-lg p-1 z-10">
                        <Select.Viewport>
                          {callTypes.length > 0 &&
                            callTypes.map((ct) => (
                              <Select.Item
                                key={ct.id}
                                value={ct.id}
                                className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                              >
                                <Select.ItemText>{ct.name}</Select.ItemText>
                                <Select.ItemIndicator className="ml-auto">
                                  ✅
                                </Select.ItemIndicator>
                              </Select.Item>
                            ))}
                        </Select.Viewport>
                      </Select.Content>
                    </Select.Portal>
                  </Select.Root>
                  <p className="text-xs text-gray-500 mt-1">
                    Call types are created via "Add new call type".
                  </p>
                </>
              )}
            </div>
            {/* All other fields (format, goal, behaviors, docs, additional) are now part of the Call Type definition */}

            <div className="flex justify-end gap-3 mt-6">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="px-3 py-1 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-gray-300 bg-white text-gray-700 hover:border-gray-400 hover:bg-gray-50"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={
                  !formData.videoUrl || !formData.callTypeId || submitting
                }
                className="px-3 py-1 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-blue-700 bg-blue-500 text-white hover:border-blue-800 hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? "Submitting..." : "Submit Audit"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
