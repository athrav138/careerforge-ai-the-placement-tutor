import { detectResumeFileType, type ResumeFileType } from "@/lib/resume-file-type";
import { MAX_EXTRACTED_TEXT_CHARACTERS, MAX_RESUME_FILE_BYTES } from "@/lib/resume-constants";

export { MAX_RESUME_FILE_BYTES } from "@/lib/resume-constants";

export type ResumeExtractionErrorCode =
  | "empty"
  | "too_large"
  | "unsupported"
  | "too_many_pages"
  | "unreadable"
  | "no_text"
  | "text_too_large"
  | "size_mismatch";

export class ResumeExtractionError extends Error {
  constructor(readonly code: ResumeExtractionErrorCode) {
    super(code);
    this.name = "ResumeExtractionError";
  }
}

export async function extractResumeText(
  fileName: string,
  bytes: Buffer,
): Promise<{ fileType: ResumeFileType; extractedText: string }> {
  if (bytes.length === 0) throw new ResumeExtractionError("empty");
  if (bytes.length > MAX_RESUME_FILE_BYTES) throw new ResumeExtractionError("too_large");

  const fileType = detectResumeFileType(fileName, bytes);
  if (!fileType) throw new ResumeExtractionError("unsupported");

  let extractedText: string;
  try {
    if (fileType === "PDF") {
      const { default: pdfParse } = await import("pdf-parse");
      const data = await pdfParse(bytes, { max: 100 });
      if (data.numpages > 100) throw new ResumeExtractionError("too_many_pages");
      extractedText = data.text;
    } else {
      const { extractSafeDocxText } = await import("@/lib/safe-docx");
      extractedText = await extractSafeDocxText(bytes);
    }
  } catch (error) {
    if (error instanceof ResumeExtractionError) throw error;
    throw new ResumeExtractionError("unreadable");
  }

  if (!extractedText || extractedText.trim().length === 0) {
    throw new ResumeExtractionError("no_text");
  }
  if (extractedText.length > MAX_EXTRACTED_TEXT_CHARACTERS) {
    throw new ResumeExtractionError("text_too_large");
  }

  return { fileType, extractedText };
}
