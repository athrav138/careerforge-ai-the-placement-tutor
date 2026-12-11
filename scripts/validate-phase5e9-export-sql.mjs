#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sql = readFileSync(join(root, "docs/PHASE5E9_BATCH_B_OWNER_EXPORT.sql"), "utf8");
const errors = [];
let checks = 0;
const assert = (ok, message) => { checks++; if (!ok) errors.push(message); };
const uncommented = sql.replace(/--[^\r\n]*/g, "");
const code = uncommented.replace(/'(?:''|[^'])*'/g, "''");
const statements = uncommented.split(";").map((s) => s.trim()).filter(Boolean);
const ids = [
  "seed-network-administrator", "seed-network-engineer", "seed-qa-engineer",
  "seed-software-test-engineer", "seed-system-architect", "seed-technical-writer",
];
assert(statements.length === 10, `Expected 10 read-only statements, found ${statements.length}.`);
assert(statements.every((s) => /^SELECT\b/i.test(s)), "Every SQL statement must begin with SELECT.");
assert(!/\b(INSERT|UPDATE|DELETE|UPSERT|MERGE|ALTER|DROP|TRUNCATE|CREATE|GRANT|REVOKE|CALL|DO|COPY|EXECUTE|PREPARE|SET|RESET|VACUUM|ANALYZE|REFRESH|LOCK)\b/i.test(code), "Unapproved statement keyword found in executable SQL.");
const foundIds = [...sql.matchAll(/'((?:seed-network-administrator|seed-network-engineer|seed-qa-engineer|seed-software-test-engineer|seed-system-architect|seed-technical-writer))'/g)].map((m) => m[1]);
assert(new Set(foundIds).size === 6 && ids.every((id) => foundIds.includes(id)), "SQL must contain all six exact role IDs.");
assert(!/studentProfileId|email|resumeText|extractedText|fileUrl|answerContent|explanation\s+AS/i.test(code), "SQL must not select direct personal or resume content.");
assert(statements.slice(1).every((s) => ids.every((id) => s.includes(`'${id}'`))), "Every application-row query must be restricted to all six exact IDs.");
assert(sql.includes("_CareerRoleRequiredSkills") && sql.includes('link."A" = cr."id"') && sql.includes('s."id" = link."B"'), "Legacy relation must preserve original role and Skill IDs using verified A/B directions.");
assert(sql.includes("to_jsonb(cr)->>'source'") && sql.includes("to_jsonb(s)->>'description'") && sql.includes("to_jsonb(link)->>'createdAt'"), "Optional source/skill/relationship fields must be exposed without assuming they exist.");
assert(sql.includes("information_schema.columns") && sql.includes("public"), "Schema preflight must be scoped to public columns.");
if (errors.length) {
  console.error(`Phase 5E.9 SQL safety validation: FAIL (${checks} checks, ${errors.length} failures)`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else console.log(`Phase 5E.9 SQL safety validation: PASS (${checks} checks, ${statements.length} SELECT statements, 6 exact role IDs)`);
