"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Select from "@radix-ui/react-select";
import { X, ChevronDown } from "lucide-react";

type FormData = {
  videoUrl: string;
  callType: string;
  format: string;
  goal: string;
  behaviors: string[];
  document: File | null;
  additionalContext: string;
};

type AddAuditModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: FormData) => void;
};

export default function AddAuditModal({
  open,
  onOpenChange,
  onSubmit,
}: AddAuditModalProps) {
  const [formData, setFormData] = useState<FormData>({
    videoUrl: "",
    callType: "Sales",
    format: "Video",
    goal: "",
    behaviors: [],
    document: null,
    additionalContext: "",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
    setFormData({
      videoUrl: "",
      callType: "Sales",
      format: "Video",
      goal: "",
      behaviors: [],
      document: null,
      additionalContext: "",
    });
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
              <button className="p-1 hover:bg-gray-100 rounded">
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
                className="w-full border border-gray-300 rounded px-3 py-2"
                placeholder="https://drive.google.com/file/d/..."
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Call Type
                </label>
                <Select.Root
                  value={formData.callType}
                  onValueChange={(value) =>
                    setFormData({ ...formData, callType: value })
                  }
                >
                  <Select.Trigger className="w-full border border-gray-300 rounded-lg px-3 py-2 flex items-center justify-between h-9">
                    <Select.Value />
                    <Select.Icon>
                      <ChevronDown className="h-4 w-4" />
                    </Select.Icon>
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Content className="bg-white border-2 border-gray-200 rounded-lg p-0.5 z-10">
                      <Select.Viewport>
                        <Select.Item
                          value="Sales"
                          className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                        >
                          <Select.ItemText>Sales</Select.ItemText>
                          <Select.ItemIndicator className="ml-auto">
                            ✅
                          </Select.ItemIndicator>
                        </Select.Item>

                        <Select.Item
                          value="Demo"
                          className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                        >
                          <Select.ItemText>Demo</Select.ItemText>
                          <Select.ItemIndicator className="ml-auto">
                            ✅
                          </Select.ItemIndicator>
                        </Select.Item>

                        <Select.Item
                          value="Support"
                          className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                        >
                          <Select.ItemText>Support</Select.ItemText>
                          <Select.ItemIndicator className="ml-auto">
                            ✅
                          </Select.ItemIndicator>
                        </Select.Item>

                        <Select.Item
                          value="Follow-up"
                          className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                        >
                          <Select.ItemText>Follow-up</Select.ItemText>
                          <Select.ItemIndicator className="ml-auto">
                            ✅
                          </Select.ItemIndicator>
                        </Select.Item>
                      </Select.Viewport>
                    </Select.Content>
                  </Select.Portal>
                </Select.Root>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Format
                </label>
                <Select.Root
                  value={formData.format}
                  onValueChange={(value) =>
                    setFormData({ ...formData, format: value })
                  }
                >
                  <Select.Trigger className="w-full border border-gray-300 rounded-lg px-3 py-2 flex items-center justify-between h-9">
                    <Select.Value />
                    <Select.Icon>
                      <ChevronDown className="h-4 w-4" />
                    </Select.Icon>
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Content className="bg-white border-2 border-gray-200 rounded-lg p-1 z-10">
                      <Select.Viewport>
                        <Select.Item
                          value="Voice-only"
                          className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                        >
                          <Select.ItemText>Voice-only</Select.ItemText>
                          <Select.ItemIndicator className="ml-auto">
                            ✅
                          </Select.ItemIndicator>
                        </Select.Item>

                        <Select.Item
                          value="Video"
                          className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                        >
                          <Select.ItemText>Video</Select.ItemText>
                          <Select.ItemIndicator className="ml-auto">
                            ✅
                          </Select.ItemIndicator>
                        </Select.Item>

                        <Select.Item
                          value="Screen share"
                          className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                        >
                          <Select.ItemText>Screen share</Select.ItemText>
                          <Select.ItemIndicator className="ml-auto">
                            ✅
                          </Select.ItemIndicator>
                        </Select.Item>
                      </Select.Viewport>
                    </Select.Content>
                  </Select.Portal>
                </Select.Root>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Goal
              </label>
              <Select.Root
                value={formData.goal}
                onValueChange={(value) =>
                  setFormData({ ...formData, goal: value })
                }
              >
                <Select.Trigger className="w-full border border-gray-300 rounded-lg px-3 py-2 flex items-center justify-between h-9">
                  <Select.Value placeholder="Select a goal..." />
                  <Select.Icon>
                    <ChevronDown className="h-4 w-4" />
                  </Select.Icon>
                </Select.Trigger>
                <Select.Portal>
                  <Select.Content className="bg-white border-2 border-gray-200 rounded-lg p-1 z-10">
                    <Select.Viewport>
                      <Select.Item
                        value="Inform"
                        className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                      >
                        <Select.ItemText>Inform</Select.ItemText>
                        <Select.ItemIndicator className="ml-auto">
                          ✅
                        </Select.ItemIndicator>
                      </Select.Item>

                      <Select.Item
                        value="Close the deal"
                        className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                      >
                        <Select.ItemText>Close the deal</Select.ItemText>
                        <Select.ItemIndicator className="ml-auto">
                          ✅
                        </Select.ItemIndicator>
                      </Select.Item>

                      <Select.Item
                        value="Create a warm lead"
                        className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                      >
                        <Select.ItemText>Create a warm lead</Select.ItemText>
                        <Select.ItemIndicator className="ml-auto">
                          ✅
                        </Select.ItemIndicator>
                      </Select.Item>

                      <Select.Item
                        value="Qualify prospect"
                        className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                      >
                        <Select.ItemText>Qualify prospect</Select.ItemText>
                        <Select.ItemIndicator className="ml-auto">
                          ✅
                        </Select.ItemIndicator>
                      </Select.Item>

                      <Select.Item
                        value="Gather requirements"
                        className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                      >
                        <Select.ItemText>Gather requirements</Select.ItemText>
                        <Select.ItemIndicator className="ml-auto">
                          ✅
                        </Select.ItemIndicator>
                      </Select.Item>
                    </Select.Viewport>
                  </Select.Content>
                </Select.Portal>
              </Select.Root>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Allowed Behaviors/Style
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  "Friendly",
                  "Concise",
                  "Thoughtful",
                  "Professional",
                  "Enthusiastic",
                  "Empathetic",
                  "Direct",
                  "Collaborative",
                ].map((behavior) => (
                  <label key={behavior} className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.behaviors.includes(behavior)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setFormData({
                            ...formData,
                            behaviors: [...formData.behaviors, behavior],
                          });
                        } else {
                          setFormData({
                            ...formData,
                            behaviors: formData.behaviors.filter(
                              (b) => b !== behavior,
                            ),
                          });
                        }
                      }}
                      className="mr-2"
                    />
                    {behavior}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Context Document (Optional)
              </label>
              <input
                type="file"
                accept=".txt"
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    document: e.target.files?.[0] || null,
                  })
                }
                className="w-full border border-gray-300 rounded px-3 py-2"
              />
              <p className="text-xs text-gray-500 mt-1">
                Upload a .txt document containing context for the agent
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Additional Context (Optional)
              </label>
              <textarea
                value={formData.additionalContext}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    additionalContext: e.target.value,
                  })
                }
                placeholder="Any additional information that might help with the audit..."
                className="w-full border border-gray-300 rounded px-3 py-2 h-20"
              />
            </div>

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
                disabled={!formData.videoUrl}
                className="px-3 py-1 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-blue-700 bg-blue-500 text-white hover:border-blue-800 hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Submit Audit
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
