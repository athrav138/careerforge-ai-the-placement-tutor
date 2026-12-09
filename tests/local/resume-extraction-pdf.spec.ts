import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { extractResumeText } from "@/lib/resume-extraction";

const pdfFixture = readFileSync(path.join(process.cwd(), "tests", "fixtures", "resume-extraction.pdf"));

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
