// Detects "schema not yet migrated" errors specifically, so fallbacks do not
// mask real outages (connection failures, permission errors, etc.).

const SCHEMA_ERROR_CODES = new Set([
  "P2021", // Prisma: table does not exist
  "P2022", // Prisma: column does not exist
  "42P01", // Postgres: undefined_table
  "42703", // Postgres: undefined_column
]);

export function isMissingSchemaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" && SCHEMA_ERROR_CODES.has(code)) return true;
  // PrismaClientKnownRequestError exposes meta.code for some drivers; also
  // check nested driver adapter codes.
  const meta = (error as { meta?: { code?: unknown; driverAdapterError?: { cause?: { originalCode?: unknown } } } }).meta;
  if (meta?.code != null && SCHEMA_ERROR_CODES.has(String(meta.code))) return true;
  const driverCode = meta?.driverAdapterError?.cause?.originalCode;
  return driverCode != null && SCHEMA_ERROR_CODES.has(String(driverCode));
}

/** Log fallback activation once per call site — no PII, no credentials. */
export function warnLegacyFallback(scope: string, error: unknown) {
  console.warn(
    `[career-intel] legacy fallback active in ${scope}:`,
    isMissingSchemaError(error) ? "KB schema not migrated" : "unexpected error",
  );
}

/** Return a safe legacy value only when an optional schema object is absent. */
export async function withLegacySchemaFallback<T>(
  work: () => Promise<T>,
  fallback: T,
  scope: string,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback(scope, error);
    return fallback;
  }
}
