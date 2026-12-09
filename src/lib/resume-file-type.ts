import { RESUME_ALLOWED_MIME_TYPES } from "@/lib/resume-constants";

export type ResumeFileType = "PDF" | "DOCX";

export function detectResumeFileType(fileName: string, bytes: Uint8Array): ResumeFileType | null {
  const isPdf = bytes.byteLength >= 5
    && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d;
  if (isPdf) return "PDF";

  const isDocx = fileName.toLowerCase().endsWith(".docx")
    && bytes.byteLength >= 4
    && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  return isDocx ? "DOCX" : null;
}

export function getResumeFileExtension(fileName: string): string {
  const trimmed = fileName.trim().toLowerCase();
  const dotIndex = trimmed.lastIndexOf(".");
  if (dotIndex <= 0 || dotIndex === trimmed.length - 1) return "";
  return trimmed.slice(dotIndex);
}

/**
 * Validate extension and declared MIME type against the magic-byte-detected format.
 * Browser-supplied MIME types are never trusted to accept a file, but blatantly
 * mismatched extensions or incompatible MIME types are rejected.
 */
export function validateResumeFileMetadata(
  fileName: string,
  declaredMimeType: string | null | undefined,
  detectedType: ResumeFileType | null,
): { ok: true; fileType: ResumeFileType } | { ok: false; error: string } {
  if (!detectedType) {
    return { ok: false, error: "Unsupported or corrupted file. Please upload a valid PDF or DOCX resume." };
  }

  const extension = getResumeFileExtension(fileName);
  const expectedExtension = detectedType === "PDF" ? ".pdf" : ".docx";
  if (extension !== expectedExtension) {
    return {
      ok: false,
      error: `File extension (${extension || "none"}) does not match the detected ${detectedType} file signature.`,
    };
  }

  const normalizedMime = declaredMimeType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalizedMime) {
    const allowedMimes: readonly string[] = RESUME_ALLOWED_MIME_TYPES[detectedType];
    if (!allowedMimes.includes(normalizedMime)) {
      return {
        ok: false,
        error: `Declared MIME type (${normalizedMime}) is not valid for a ${detectedType} resume.`,
      };
    }
  }

  return { ok: true, fileType: detectedType };
}
