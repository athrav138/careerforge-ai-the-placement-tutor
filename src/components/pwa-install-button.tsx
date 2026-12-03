"use client";

import { Download } from "lucide-react";

export default function PwaInstallButton({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent("careerforge-open-install"))}
      className={className}
      aria-label="Install CareerForge AI"
    >
      <Download size={15} aria-hidden="true" />
      {!compact && <span>Install app</span>}
    </button>
  );
}
