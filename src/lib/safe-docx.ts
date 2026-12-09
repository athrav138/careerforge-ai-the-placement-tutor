import { createRequire } from "node:module";
import path from "node:path";
import { Readable } from "node:stream";
import { Worker } from "node:worker_threads";
import { createInflateRaw } from "node:zlib";

const MAX_ARCHIVE_ENTRIES = 128;
const MAX_ENTRY_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_DECLARED_BYTES = 16 * 1024 * 1024;
const MAX_TOTAL_PARSED_XML_BYTES = 12 * 1024 * 1024;
const MAX_COMPRESSION_RATIO = 100;
const MAX_PROCESSING_MS = 8_000;
const MAX_XML_BYTES = 4 * 1024 * 1024;

const PARSER_ENTRIES = new Set([
  "[Content_Types].xml",
  "_rels/.rels",
  "word/document.xml",
  "word/_rels/document.xml.rels",
  "word/styles.xml",
  "word/_rels/styles.xml.rels",
  "word/numbering.xml",
  "word/_rels/numbering.xml.rels",
  "word/comments.xml",
  "word/_rels/comments.xml.rels",
  "word/footnotes.xml",
  "word/_rels/footnotes.xml.rels",
  "word/endnotes.xml",
  "word/_rels/endnotes.xml.rels",
]);

type CentralEntry = {
  name: string;
  flags: number;
  method: number;
  crc32: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
};

export type SafeDocxFile = {
  exists(name: string): boolean;
  read(name: string, encoding?: string): Promise<Uint8Array | string>;
};

export class DocxArchiveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DocxArchiveError";
  }
}

const crcTable = new Uint32Array(256);
for (let i = 0; i < crcTable.length; i += 1) {
  let value = i;
  for (let bit = 0; bit < 8; bit += 1) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
  crcTable[i] = value >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function ensureRange(buffer: Buffer, offset: number, length: number, boundary = buffer.length): void {
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0 || offset + length > boundary) {
    throw new DocxArchiveError("Malformed DOCX ZIP archive.");
  }
}

function decodeName(bytes: Buffer, utf8: boolean): string {
  try {
    return new TextDecoder(utf8 ? "utf-8" : "ascii", { fatal: true }).decode(bytes);
  } catch {
    throw new DocxArchiveError("Malformed DOCX ZIP filename.");
  }
}

function validateExtraFields(extra: Buffer): void {
  let offset = 0;
  while (offset < extra.length) {
    if (offset + 4 > extra.length) throw new DocxArchiveError("Malformed DOCX ZIP extra fields.");
    const fieldId = extra.readUInt16LE(offset);
    const fieldSize = extra.readUInt16LE(offset + 2);
    if (offset + 4 + fieldSize > extra.length) throw new DocxArchiveError("Malformed DOCX ZIP extra fields.");
    if (fieldId === 0x0001) throw new DocxArchiveError("ZIP64 DOCX archives are not supported.");
    offset += 4 + fieldSize;
  }
}

function validateArchivePath(name: string): void {
  if (!name || name.includes("\\") || name.includes("\0") || name.startsWith("/") || /^[A-Za-z]:/.test(name)) {
    throw new DocxArchiveError("Unsafe DOCX archive path.");
  }
  const parts = name.split("/");
  const pathParts = name.endsWith("/") ? parts.slice(0, -1) : parts;
  if (pathParts.some((part) => !part || part === "." || part === "..")) {
    throw new DocxArchiveError("Unsafe DOCX archive path.");
  }
  const root = pathParts[0];
  if (root !== "[Content_Types].xml" && !["_rels", "word", "docProps", "customXml", "customUI"].includes(root ?? "")) {
    throw new DocxArchiveError("Unexpected DOCX archive path.");
  }
  if (root === "[Content_Types].xml" && pathParts.length !== 1) {
    throw new DocxArchiveError("Unexpected DOCX archive path.");
  }
}

function findEndOfCentralDirectory(buffer: Buffer): number {
  const earliest = Math.max(0, buffer.length - 65_557);
  for (let offset = buffer.length - 22; offset >= earliest; offset -= 1) {
    if (buffer.readUInt32LE(offset) !== 0x06054b50) continue;
    const commentLength = buffer.readUInt16LE(offset + 20);
    if (offset + 22 + commentLength === buffer.length) return offset;
  }
  throw new DocxArchiveError("Malformed DOCX ZIP archive.");
}

function readCentralDirectory(buffer: Buffer): { entries: CentralEntry[]; centralOffset: number } {
  const eocd = findEndOfCentralDirectory(buffer);
  ensureRange(buffer, eocd, 22);
  const disk = buffer.readUInt16LE(eocd + 4);
  const centralDisk = buffer.readUInt16LE(eocd + 6);
  const entriesOnDisk = buffer.readUInt16LE(eocd + 8);
  const entryCount = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  if (disk !== 0 || centralDisk !== 0 || entriesOnDisk !== entryCount || entryCount > MAX_ARCHIVE_ENTRIES
    || entryCount === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff
    || centralOffset + centralSize !== eocd) {
    throw new DocxArchiveError("Unsupported or malformed DOCX ZIP archive.");
  }

  const entries: CentralEntry[] = [];
  let offset = centralOffset;
  let declaredTotal = 0;
  const names = new Set<string>();
  for (let index = 0; index < entryCount; index += 1) {
    ensureRange(buffer, offset, 46, eocd);
    if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new DocxArchiveError("Malformed DOCX ZIP directory.");
    const flags = buffer.readUInt16LE(offset + 8);
    const method = buffer.readUInt16LE(offset + 10);
    const crc = buffer.readUInt32LE(offset + 16);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const diskStart = buffer.readUInt16LE(offset + 34);
    const localOffset = buffer.readUInt32LE(offset + 42);
    ensureRange(buffer, offset + 46, nameLength + extraLength + commentLength, eocd);
    validateExtraFields(buffer.subarray(offset + 46 + nameLength, offset + 46 + nameLength + extraLength));
    if ((flags & ~0x080e) !== 0 || (flags & 0x0001) !== 0 || diskStart !== 0
      || compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff
      || ![0, 8].includes(method)) {
      throw new DocxArchiveError("Unsupported or encrypted DOCX ZIP entry.");
    }
    const name = decodeName(buffer.subarray(offset + 46, offset + 46 + nameLength), (flags & 0x0800) !== 0);
    validateArchivePath(name);
    if (names.has(name)) throw new DocxArchiveError("Duplicate DOCX ZIP entry.");
    names.add(name);

    const isDirectory = name.endsWith("/");
    if (isDirectory) {
      if (compressedSize !== 0 || uncompressedSize !== 0 || crc !== 0) {
        throw new DocxArchiveError("Malformed DOCX directory entry.");
      }
    } else {
      if (compressedSize > MAX_ENTRY_BYTES || uncompressedSize > MAX_ENTRY_BYTES) {
        throw new DocxArchiveError("DOCX archive entry exceeds the size limit.");
      }
      declaredTotal += uncompressedSize;
      if (declaredTotal > MAX_TOTAL_DECLARED_BYTES) throw new DocxArchiveError("DOCX archive exceeds the expanded-size limit.");
      if (uncompressedSize > 0 && (compressedSize === 0 || uncompressedSize / compressedSize > MAX_COMPRESSION_RATIO)) {
        throw new DocxArchiveError("DOCX archive compression ratio exceeds the limit.");
      }
      if (method === 0 && compressedSize !== uncompressedSize) throw new DocxArchiveError("Malformed stored DOCX ZIP entry.");
    }

    entries.push({ name, flags, method, crc32: crc, compressedSize, uncompressedSize, localOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  if (offset !== eocd) throw new DocxArchiveError("Malformed DOCX ZIP directory length.");
  return { entries, centralOffset };
}

async function inflateBounded(compressed: Buffer, entry: CentralEntry, signal: AbortSignal): Promise<Buffer> {
  if (entry.method === 0) {
    if (compressed.length !== entry.uncompressedSize) throw new DocxArchiveError("DOCX entry size does not match its ZIP directory.");
    return Buffer.from(compressed);
  }

  const inflater = createInflateRaw({ chunkSize: 16 * 1024 });
  const abort = () => inflater.destroy(new DocxArchiveError("DOCX extraction timed out."));
  signal.addEventListener("abort", abort, { once: true });
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    const source = Readable.from([compressed]);
    source.pipe(inflater);
    for await (const chunk of inflater) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
      total += bytes.length;
      if (total > MAX_ENTRY_BYTES || total > entry.uncompressedSize) {
        inflater.destroy();
        source.destroy();
        throw new DocxArchiveError("DOCX entry exceeded its declared expanded-size limit.");
      }
      chunks.push(bytes);
    }
  } catch (error) {
    if (error instanceof DocxArchiveError) throw error;
    throw new DocxArchiveError("Unable to extract DOCX ZIP entry.");
  } finally {
    signal.removeEventListener("abort", abort);
  }
  if (total !== entry.uncompressedSize) throw new DocxArchiveError("DOCX entry size does not match its ZIP directory.");
  return Buffer.concat(chunks, total);
}

function checkLocalRecord(buffer: Buffer, entry: CentralEntry, centralOffset: number): { dataOffset: number; recordEnd: number } {
  ensureRange(buffer, entry.localOffset, 30, centralOffset);
  const offset = entry.localOffset;
  if (buffer.readUInt32LE(offset) !== 0x04034b50) throw new DocxArchiveError("Malformed DOCX local ZIP header.");
  const flags = buffer.readUInt16LE(offset + 6);
  const method = buffer.readUInt16LE(offset + 8);
  const nameLength = buffer.readUInt16LE(offset + 26);
  const extraLength = buffer.readUInt16LE(offset + 28);
  ensureRange(buffer, offset + 30, nameLength + extraLength, centralOffset);
  validateExtraFields(buffer.subarray(offset + 30 + nameLength, offset + 30 + nameLength + extraLength));
  const localName = decodeName(buffer.subarray(offset + 30, offset + 30 + nameLength), (flags & 0x0800) !== 0);
  if (localName !== entry.name || flags !== entry.flags || method !== entry.method) {
    throw new DocxArchiveError("DOCX ZIP headers do not match.");
  }
  if ((flags & 8) === 0 && (buffer.readUInt32LE(offset + 14) !== entry.crc32
    || buffer.readUInt32LE(offset + 18) !== entry.compressedSize
    || buffer.readUInt32LE(offset + 22) !== entry.uncompressedSize)) {
    throw new DocxArchiveError("DOCX ZIP sizes do not match.");
  }
  const dataOffset = offset + 30 + nameLength + extraLength;
  ensureRange(buffer, dataOffset, entry.compressedSize, centralOffset);
  let recordEnd = dataOffset + entry.compressedSize;
  if ((flags & 8) !== 0) {
    ensureRange(buffer, recordEnd, 12, centralOffset);
    const descriptorOffset = buffer.readUInt32LE(recordEnd) === 0x08074b50 ? recordEnd + 4 : recordEnd;
    ensureRange(buffer, descriptorOffset, 12, centralOffset);
    if (buffer.readUInt32LE(descriptorOffset) !== entry.crc32
      || buffer.readUInt32LE(descriptorOffset + 4) !== entry.compressedSize
      || buffer.readUInt32LE(descriptorOffset + 8) !== entry.uncompressedSize) {
      throw new DocxArchiveError("DOCX data descriptor does not match its ZIP directory.");
    }
    recordEnd = descriptorOffset + 12;
  }
  return { dataOffset, recordEnd };
}

function ensureSafeXml(name: string, bytes: Buffer): string {
  if (bytes.length > MAX_XML_BYTES) throw new DocxArchiveError("DOCX XML component exceeds the size limit.");
  let xml: string;
  try {
    xml = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new DocxArchiveError("DOCX XML component is not valid UTF-8.");
  }
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) {
    throw new DocxArchiveError(`DOCX XML component contains a forbidden declaration: ${name}`);
  }
  return xml;
}

async function readSafeDocxComponents(buffer: Buffer): Promise<Map<string, string>> {
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) throw new DocxArchiveError("DOCX compressed size exceeds the limit.");
  const { entries, centralOffset } = readCentralDirectory(buffer);
  const ranges: Array<{ start: number; end: number }> = [];
  const xmlFiles = new Map<string, string>();
  let totalXmlBytes = 0;
  let totalExpandedBytes = 0;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MAX_PROCESSING_MS);
  try {
    for (const entry of entries) {
      const { dataOffset, recordEnd } = checkLocalRecord(buffer, entry, centralOffset);
      ranges.push({ start: entry.localOffset, end: recordEnd });
      const compressed = buffer.subarray(dataOffset, dataOffset + entry.compressedSize);
      const content = await inflateBounded(compressed, entry, controller.signal);
      if (crc32(content) !== entry.crc32) throw new DocxArchiveError("DOCX ZIP entry checksum failed.");
      totalExpandedBytes += content.length;
      if (totalExpandedBytes > MAX_TOTAL_DECLARED_BYTES) throw new DocxArchiveError("DOCX archive exceeds the expanded-size limit.");
      if (!PARSER_ENTRIES.has(entry.name)) continue;
      totalXmlBytes += content.length;
      if (totalXmlBytes > MAX_TOTAL_PARSED_XML_BYTES) throw new DocxArchiveError("DOCX XML components exceed the total size limit.");
      xmlFiles.set(entry.name, ensureSafeXml(entry.name, content));
    }
  } finally {
    clearTimeout(timer);
  }

  ranges.sort((a, b) => a.start - b.start);
  for (let index = 1; index < ranges.length; index += 1) {
    if (ranges[index]!.start < ranges[index - 1]!.end) throw new DocxArchiveError("Overlapping DOCX ZIP entries are not supported.");
  }
  if (!xmlFiles.has("word/document.xml")) throw new DocxArchiveError("DOCX main document component is missing.");

  return xmlFiles;
}

/** Validate a DOCX ZIP and return only the XML components Mammoth's parser needs. */
export async function readSafeDocx(buffer: Buffer): Promise<SafeDocxFile> {
  const xmlFiles = await readSafeDocxComponents(buffer);
  return {
    exists: (name) => xmlFiles.has(name),
    read: async (name, encoding) => {
      const content = xmlFiles.get(name);
      if (content === undefined) throw new DocxArchiveError("DOCX component is unavailable.");
      return encoding ? content : new TextEncoder().encode(content);
    },
  };
}

/** Validate DOCX ZIP headers, bounds, CRC32, and XML safety without parsing document content. */
export async function validateSafeDocxArchive(buffer: Buffer): Promise<void> {
  await readSafeDocxComponents(buffer);
}

function resolveMammothEntry(): string | undefined {
  try {
    if (typeof require === "function" && typeof require.resolve === "function") {
      return require.resolve("mammoth");
    }
  } catch {
    // Ignore when global require is unavailable (e.g., ESM bundle).
  }

  for (const base of ["/opt/function/package.json", path.join(process.cwd(), "package.json")]) {
    try {
      return createRequire(base).resolve("mammoth");
    } catch {
      // Try next candidate.
    }
  }

  return undefined;
}

const MAMMOTH_WORKER_SOURCE = `
  const path = require("node:path");
  const { createRequire } = require("node:module");
  const { parentPort, workerData } = require("node:worker_threads");

  function loadMammoth() {
    if (workerData && typeof workerData.mammothPath === "string" && workerData.mammothPath) {
      return require(workerData.mammothPath);
    }
    const loaders = [
      () => require("mammoth"),
      () => createRequire("/opt/function/package.json")("mammoth"),
      () => createRequire(path.join(process.cwd(), "package.json"))("mammoth"),
    ];
    for (const load of loaders) {
      try {
        return load();
      } catch {
        // Try next resolution root.
      }
    }
    throw new Error("Unable to resolve mammoth module inside worker.");
  }

  const mammoth = loadMammoth();
  const files = workerData.files;
  const file = {
    exists: (name) => Object.prototype.hasOwnProperty.call(files, name),
    read: async (name, encoding) => {
      const value = files[name];
      if (value === undefined) throw new Error("Missing DOCX component");
      return encoding ? value : Buffer.from(value, "utf8");
    },
  };
  mammoth.extractRawText({ file }).then(
    (result) => parentPort.postMessage({ ok: true, text: result.value }),
    () => parentPort.postMessage({ ok: false }),
  );
`;

/** Parse bounded XML in an isolated worker so synchronous XML parsing can be terminated on timeout. */
export async function extractSafeDocxText(buffer: Buffer, workerTimeoutMs = MAX_PROCESSING_MS): Promise<string> {
  const files = await readSafeDocxComponents(buffer);
  const mammothPath = resolveMammothEntry();
  const worker = new Worker(MAMMOTH_WORKER_SOURCE, {
    eval: true,
    workerData: {
      files: Object.fromEntries(files),
      mammothPath,
    },
    resourceLimits: { maxOldGenerationSizeMb: 64, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 },
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error?: Error, text?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) {
        void worker.terminate();
        reject(error);
      } else {
        resolve(text ?? "");
      }
    };
    const timer = setTimeout(() => finish(new DocxArchiveError("DOCX processing timed out.")), workerTimeoutMs);
    worker.once("message", (message: { ok: boolean; text?: string }) => {
      if (!message.ok || typeof message.text !== "string") {
        finish(new DocxArchiveError("Unable to parse DOCX document."));
      } else {
        finish(undefined, message.text);
      }
    });
    worker.once("error", () => finish(new DocxArchiveError("Unable to parse DOCX document.")));
    worker.once("exit", (code) => {
      if (!settled && code !== 0) finish(new DocxArchiveError("Unable to parse DOCX document."));
    });
  });
}
