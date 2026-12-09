import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { assessExtractionQuality, extractResumeText, getResumeExtractionErrorMessage } from "@/lib/resume-extraction";
import { detectResumeFileType, validateResumeFileMetadata } from "@/lib/resume-file-type";

const pdfFixture = readFileSync(path.join(process.cwd(), "tests", "fixtures", "resume-extraction.pdf"));

async function buildSyntheticPdf(pagesText: string[]): Promise<Buffer> {
  // Load the known-good fixture first so pdf-lib preserves its compatible PDF structure.
  const doc = await PDFDocument.load(pdfFixture);
  while (doc.getPageCount() > 0) doc.removePage(0);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const text of pagesText) {
    const page = doc.addPage([600, 800]);
    if (text) page.drawText(text, { x: 40, y: 740, size: 12, font });
  }
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

test("shared resume extraction parses a valid PDF and reports its page count", async () => {
  const expectedText = "CareerForge local PDF extraction verification";
  const { default: pdfParse } = await import("pdf-parse");
  const parsed = await pdfParse(pdfFixture, { max: 100 });
  const extracted = await extractResumeText("resume.pdf", pdfFixture);

  expect(parsed.numpages).toBe(1);
  expect(parsed.text).toContain(expectedText);
  expect(extracted).toEqual({ fileType: "PDF", extractedText: parsed.text });
});

test("resume extraction rejects malformed and oversized PDFs", async () => {
  await expect(extractResumeText("resume.pdf", Buffer.from("%PDF-1.4\ninvalid")))
    .rejects.toMatchObject({ code: "unreadable" });
  await expect(extractResumeText("resume.pdf", Buffer.alloc(5 * 1024 * 1024 + 1)))
    .rejects.toMatchObject({ code: "too_large" });
});

test("extracts multi-page PDFs in reading order and rejects empty, scanned, encrypted, and >100-page PDFs", async () => {
  const multiPage = await buildSyntheticPdf([
    "Page One Summary: Software Intern",
    "Page Two Projects: TypeScript PostgreSQL API",
  ]);
  const { default: pdfParse } = await import("pdf-parse");
  const parsed = await pdfParse(multiPage, { max: 100 });
  expect(parsed.numpages).toBe(2);
  const extracted = await extractResumeText("multi.pdf", multiPage);
  expect(extracted.fileType).toBe("PDF");
  expect(extracted.extractedText).toContain("Page One Summary");
  expect(extracted.extractedText).toContain("Page Two Projects");
  expect(extracted.extractedText.indexOf("Page One")).toBeLessThan(extracted.extractedText.indexOf("Page Two"));

  const scannedPdf = await buildSyntheticPdf([""]);
  await expect(extractResumeText("scanned.pdf", scannedPdf))
    .rejects.toMatchObject({ code: "scanned_pdf" });
  expect(getResumeExtractionErrorMessage("scanned_pdf")).toContain("OCR is not currently supported");

  const emptyBuffer = Buffer.alloc(0);
  await expect(extractResumeText("empty.pdf", emptyBuffer)).rejects.toMatchObject({ code: "empty" });

  const tooManyPagesPdf = await buildSyntheticPdf(Array.from({ length: 101 }, () => ""));
  await expect(extractResumeText("long.pdf", tooManyPagesPdf)).rejects.toMatchObject({ code: "too_many_pages" });

  // Synthetic PDF containing an /Encrypt trailer dictionary triggers encrypted classification or unreadable.
  const encryptedLike = Buffer.from(
    "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R /Encrypt 2 0 R >>\n%%EOF",
  );
  await expect(extractResumeText("protected.pdf", encryptedLike)).rejects.toMatchObject({
    name: "ResumeExtractionError",
  });
});

test("validateResumeFileMetadata enforces matching extensions and rejects spoofed MIME types", () => {
  const pdfMagic = new TextEncoder().encode("%PDF-1.7\n");
  const docxMagic = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00]);

  expect(validateResumeFileMetadata("resume.pdf", "application/pdf", detectResumeFileType("resume.pdf", pdfMagic))).toEqual({
    ok: true,
    fileType: "PDF",
  });
  expect(validateResumeFileMetadata("resume.docx", "application/pdf", detectResumeFileType("resume.docx", pdfMagic))).toMatchObject({
    ok: false,
  });
  expect(validateResumeFileMetadata("resume.pdf", "text/html", detectResumeFileType("resume.pdf", pdfMagic))).toMatchObject({
    ok: false,
  });
  expect(
    validateResumeFileMetadata(
      "resume.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      detectResumeFileType("resume.docx", docxMagic),
    ),
  ).toEqual({
    ok: true,
    fileType: "DOCX",
  });
});

test("assessExtractionQuality detects extremely short, repeated, and unreadable text", () => {
  const shortQuality = assessExtractionQuality("Hi there");
  expect(shortQuality.isExtremelyShort).toBe(true);
  expect(shortQuality.reliable).toBe(false);

  const repeatedLines = Array.from({ length: 12 }, (_, idx) => (idx % 2 === 0 ? "Same header line" : "Same subheader line")).join("\n");
  const repeatedQuality = assessExtractionQuality(repeatedLines);
  expect(repeatedQuality.hasHighRepetition).toBe(true);

  const garbledQuality = assessExtractionQuality("\uFFFD".repeat(50) + " abc def");
  expect(garbledQuality.hasUnreadableStructure).toBe(true);
  expect(garbledQuality.reliable).toBe(false);
});
