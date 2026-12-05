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
