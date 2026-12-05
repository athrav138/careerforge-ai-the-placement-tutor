import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { expect, test } from "@playwright/test";

const repositoryRoot = process.cwd();
const routesWithPriorSideEffects = [
  "src/app/api/analytics/route.ts",
  "src/app/api/readiness/route.ts",
  "src/app/api/readiness/summary/route.ts",
  "src/app/api/aptitude/assessments/[id]/route.ts",
  "src/app/api/aptitude/attempts/active/route.ts",
  "src/app/api/professional-evidence/route.ts",
  "src/app/api/profile/optimization/route.ts",
];
const persistenceMethods = new Set(["create", "createMany", "update", "updateMany", "upsert", "delete", "deleteMany"]);
const persistenceServices = new Set([
  "storeDailyReadinessSnapshot",
  "submitAssessment",
  "submitExpiredAssessment",
  "generateProfessionalEvidence",
]);

function getGetHandler(sourceFile: ts.SourceFile): ts.Node | null {
  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name?.text === "GET") return statement.body ?? null;
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name) && declaration.name.text === "GET") {
          const value = declaration.initializer;
          if (value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value))) return value.body;
        }
      }
    }
  }
  return null;
}

function memberPath(node: ts.Expression): string[] {
  const parts: string[] = [];
  let current = node;
  while (ts.isPropertyAccessExpression(current) || ts.isElementAccessExpression(current)) {
    parts.unshift(ts.isPropertyAccessExpression(current) ? current.name.text : current.argumentExpression?.getText() ?? "*");
    current = current.expression;
  }
  if (ts.isIdentifier(current)) parts.unshift(current.text);
  return parts;
}

function findPersistenceCalls(body: ts.Node): string[] {
  const calls: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      if (ts.isIdentifier(node.expression) && persistenceServices.has(node.expression.text)) {
        calls.push(node.expression.text);
      } else if (ts.isPropertyAccessExpression(node.expression)) {
        const name = node.expression.name.text;
        const pathParts = memberPath(node.expression);
        if (persistenceMethods.has(name) && pathParts.some((part) => ["prisma", "tx", "transaction"].includes(part))) {
          calls.push(pathParts.join("."));
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(body);
  return calls;
}

test("GET handlers that previously had side effects stay read-only", () => {
  for (const relativePath of routesWithPriorSideEffects) {
    const file = path.join(repositoryRoot, relativePath);
    const source = fs.readFileSync(file, "utf8");
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const body = getGetHandler(sourceFile);
    expect(body, `${relativePath} exports GET`).not.toBeNull();
    expect(findPersistenceCalls(body!), relativePath).toEqual([]);
  }
});

test("readiness history writes only through the explicit POST snapshot operation", () => {
  const route = fs.readFileSync(path.join(repositoryRoot, "src/app/api/readiness/snapshot/route.ts"), "utf8");
  expect(route).toContain("export async function POST");
  expect(route).toContain("storeDailyReadinessSnapshot");
  expect(route).toContain("user.studentProfileId");

  const service = fs.readFileSync(path.join(repositoryRoot, "src/lib/readiness.ts"), "utf8");
  const snapshotFunction = service.slice(service.indexOf("export async function storeDailyReadinessSnapshot"));
  expect(snapshotFunction).toContain('FOR UPDATE');
  expect(snapshotFunction).toContain("readinessScore.findFirst");
  expect(snapshotFunction).toContain("readinessScore.update");
  expect(snapshotFunction).toContain("readinessScore.create");
});
