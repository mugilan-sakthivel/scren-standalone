"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import Link from "next/link";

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
      <div className="mb-6">
        <Link
          href="/home"
          className="text-blue-500 hover:text-blue-700 mb-4 inline-block"
        >
          ← Back to Audits
        </Link>
        <h1 className="text-2xl font-bold">Audit Details</h1>
        <p className="text-gray-600">ID: {audit.id}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div className="border border-gray-300 rounded-md p-4">
          <h2 className="text-lg font-semibold mb-2">Basic Info</h2>
          <div className="space-y-2">
            <div><strong>Video URL:</strong> <a href={audit.videoUrl} target="_blank" className="text-blue-500">{audit.videoUrl}</a></div>
            <div><strong>Status:</strong> <span className={`font-medium ${audit.status === "Completed" ? "text-green-600" : audit.status === "Failed" ? "text-red-600" : "text-blue-600"}`}>{audit.status}</span></div>
            <div><strong>Created:</strong> {formatDistanceToNow(new Date(audit.created), { addSuffix: true })}</div>
            <div><strong>Call Type:</strong> {audit.callType}</div>
            <div><strong>Format:</strong> {audit.format}</div>
          </div>
        </div>

        {audit.errors.length > 0 && (
          <div className="border border-red-300 rounded-md p-4">
            <h2 className="text-lg font-semibold mb-2 text-red-600">Errors</h2>
            <ul className="list-disc list-inside space-y-1">
              {audit.errors.map((err, idx) => (
                <li key={idx} className="text-red-500">{err}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {audit.transcription && (
        <div className="border border-gray-300 rounded-md p-4 mb-6">
          <h2 className="text-lg font-semibold mb-2">Transcription</h2>
          <div className="bg-gray-50 p-4 rounded whitespace-pre-wrap text-sm">
            {audit.transcription}
          </div>
        </div>
      )}

      {audit.answers.length > 0 && (
        <div className="border border-gray-300 rounded-md p-4 mb-6">
          <h2 className="text-lg font-semibold mb-4">Answers</h2>
          <div className="space-y-4">
            {audit.answers.map((answer, idx) => (
              <div key={idx} className="border-b border-gray-200 pb-4 last:border-b-0">
                <h3 className="font-medium">{answer.question}</h3>
                <p className="text-sm text-gray-600 mb-2">Type: {answer.answerType}</p>
                <div className="mb-2">
                  <strong>Answer:</strong> {answer.answer}
                </div>
                {answer.justification && (
                  <div>
                    <strong>Justification:</strong> {answer.justification}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {audit.feedback.length > 0 && (
        <div className="border border-gray-300 rounded-md p-4">
          <h2 className="text-lg font-semibold mb-4">Feedback</h2>
          <div className="space-y-4">
            {audit.feedback.map((fb, idx) => (
              <div key={idx} className="border border-gray-200 rounded p-4">
                <h3 className="font-medium text-lg mb-2">{fb.title}</h3>
                <div className="mb-2">
                  <strong>Recommendation:</strong> {fb.recommendation}
                </div>
                <div className="mb-2">
                  <strong>Evidence:</strong> {fb.evidence}
                </div>
                <div className="mb-2">
                  <strong>Priority:</strong> <span className={`font-medium ${fb.priority === "HIGH" ? "text-red-600" : fb.priority === "MEDIUM" ? "text-yellow-600" : "text-green-600"}`}>{fb.priority}</span>
                </div>
                {fb.metric && (
                  <div>
                    <strong>Metric:</strong> {fb.metric}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}