import { expect, test } from "@playwright/test";
import { readBoundedRequestBody } from "@/lib/bounded-request-body";
import { detectResumeFileType } from "@/lib/resume-file-type";

function requestWithStream(chunks: Uint8Array[], contentLength?: string) {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
  const headers = new Headers();
  if (contentLength !== undefined) headers.set("content-length", contentLength);
  return new Request("http://localhost/upload", {
    method: "POST",
    headers,
    body: stream,
    duplex: "half",
  } as RequestInit & { duplex: "half" });
}

test("bounded body reader returns bytes at the limit", async () => {
  const body = await readBoundedRequestBody(requestWithStream([new Uint8Array([1, 2]), new Uint8Array([3])]), 3);
  expect(body).toEqual(new Uint8Array([1, 2, 3]));
});

test("bounded body reader rejects a stream that exceeds the limit", async () => {
  const body = await readBoundedRequestBody(requestWithStream([new Uint8Array([1, 2]), new Uint8Array([3])]), 2);
  expect(body).toBeNull();
});

test("bounded body reader rejects a declared oversized request before reading it", async () => {
  const body = await readBoundedRequestBody(requestWithStream([new Uint8Array([1])], "1048577"), 1024);
  expect(body).toBeNull();
});

test("bounded body reader rejects malformed content lengths", async () => {
  const body = await readBoundedRequestBody(requestWithStream([new Uint8Array([1])], "1.5"), 1024);
  expect(body).toBeNull();
});

test("resume detection uses PDF bytes instead of the supplied extension", () => {
  expect(detectResumeFileType("resume.docx", new TextEncoder().encode("%PDF-1.7"))).toBe("PDF");
});

test("resume detection requires a DOCX extension and ZIP signature", () => {
  const zipHeader = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00]);
  expect(detectResumeFileType("resume.docx", zipHeader)).toBe("DOCX");
  expect(detectResumeFileType("resume.pdf", zipHeader)).toBeNull();
  expect(detectResumeFileType("resume.docx", new TextEncoder().encode("not a zip"))).toBeNull();
});
