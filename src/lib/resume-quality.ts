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
