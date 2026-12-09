"use client";

import { AlertCircle, CheckCircle2, Clock3, LoaderCircle, UploadCloud } from "lucide-react";

export function formatResumeStatusLabel(status: string): string {
  switch (status) {
    case "ANALYZED":
      return "Analyzed";
    case "PENDING":
      return "Queued";
    case "PROCESSING":
      return "Processing";
    case "FAILED":
      return "Failed";
    case "UPLOADED":
    default:
      return "Uploaded";
  }
}

export function ResumeStatusBadge({ status }: { status: string }) {
  if (status === "ANALYZED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-100">
        <CheckCircle2 size={13} aria-hidden="true" />
        <span>Analyzed</span>
      </span>
    );
  }

  if (status === "PROCESSING") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan/30 bg-cyan/10 px-2.5 py-1 text-xs font-semibold text-cyan-100">
        <LoaderCircle size={13} className="animate-spin" aria-hidden="true" />
        <span>Processing</span>
      </span>
    );
  }

  if (status === "PENDING") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-100">
        <Clock3 size={13} aria-hidden="true" />
        <span>Queued</span>
      </span>
    );
  }

  if (status === "FAILED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/30 bg-rose-400/10 px-2.5 py-1 text-xs font-semibold text-rose-100">
        <AlertCircle size={13} aria-hidden="true" />
        <span>Failed</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/30 bg-sky-400/10 px-2.5 py-1 text-xs font-semibold text-sky-100">
      <UploadCloud size={13} aria-hidden="true" />
      <span>Uploaded</span>
    </span>
  );
}
