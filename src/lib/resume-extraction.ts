import { createRequire } from "node:module";
import path from "node:path";
import { detectResumeFileType, type ResumeFileType } from "@/lib/resume-file-type";
import {
  MAX_EXTRACTED_TEXT_CHARACTERS,
  MAX_PDF_PAGES,
  MAX_RESUME_FILE_BYTES,
  PDF_PROCESSING_TIMEOUT_MS,
} from "@/lib/resume-constants";

export { MAX_RESUME_FILE_BYTES } from "@/lib/resume-constants";

export type ResumeExtractionErrorCode =
  | "empty"
  | "too_large"
  | "unsupported"
  | "too_many_pages"
  | "encrypted"
  | "scanned_pdf"
  | "unreadable"
  | "no_text"
  | "text_too_large"
  | "timeout"
  | "size_mismatch";

export class ResumeExtractionError extends Error {
  constructor(readonly code: ResumeExtractionErrorCode, detail?: string) {
    super(detail || code);
    this.name = "ResumeExtractionError";
  }
}

export type ExtractionQualityReport = {
  characterCount: number;
  wordCount: number;
  lineCount: number;
  pageCount: number | null;
  isExtremelyShort: boolean;
  hasHighRepetition: boolean;
  hasUnreadableStructure: boolean;
  reliable: boolean;
  warnings: string[];
};

type PdfTextContentItem = {
  str: string;
  transform?: number[];
};

type PdfPage = {
  getTextContent: (options: { normalizeWhitespace: boolean; disableCombineTextItems: boolean }) => Promise<{
    items: PdfTextContentItem[];
  }>;
};

type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
  destroy: () => Promise<void> | void;
};

type PdfJsModule = {
  disableWorker?: boolean;
  getDocument: (data: Uint8Array | Buffer) => Promise<PdfDocument>;
};

function loadPdfJs(): PdfJsModule {
  const subpath = "pdf-parse/lib/pdf.js/v1.10.100/build/pdf.js";
  try {
    if (typeof require === "function") {
      return require(subpath) as PdfJsModule;
    }
  } catch {
    // Fallback to createRequire below when global require is unavailable.
  }

  for (const base of ["/opt/function/package.json", path.join(process.cwd(), "package.json")]) {
    try {
      return createRequire(base)(subpath) as PdfJsModule;
    } catch {
      // Try next candidate.
    }
  }

  throw new ResumeExtractionError("unreadable");
}

function renderPdfPage(pageData: PdfPage): Promise<string> {
  return pageData
    .getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false })
    .then((textContent) => {
      let lastY: number | undefined;
      let text = "";
      for (const item of textContent.items) {
        const currentY = item.transform?.[5];
        if (lastY === currentY || !lastY) {
          text += item.str;
        } else {
          text += `\n${item.str}`;
        }
        lastY = currentY;
      }
      return text;
    });
}

function isEncryptedPdfError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = (error as { name?: unknown }).name;
  const message = (error as { message?: unknown }).message;
  if (name === "PasswordException") return true;
  return typeof message === "string" && /password|encrypted/i.test(message);
}

async function extractPdfText(bytes: Buffer): Promise<{ text: string; numPages: number }> {
  const pdfjs = loadPdfJs();
  pdfjs.disableWorker = true;

  const work = (async () => {
    let doc: PdfDocument | null = null;
    try {
      doc = await pdfjs.getDocument(bytes);
    } catch (error) {
      if (isEncryptedPdfError(error)) {
        throw new ResumeExtractionError("encrypted");
      }
      throw new ResumeExtractionError("unreadable");
    }

    try {
      if (doc.numPages > MAX_PDF_PAGES) {
        throw new ResumeExtractionError("too_many_pages");
      }

      let combinedText = "";
      for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
        const pageText = await doc
          .getPage(pageNumber)
          .then((page) => renderPdfPage(page))
          .catch(() => "");
        combinedText = `${combinedText}\n\n${pageText}`;
        if (combinedText.length > MAX_EXTRACTED_TEXT_CHARACTERS) {
          throw new ResumeExtractionError("text_too_large");
        }
      }
      return { text: combinedText, numPages: doc.numPages };
    } finally {
      try {
        await doc.destroy();
      } catch {
        // Ignore cleanup failures after extraction.
      }
    }
  })();

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ResumeExtractionError("timeout")), PDF_PROCESSING_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function getResumeExtractionErrorMessage(code: ResumeExtractionErrorCode): string {
  switch (code) {
    case "empty":
      return "The uploaded file is empty. Choose a non-empty PDF or DOCX resume.";
    case "too_large":
      return "The resume file exceeds the 5 MB limit. Compress or trim the document and upload again.";
    case "unsupported":
      return "Unsupported file format. Upload a valid PDF or DOCX resume.";
    case "too_many_pages":
      return `The PDF exceeds the maximum supported limit of ${MAX_PDF_PAGES} pages.`;
    case "encrypted":
      return "This PDF is password-protected or encrypted. Export an unprotected PDF and upload again.";
    case "scanned_pdf":
      return "No selectable text was found in this PDF (it appears to be scanned or image-only). OCR is not currently supported—please upload a text-based PDF or DOCX.";
    case "no_text":
      return "No readable text could be extracted from this resume.";
    case "text_too_large":
      return "The extracted text exceeds CareerForge's safe character limit.";
    case "timeout":
      return "Processing this document took too long. Export a simpler PDF or DOCX and try again.";
    case "size_mismatch":
      return "The stored file size did not match the uploaded resume. Please upload the file again.";
    case "unreadable":
    default:
      return "This resume could not be read because the file is malformed or corrupted.";
  }
}

export function assessExtractionQuality(
  extractedText: string,
  pageCount: number | null = null,
): ExtractionQualityReport {
  const trimmed = extractedText.trim();
  const characterCount = trimmed.length;
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const lineCount = lines.length;

  const warnings: string[] = [];
  const isExtremelyShort = characterCount < 150 || wordCount < 25;
  if (isExtremelyShort) {
    warnings.push(
      "Very little text was extracted from this resume. Confirm it is not mostly images or missing sections.",
    );
  }

  let hasHighRepetition = false;
  if (lineCount >= 6) {
    const normalizedLines = lines.map((line) => line.toLowerCase().replace(/\s+/g, " "));
    const uniqueCount = new Set(normalizedLines).size;
    const duplicateRatio = (lineCount - uniqueCount) / lineCount;
    if (duplicateRatio >= 0.45) {
      hasHighRepetition = true;
      warnings.push(
        "Repeated lines or duplicated blocks were detected in the extracted text. Review formatting to avoid parsing artifacts.",
      );
    }
  }

  const replacementChars = (trimmed.match(/\uFFFD/g) ?? []).length;
  const alphabeticWords = words.filter((word) => /[a-zA-Z]{2,}/.test(word)).length;
  const hasUnreadableStructure =
    characterCount > 0 &&
    ((replacementChars / characterCount) > 0.05 || (wordCount >= 10 && alphabeticWords / wordCount < 0.2));
  if (hasUnreadableStructure) {
    warnings.push(
      "The extracted text contains unreadable symbols or encoding artifacts. Export the resume cleanly as a standard PDF or DOCX.",
    );
  }

  return {
    characterCount,
    wordCount,
    lineCount,
    pageCount,
    isExtremelyShort,
    hasHighRepetition,
    hasUnreadableStructure,
    reliable: !isExtremelyShort && !hasUnreadableStructure,
    warnings,
  };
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
  let pdfPages = 0;
  try {
    if (fileType === "PDF") {
      const pdfResult = await extractPdfText(bytes);
      extractedText = pdfResult.text;
      pdfPages = pdfResult.numPages;
    } else {
      const { extractSafeDocxText } = await import("@/lib/safe-docx");
      extractedText = await extractSafeDocxText(bytes);
    }
  } catch (error) {
    if (error instanceof ResumeExtractionError) throw error;
    if (isEncryptedPdfError(error)) throw new ResumeExtractionError("encrypted");
    throw new ResumeExtractionError("unreadable");
  }

  if (!extractedText || extractedText.trim().length === 0) {
    if (fileType === "PDF" && pdfPages > 0) {
      throw new ResumeExtractionError("scanned_pdf");
    }
    throw new ResumeExtractionError("no_text");
  }
  if (extractedText.length > MAX_EXTRACTED_TEXT_CHARACTERS) {
    throw new ResumeExtractionError("text_too_large");
  }

  return { fileType, extractedText };
}

/**
 * Validate an uploaded resume buffer before persisting it to private object storage.
 * Rejects empty, oversized, encrypted, corrupt, scanned-only, or maliciously crafted archives.
 */
export async function validateUploadedResumeDocument(
  fileName: string,
  bytes: Buffer,
): Promise<{ fileType: ResumeFileType; quality: ExtractionQualityReport }> {
  const { fileType, extractedText } = await extractResumeText(fileName, bytes);
  if (fileType === "DOCX") {
    const { validateSafeDocxArchive } = await import("@/lib/safe-docx");
    await validateSafeDocxArchive(bytes);
  }
  const quality = assessExtractionQuality(extractedText);
  if (quality.hasUnreadableStructure && quality.wordCount < 5) {
    throw new ResumeExtractionError("unreadable");
  }
  return { fileType, quality };
}
