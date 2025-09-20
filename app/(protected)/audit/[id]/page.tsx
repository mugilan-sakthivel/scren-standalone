"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

type AuditDetail = {
  id: string;
  videoUrl: string;
  status: "Processing" | "Completed" | "Failed";
  created: string;
  callType: string;
  format: string;
  transcription?: string;
  answers: {
    question: string;
    answerType: string;
    options: string[];
    characterLimit?: number;
    answer: string;
    justification?: string;
  }[];
  feedback: {
    title: string;
    recommendation: string;
    evidence: string;
    priority: string;
    metric: string;
  }[];
  errors: string[];
};

export default function AuditDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const [audit, setAudit] = useState<AuditDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;

    const fetchAudit = async () => {
      try {
        setError(null);
        const res = await fetch(`/api/audits/${id}`);
        if (!res.ok) throw new Error(`Failed to fetch audit: ${res.status}`);
        const data = await res.json();
        setAudit(data);
      } catch (e) {
        console.error("Failed to fetch audit:", e);
        setError("Failed to load audit details. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchAudit();
  }, [id]);

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-gray-500">Loading audit details...</div>
      </div>
    );
  }

  if (error || !audit) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-center">
          <div className="text-red-500 mb-4">{error || "Audit not found"}</div>
          <Link
            href="/home"
            className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
          >
            Back to Audits
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="mb-8">
        <Link
          href="/home"
          className="text-blue-500 items-center flex gap-1.5 hover:text-blue-700 mb-4"
        >
          <ArrowLeft className="w-5 h-5" /> Back to Audits
        </Link>
        <h1 className="text-2xl font-semibold">Audit Details</h1>
        <p className="text-gray-600">ID: {audit.id}</p>
      </div>

      <div className="flex mb-6">
        <div className="border border-gray-300 rounded-xl">
          <h2 className="text-lg font-medium mb-2 px-4 pt-2.5">Basic Info</h2>
          <div className="grid grid-cols-2 border-t border-gray-200 text-sm">
            <div className="border-r border-b border-gray-200 px-4 py-2.5 last:border-b-0">
              <span className="font-medium">Video URL:</span>{" "}
              <a
                href={audit.videoUrl}
                target="_blank"
                className="text-blue-500 hover:underline break-all"
              >
                {audit.videoUrl}
              </a>
            </div>
            <div className="flex justify-between border-b border-gray-200 px-4 py-2.5 last:border-b-0">
              <span className="font-medium">Status:</span>{" "}
              <span
                className={`font-medium ${audit.status === "Completed" ? "text-green-600" : audit.status === "Failed" ? "text-red-600" : "text-blue-600"}`}
              >
                {audit.status}
              </span>
            </div>
            <div className="flex justify-between border-r border-b border-gray-200 px-4 py-2.5 last:border-b-0">
              <span className="font-medium">Created:</span>{" "}
              <span className="text-gray-600">
                {formatDistanceToNow(new Date(audit.created), {
                  addSuffix: true,
                })}
              </span>
            </div>
            <div className="flex justify-between border-b border-gray-200 px-4 py-2.5 last:border-b-0">
              <span className="font-medium">Call Type:</span>{" "}
              <span className="text-gray-600">{audit.callType}</span>
            </div>
            <div className="flex justify-between border-r border-b border-gray-200 px-4 py-2.5 last:border-b-0">
              <span className="font-medium">Format:</span>{" "}
              <span className="text-gray-600">{audit.format}</span>
            </div>
          </div>
        </div>

        {audit.errors.length > 0 && (
          <div className="border border-red-300 rounded-md p-4">
            <h2 className="text-lg font-semibold mb-2 text-red-600">Errors</h2>
            <ul className="list-disc list-inside space-y-1">
              {audit.errors.map((err, idx) => (
                <li key={idx} className="text-red-500">
                  {err}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {audit.transcription && (
        <div className="border border-gray-300  overflow-hidden rounded-xl mb-6">
          <h2 className="text-lg font-medium mb-2 px-4 pt-2.5">
            Transcription
          </h2>
          <div className="border-t h-96 overflow-y-scroll border-gray-200">
            {audit.transcription
              .split("\n")
              .filter((line) => line.trim())
              .map((line, idx) => {
                // Parse the transcription line format: [langCode][speaker][timestamp][text]
                const match = line.match(
                  /^\[([^\]]+)\]\[([^\]]+)\]\[([^\]]+)\]\[([^\]]+)\]$/,
                );
                if (match) {
                  const [, langCode, speaker, timestamp, text] = match;
                  return (
                    <div
                      key={idx}
                      className="flex items-start border-b border-gray-200 last:border-b-0 px-4 py-2 bg-gray-50 hover:bg-gray-50"
                    >
                      <div className="flex-shrink-0 w-16 text-xs text-gray-500 font-mono">
                        {timestamp}
                      </div>
                      <div className="flex-shrink-0 w-20 mt-0.5 text-xs">
                        <span
                          className={`px-2 text-[11px] py-0.5 rounded-full text-white font-medium ${
                            speaker === "agent" ? "bg-blue-500" : "bg-green-500"
                          }`}
                        >
                          {speaker}
                        </span>
                      </div>
                      <div className="flex-shrink-0 w-12 text-xs text-gray-400 font-mono">
                        {langCode}
                      </div>
                      <div className="flex-1 text-sm text-gray-800 leading-normal">
                        {text}
                      </div>
                    </div>
                  );
                }
                // Fallback for unparsed lines
                return (
                  <div
                    key={idx}
                    className="border-b border-gray-200 last:border-b-0 px-4 py-2 text-sm bg-gray-50 text-gray-600"
                  >
                    {line}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {audit.answers.length > 0 && (
        <div className="border border-gray-300 rounded-xl mb-6">
          <h2 className="text-lg font-medium mb-2 px-4 pt-2.5">Answers</h2>
          <div className="border-t border-gray-200">
            {audit.answers.map((answer, idx) => (
              <div
                key={idx}
                className="border-b border-gray-200 last:border-b-0 px-4 py-3"
              >
                <div className="mb-2">
                  <span className="font-medium text-gray-900">
                    {answer.question}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="font-medium">Type:</span>{" "}
                    <span className="text-gray-600">{answer.answerType}</span>
                  </div>
                  {answer.characterLimit && (
                    <div>
                      <span className="font-medium">Character Limit:</span>{" "}
                      <span className="text-gray-600">
                        {answer.characterLimit}
                      </span>
                    </div>
                  )}
                </div>
                <div className="mt-2">
                  <span className="font-medium">Answer:</span>{" "}
                  <span className="text-gray-800">{answer.answer}</span>
                </div>
                {answer.justification && (
                  <div className="mt-2">
                    <span className="font-medium">Justification:</span>{" "}
                    <span className="text-gray-800">
                      {answer.justification
                        .split(/(\[[^\]]+\]\[[^\]]+\]\[[^\]]+\]\[[^\]]+\])/)
                        .map((part, idx) => {
                          if (
                            part.match(
                              /^\[[^\]]+\]\[[^\]]+\]\[[^\]]+\]\[[^\]]+\]$/,
                            )
                          ) {
                            return (
                              <span
                                key={idx}
                                className="bg-gray-100 px-2 py-0.5 rounded text-sm font-mono border-gray-300 text-gray-700 border"
                              >
                                {part}
                              </span>
                            );
                          }
                          return part;
                        })}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {audit.feedback.length > 0 && (
        <div className="border border-gray-300 rounded-xl mb-16">
          <h2 className="text-lg font-medium mb-2 px-4 pt-2.5">Feedback</h2>
          <div className="border-t border-gray-200">
            {audit.feedback.map((fb, idx) => (
              <div
                key={idx}
                className="border-b border-gray-200 last:border-b-0 px-4 py-3"
              >
                <div className="mb-5 mt-1">
                  <span className="font-medium text-gray-900 text-base">
                    {fb.title}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm mb-5">
                  <div>
                    <span className="font-medium">Priority:</span>{" "}
                    <span
                      className={`font-medium ${fb.priority === "HIGH" ? "text-red-600" : fb.priority === "MEDIUM" ? "text-yellow-600" : "text-green-600"}`}
                    >
                      {fb.priority}
                    </span>
                  </div>
                  {fb.metric && (
                    <div>
                      <span className="font-medium">Metric:</span>{" "}
                      <span className="text-gray-600">{fb.metric}</span>
                    </div>
                  )}
                </div>
                <div className="mb-2">
                  <span className="font-medium">Recommendation:</span>{" "}
                  <span className="text-gray-800">{fb.recommendation}</span>
                </div>
                <div>
                  <span className="font-medium">Evidence:</span>{" "}
                  <span className="text-gray-800">
                    {fb.evidence
                      .split(/(\[[^\]]+\]\[[^\]]+\]\[[^\]]+\]\[[^\]]+\])/)
                      .map((part, idx) => {
                        if (
                          part.match(
                            /^\[[^\]]+\]\[[^\]]+\]\[[^\]]+\]\[[^\]]+\]$/,
                          )
                        ) {
                          return (
                            <span
                              key={idx}
                              className="bg-gray-100 px-2 py-0.5 rounded text-sm font-mono border-gray-300 text-gray-700 border"
                            >
                              {part}
                            </span>
                          );
                        }
                        return part;
                      })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
