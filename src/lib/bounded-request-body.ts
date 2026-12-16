/** Read a request body only when it fits within the supplied byte limit. */
export async function readBoundedRequestBody(request: Request, maxBytes: number): Promise<Uint8Array | null> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    throw new RangeError("maxBytes must be a non-negative safe integer.");
  }

  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength) || Number(contentLength) > maxBytes) return null;
  }

  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export type BoundedJsonResult =
  | { ok: true; data: unknown }
  | { ok: false; status: 400 | 413; error: string };

/** Read and parse a JSON request body within maxBytes, returning 413 on overflow or 400 on malformed JSON. */
export async function readBoundedJsonBody(
  request: Request,
  maxBytes = 64 * 1024,
): Promise<BoundedJsonResult> {
  const rawBytes = await readBoundedRequestBody(request, maxBytes);
  if (rawBytes === null) {
    return { ok: false, status: 413, error: "Request body is too large." };
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(rawBytes).trim();
  if (!text) {
    return { ok: false, status: 400, error: "Invalid request body." };
  }
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON request body." };
  }
}
