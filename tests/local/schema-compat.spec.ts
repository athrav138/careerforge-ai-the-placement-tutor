import { expect, test } from "@playwright/test";
import { isMissingSchemaError, withLegacySchemaFallback } from "../../src/lib/schema-compat";

test("recognises Prisma missing-table/column errors", () => {
  expect(isMissingSchemaError({ code: "P2021" })).toBe(true);
  expect(isMissingSchemaError({ code: "P2022" })).toBe(true);
});

test("recognises raw Postgres undefined table/column codes", () => {
  expect(isMissingSchemaError({ code: "42P01" })).toBe(true);
  expect(isMissingSchemaError({ code: "42703" })).toBe(true);
});

test("recognises nested driver-adapter error codes", () => {
  expect(
    isMissingSchemaError({
      meta: { driverAdapterError: { cause: { originalCode: "42P01" } } },
    }),
  ).toBe(true);
});

test("does NOT classify outages or unrelated failures as schema errors", () => {
  // These must propagate — a fallback must never make an outage look healthy.
  expect(isMissingSchemaError({ code: "P1001" })).toBe(false); // can't reach DB
  expect(isMissingSchemaError({ code: "P2002" })).toBe(false); // unique violation
  expect(isMissingSchemaError({ code: "ECONNREFUSED" })).toBe(false);
  expect(isMissingSchemaError(new Error("connection timeout"))).toBe(false);
  expect(isMissingSchemaError(null)).toBe(false);
  expect(isMissingSchemaError("P2021")).toBe(false);
  expect(isMissingSchemaError({})).toBe(false);
});

test("optional legacy-schema queries use their fallback when a table is missing", async () => {
  const result = await withLegacySchemaFallback(
    async () => { throw { code: "P2021" }; },
    [] as string[],
    "test optional table",
  );
  expect(result).toEqual([]);
});

test("optional legacy-schema queries still surface database outages", async () => {
  const outage = Object.assign(new Error("database unavailable"), { code: "P1001" });
  await expect(withLegacySchemaFallback(async () => { throw outage; }, [] as string[], "test outage"))
    .rejects.toBe(outage);
});
