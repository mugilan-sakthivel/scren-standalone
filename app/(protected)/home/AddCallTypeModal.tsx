"use client";

import { useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Select from "@radix-ui/react-select";
import { X, ChevronDown, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

type Question = {
  question: string;
  description: string;
  answer_type: "Boolean" | "Multiple Choice" | "Text";
  options?: string[];
  character_limit?: number;
};

type SuggestedDoc = {
  name: string;
  reason: string;
  file?: File | null;
};

export type AddCallTypePayload = {
  call_type_name: string;
  call_type_description: string;
  auditing_questions: Question[];
  ai_suggested_docs: SuggestedDoc[];
};

type AddCallTypeModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: AddCallTypePayload) => Promise<void> | void;
};

export default function AddCallTypeModal({
  open,
  onOpenChange,
  onSubmit,
}: AddCallTypeModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [creating, setCreating] = useState(false); // for create step
  const [callTypeId, setCallTypeId] = useState<string | null>(null);

  // Page 1
  const [callTypeName, setCallTypeName] = useState("");
  const [callTypeDescription, setCallTypeDescription] = useState("");

  // Page 2
  const [questions, setQuestions] = useState<Question[]>([
    {
      question: "",
      description: "",
      answer_type: "Boolean",
      options: undefined,
      character_limit: undefined,
    },
  ]);

  // Page 3
  const [suggestedDocs, setSuggestedDocs] = useState<SuggestedDoc[]>([]);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!open) {
      setStep(1);
      setSubmitting(false);
      setCreating(false);
      setCallTypeId(null);
      setCallTypeName("");
      setCallTypeDescription("");
      setQuestions([
        {
          question: "",
          description: "",
          answer_type: "Boolean",
          options: undefined,
          character_limit: undefined,
        },
      ]);
      setSuggestedDocs([]);
    }
  }, [open]);

  const canGoNextFromStep1 = useMemo(() => {
    return (
      callTypeName.trim().length > 0 && callTypeDescription.trim().length > 0
    );
  }, [callTypeName, callTypeDescription]);

  const canProceedFromStep2 = useMemo(() => {
    if (questions.length === 0) return false;
    return questions.every((q) => {
      if (!q.question.trim()) return false;
      if (!q.answer_type) return false;
      if (q.answer_type === "Multiple Choice") {
        return (
          Array.isArray(q.options) &&
          q.options!.length >= 2 &&
          q.options!.every((o) => o.trim())
        );
      }
      if (q.answer_type === "Text") {
        return q.character_limit && q.character_limit > 0;
      }
      return true;
    });
  }, [questions]);

  const handleAddQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      {
        question: "",
        description: "",
        answer_type: "Boolean",
        options: undefined,
        character_limit: undefined,
      },
    ]);
  };

  const handleAnalyzeAndProceed = async () => {
    const payload = {
      call_type_name: callTypeName.trim(),
      call_type_description: callTypeDescription.trim(),
      auditing_questions: questions.map((q) => ({
        question: q.question.trim(),
        description: q.description.trim(),
        answer_type: q.answer_type,
        options:
          q.answer_type === "Multiple Choice"
            ? (q.options || []).map((o) => o.trim())
            : undefined,
        character_limit:
          q.answer_type === "Text" ? q.character_limit : undefined,
      })),
    };

    try {
      setCreating(true);
      const res = await fetch("/api/call-types/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Failed to create: ${res.status}`);
      }

      const data = await res.json();
      const generated: SuggestedDoc[] = data.required_documents.map(
        (doc: any) => ({
          name: doc.name,
          reason: doc.reason,
          file: null,
        }),
      );

      setCallTypeId(data.callTypeId);
      setSuggestedDocs(generated);
      setStep(3);
      toast.success("Call type created successfully!");
    } catch (error) {
      console.error("Failed to create call type:", error);
      toast.error((error as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const handleFinalize = async () => {
    if (!callTypeId) {
      alert("Unexpected error: callTypeId missing. Please retry.");
      return;
    }

    // Validate that all documents have files uploaded
    const missingFiles = suggestedDocs.filter((doc) => !doc.file);
    if (missingFiles.length > 0) {
      alert(
        `Please upload files for: ${missingFiles.map((d) => d.name).join(", ")}`,
      );
      return;
    }

    try {
      setSubmitting(true);

      // 1) Upload files to /api/call-types/upload
      const uploadedDocs = await Promise.all(
        suggestedDocs.map(async (doc) => {
          const formData = new FormData();
          formData.append("file", doc.file as File);
          formData.append("callTypeId", callTypeId);
          formData.append("fileName", (doc.file as File).name);

          const uploadRes = await fetch("/api/call-types/upload", {
            method: "POST",
            body: formData,
          });

          if (!uploadRes.ok) {
            const err = await uploadRes.json().catch(() => ({}));
            throw new Error(err.error || `Failed to upload ${doc.name}`);
          }

          const uploadData = await uploadRes.json(); // { key, fileName }
          return { name: doc.name, s3Key: uploadData.key };
        }),
      );

      // 2) Finalize the call type linking docs
      const finalizeRes = await fetch("/api/call-types/finalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callTypeId, documents: uploadedDocs }),
      });

      if (!finalizeRes.ok) {
        const err = await finalizeRes.json().catch(() => ({}));
        throw new Error(err.error || `Failed to finalize`);
      }

      // 3) Close modal
      onOpenChange(false);
      toast.success("Call type finalized successfully!");
    } catch (error) {
      console.error("Failed to finalize call type:", error);
      toast.error((error as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/20" />
        <Dialog.Content className="fixed left-1/2 top-1/2 overflow-auto -translate-x-1/2 -translate-y-1/2 bg-white p-6 w-full max-w-3xl max-h-[90vh] border border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <Dialog.Title className="text-lg font-semibold">
              Create New Call Type
            </Dialog.Title>
            <Dialog.Close asChild>
              <button className="p-1 hover:bg-gray-100 cursor-pointer rounded">
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Stepper */}
          <div className="flex items-center gap-2 text-xs mb-5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className={`flex items-center ${i !== 3 ? "gap-2" : ""}`}
              >
                <div
                  className={`h-6 min-w-6 rounded-full flex items-center justify-center border text-[11px] px-2 ${
                    step === i
                      ? "bg-blue-600 text-white border-blue-700"
                      : "bg-gray-100 text-gray-700 border-gray-300"
                  }`}
                >
                  {i}
                </div>
                {i !== 3 && <div className="w-8 h-px bg-gray-300" />}
              </div>
            ))}
          </div>

          {step === 1 && (
            <section className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Call Type Name
                </label>
                <input
                  type="text"
                  value={callTypeName}
                  onChange={(e) => setCallTypeName(e.target.value)}
                  className="w-full border text-sm border-gray-300 rounded-md px-3 py-2"
                  placeholder='Example: "Sales Call"'
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  value={callTypeDescription}
                  onChange={(e) => setCallTypeDescription(e.target.value)}
                  className="w-full border border-gray-300 text-sm rounded-md px-3 py-2 h-24"
                  placeholder='Example: "Auditing initial sales outreach calls."'
                  required
                />
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  disabled={!canGoNextFromStep1}
                  className="px-3 py-1 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-blue-700 bg-blue-500 text-white hover:border-blue-800 hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="space-y-4">
              {questions.map((q, idx) => (
                <div
                  key={idx}
                  className="border border-gray-200 rounded-lg p-4 pt-3 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-medium text-gray-700">
                      Question {idx + 1}
                    </div>
                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setQuestions((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="text-red-600 cursor-pointer text-xs flex items-center gap-1 hover:bg-red-50 px-2.5 rounded-md py-1.5"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Question
                    </label>
                    <input
                      type="text"
                      value={q.question}
                      onChange={(e) => {
                        const v = e.target.value;
                        setQuestions((prev) =>
                          prev.map((qq, i) =>
                            i === idx ? { ...qq, question: v } : qq,
                          ),
                        );
                      }}
                      className="w-full border border-gray-300 text-sm rounded-md px-3 py-2"
                      placeholder='Example: "Did the agent mention the new product discount?"'
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Description (optional)
                    </label>
                    <input
                      type="text"
                      value={q.description}
                      onChange={(e) => {
                        const v = e.target.value;
                        setQuestions((prev) =>
                          prev.map((qq, i) =>
                            i === idx ? { ...qq, description: v } : qq,
                          ),
                        );
                      }}
                      className="w-full border border-gray-300 text-sm rounded-md px-3 py-2"
                      placeholder='Example: "Check if the agent mentioned the new product discount."'
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Answer Type
                      </label>
                      <Select.Root
                        value={q.answer_type}
                        onValueChange={(value) => {
                          const v = value as Question["answer_type"];
                          setQuestions((prev) =>
                            prev.map((qq, i) =>
                              i === idx
                                ? {
                                    ...qq,
                                    answer_type: v,
                                    options:
                                      v === "Multiple Choice"
                                        ? qq.options && qq.options.length
                                          ? qq.options
                                          : ["Yes", "No"]
                                        : undefined,
                                    character_limit:
                                      v === "Text"
                                        ? qq.character_limit || 250
                                        : undefined,
                                  }
                                : qq,
                            ),
                          );
                        }}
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
                              {(
                                ["Boolean", "Multiple Choice", "Text"] as const
                              ).map((opt) => (
                                <Select.Item
                                  key={opt}
                                  value={opt}
                                  className="px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 rounded flex items-center"
                                >
                                  <Select.ItemText>{opt}</Select.ItemText>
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

                    {q.answer_type === "Multiple Choice" && (
                      <div className="col-span-1">
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Options
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {(q.options || []).map((opt, oi) => (
                            <div
                              key={oi}
                              className="flex items-center border border-gray-300 rounded px-2 py-1 text-xs gap-1"
                            >
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setQuestions((prev) =>
                                    prev.map((qq, i) =>
                                      i === idx
                                        ? {
                                            ...qq,
                                            options: (qq.options || []).map(
                                              (oo, ii) => (ii === oi ? v : oo),
                                            ),
                                          }
                                        : qq,
                                    ),
                                  );
                                }}
                                className="outline-none text-xs"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setQuestions((prev) =>
                                    prev.map((qq, i) =>
                                      i === idx
                                        ? {
                                            ...qq,
                                            options: (qq.options || []).filter(
                                              (_, ii) => ii !== oi,
                                            ),
                                          }
                                        : qq,
                                    ),
                                  )
                                }
                                className="text-gray-500 hover:text-red-600"
                                aria-label="Remove option"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              setQuestions((prev) =>
                                prev.map((qq, i) =>
                                  i === idx
                                    ? {
                                        ...qq,
                                        options: [
                                          ...(qq.options || []),
                                          "Option" +
                                            ((qq.options?.length || 0) + 1),
                                        ],
                                      }
                                    : qq,
                                ),
                              )
                            }
                            className="flex items-center gap-1 text-xs px-2 py-1 border border-gray-300 rounded hover:bg-gray-50"
                          >
                            <Plus className="h-3.5 w-3.5" /> Add option
                          </button>
                        </div>
                      </div>
                    )}

                    {q.answer_type === "Text" && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Character Limit
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={q.character_limit ?? 250}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setQuestions((prev) =>
                              prev.map((qq, i) =>
                                i === idx ? { ...qq, character_limit: v } : qq,
                              ),
                            );
                          }}
                          className="w-full border border-gray-300 text-sm rounded-md px-3 py-2"
                          placeholder="250"
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))}

              <div className="flex justify-between items-center mt-4">
                <button
                  type="button"
                  onClick={handleAddQuestion}
                  className="px-3 py-1 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-gray-300 bg-white text-gray-700 hover:border-gray-400 hover:bg-gray-50 flex items-center gap-1"
                >
                  <Plus className="h-4 w-4" /> Add Another Question
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-3 py-1 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-gray-300 bg-white text-gray-700 hover:border-gray-400 hover:bg-gray-50"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleAnalyzeAndProceed}
                    disabled={!canProceedFromStep2 || creating}
                    className="px-3 py-1 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-green-700 bg-green-500 text-white hover:border-green-800 hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {creating ? "Creating..." : "Create & Generate Docs"}
                  </button>
                </div>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="space-y-4">
              <p className="text-sm text-gray-700">
                Based on your auditing questions, the following documents are
                required for accurate evaluation:
              </p>

              <div className="space-y-3">
                {suggestedDocs.map((doc, idx) => (
                  <div
                    key={idx}
                    className="border border-gray-200 rounded-md p-4"
                  >
                    <div className="text-sm font-medium text-gray-900">
                      Required Document {idx + 1}
                    </div>
                    <div className="mt-1 text-sm">
                      <div>
                        <span className="font-medium">Name:</span> {doc.name}
                      </div>
                      <div className="text-gray-700">
                        <span className="font-medium">Reason:</span>{" "}
                        {doc.reason}
                      </div>
                    </div>
                    <div className="mt-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Upload Document
                      </label>
                      <input
                        type="file"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          setSuggestedDocs((prev) =>
                            prev.map((d, i) =>
                              i === idx ? { ...d, file } : d,
                            ),
                          );
                        }}
                        className="w-full border border-gray-300 text-sm rounded-md px-3 py-2"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-between items-center mt-4">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-3 py-1 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-gray-300 bg-white text-gray-700 hover:border-gray-400 hover:bg-gray-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleFinalize}
                  disabled={submitting}
                  className="px-3 py-1 text-sm font-medium cursor-pointer rounded-md border border-r-2 border-b-2 border-blue-700 bg-blue-500 text-white hover:border-blue-800 hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? "Finalizing..." : "Finalize & Complete"}
                </button>
              </div>
            </section>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
