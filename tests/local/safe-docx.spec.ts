import { deflateRawSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { detectResumeFileType } from "@/lib/resume-file-type";
import { extractResumeText } from "@/lib/resume-extraction";
import { extractSafeDocxText } from "@/lib/safe-docx";

type ZipFixtureEntry = {
  name: string;
  content: Buffer;
  method?: 0 | 8;
  compressed?: Buffer;
  declaredSize?: number;
  flags?: number;
};

function checksum(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(entries: ZipFixtureEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let localOffset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const method = entry.method ?? 8;
    const flags = entry.flags ?? 0x0800;
    const compressed = entry.compressed ?? (method === 8 ? deflateRawSync(entry.content) : entry.content);
    const crc = checksum(entry.content);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(entry.declaredSize ?? entry.content.length, 22);
    local.writeUInt16LE(name.length, 26);
    name.copy(local, 30);
    localParts.push(local, compressed);

    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(entry.declaredSize ?? entry.content.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(localOffset, 42);
    name.copy(central, 46);
    centralParts.push(central);
    localOffset += local.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function docx(content: Buffer | string, options: Partial<ZipFixtureEntry> = {}): Buffer {
  const xml = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
  return makeZip([{ name: "word/document.xml", content: xml, ...options }]);
}

const simpleDocument = `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Safe resume text</w:t></w:r></w:p></w:body></w:document>`;

test("extracts text from a valid bounded DOCX archive", async () => {
  const result = await extractSafeDocxText(docx(simpleDocument));
  expect(result).toContain("Safe resume text");
});

test("shared resume extraction retains the DOCX file type and text", async () => {
  const result = await extractResumeText("resume.docx", docx(simpleDocument));

  expect(result.fileType).toBe("DOCX");
  expect(result.extractedText).toContain("Safe resume text");
});

test("rejects invalid DOCX archives and incorrect signatures", async () => {
  await expect(extractSafeDocxText(Buffer.from("not a zip"))).rejects.toThrow();
  expect(detectResumeFileType("resume.docx", Buffer.from("not a zip"))).toBeNull();
});

test("rejects actual decompressed output that exceeds the declared size", async () => {
  await expect(extractSafeDocxText(docx(simpleDocument, { declaredSize: 10 }))).rejects.toThrow(/declared expanded-size/);
});

test("rejects excessive archive entry counts", async () => {
  const entries = Array.from({ length: 129 }, (_, index) => ({
    name: `word/media/${index}.bin`,
    content: Buffer.alloc(0),
    method: 0 as const,
  }));
  await expect(extractSafeDocxText(makeZip(entries))).rejects.toThrow(/Unsupported or malformed/);
});

test("rejects archives that exceed the total expanded-size budget", async () => {
  const noise = Buffer.alloc(64 * 1024);
  let seed = 0x12345678;
  for (let index = 0; index < noise.length; index += 1) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    noise[index] = seed & 0xff;
  }
  const repeated = Buffer.concat([Buffer.alloc(3 * 1024 * 1024 - noise.length, 0x61), noise]);
  const entries = Array.from({ length: 6 }, (_, index) => ({
    name: `word/media/${index}.bin`,
    content: repeated,
  }));
  await expect(extractSafeDocxText(makeZip(entries))).rejects.toThrow(/expanded-size limit/);
});

test("rejects an oversized individual archive entry", async () => {
  const expanded = Buffer.alloc(4 * 1024 * 1024 + 1, 0x61);
  await expect(extractSafeDocxText(docx(expanded))).rejects.toThrow(/entry exceeds the size limit/);
});

test("rejects suspicious compression ratios", async () => {
  await expect(extractSafeDocxText(docx(Buffer.alloc(100_000, 0x61)))).rejects.toThrow(/compression ratio/);
});

test("rejects path traversal and unexpected archive paths", async () => {
  await expect(extractSafeDocxText(makeZip([{ name: "word/../evil.xml", content: Buffer.from("x") }]))).rejects.toThrow(/Unsafe DOCX archive path/);
  await expect(extractSafeDocxText(makeZip([{ name: "evil.xml", content: Buffer.from("x") }]))).rejects.toThrow(/Unexpected DOCX archive path/);
});

test("rejects encrypted archive entries", async () => {
  await expect(extractSafeDocxText(docx(simpleDocument, { flags: 0x0801 }))).rejects.toThrow(/Unsupported or encrypted/);
});

test("ignores safe non-parser DOCX components after validating the archive", async () => {
  const archive = makeZip([
    { name: "word/document.xml", content: Buffer.from(simpleDocument) },
    { name: "word/media/photo.png", content: Buffer.from([0x89, 0x50, 0x4e, 0x47]), method: 0 },
    { name: "docProps/core.xml", content: Buffer.from("<coreProperties />") },
  ]);
  await expect(extractSafeDocxText(archive)).resolves.toContain("Safe resume text");
});

test("rejects malformed compressed entries", async () => {
  await expect(extractSafeDocxText(docx(simpleDocument, { compressed: Buffer.from([0x01, 0x02, 0x03]) }))).rejects.toThrow(/Unable to extract/);
});

test("terminates DOCX XML parsing when the worker timeout expires", async () => {
  await expect(extractSafeDocxText(docx(simpleDocument), 1)).rejects.toThrow(/processing timed out/);
});

test("rejects DTD and entity declarations before XML parsing", async () => {
  const xml = `<!DOCTYPE w:document [<!ENTITY x "unsafe">]><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>&x;</w:t></w:r></w:p></w:body></w:document>`;
  await expect(extractSafeDocxText(docx(xml))).rejects.toThrow(/forbidden declaration/);
});
