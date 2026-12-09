const SAFE_PRISMA_META_KEYS = new Set([
  "code", "modelName", "target", "column_name", "constraint", "table",
]);

export function redactDiagnostic(value: string) {
  return value
    .replace(/\bpostgres(?:ql)?:\/\/[^\s"']+/gi, "[redacted database URL]")
    .replace(/\b(?:https?:\/\/)[^\s"']+/gi, "[redacted URL]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [redacted token]")
    .replace(/(["']?(?:password|token|secret|cookie|authorization|api[_-]?key)["']?\s*[:=]\s*)["']?[^,"';\s}]+["']?/gi, "$1[redacted]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted email]")
    .replace(/(["']?(?:selectedAnswer|correctAnswer|answer)["']?\s*[:=]\s*)["']?[^,"';\n}]+["']?/gi, "$1[redacted]")
    .slice(0, 12_000);
}

export function getSafeErrorDetails(error: unknown, stage: string) {
  const candidate = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const meta = candidate.meta && typeof candidate.meta === "object"
    ? candidate.meta as Record<string, unknown>
    : {};
  const safeMeta = Object.fromEntries(
    Object.entries(meta)
      .filter(([key, value]) => SAFE_PRISMA_META_KEYS.has(key) && ["string", "number", "boolean"].includes(typeof value))
      .map(([key, value]) => [key, typeof value === "string" ? redactDiagnostic(value) : value]),
  );
  const rawStack = error instanceof Error ? error.stack ?? "" : "";
  const frames = rawStack.split("\n").slice(1);
  const stack = frames.join("\n");
  const firstApplicationFrame = frames.find((frame) =>
    /(?:[\\/]src[\\/]|[\\/]\.next[\\/]server[\\/])/.test(frame) && !frame.includes("node_modules"),
  );

  const prismaCode = typeof candidate.errorCode === "string" && /^P\d{4}$/.test(candidate.errorCode)
    ? candidate.errorCode
    : typeof candidate.code === "string" && /^P\d{4}$/.test(candidate.code)
      ? candidate.code
      : typeof meta.code === "string" && /^P\d{4}$/.test(meta.code)
        ? meta.code
        : undefined;

  return {
    name: redactDiagnostic(error instanceof Error ? error.name : "UnknownError"),
    message: prismaCode
      ? `Prisma operation failed (${prismaCode}).`
      : `Request failed during ${stage}.`,
    prismaCode,
    prismaMeta: safeMeta,
    firstApplicationFrame: firstApplicationFrame ? redactDiagnostic(firstApplicationFrame.trim()) : undefined,
    stack: stack ? redactDiagnostic(stack) : undefined,
  };
}
