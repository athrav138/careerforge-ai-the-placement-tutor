export const MAX_RESUME_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_EXTRACTED_TEXT_CHARACTERS = 500_000;
export const MAX_PDF_PAGES = 100;
export const PDF_PROCESSING_TIMEOUT_MS = 12_000;
export const STALE_PROCESSING_TIMEOUT_MINUTES = 16;

export const RESUME_STATUSES = [
  "PENDING",
  "PROCESSING",
  "UPLOADED",
  "ANALYZED",
  "FAILED",
] as const;

export type ResumeStatus = (typeof RESUME_STATUSES)[number];

export const RESUME_ALLOWED_MIME_TYPES = {
  PDF: ["application/pdf", "application/x-pdf"],
  DOCX: [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/octet-stream",
    "application/zip",
  ],
} as const;
