import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const apiRoot = path.resolve("src/app/api");
const mutationMethods = new Set(["create", "createMany", "update", "updateMany", "upsert", "delete", "deleteMany"]);
const sideEffectServices = new Set([
  "storeDailyReadinessSnapshot",
  "submitAssessment",
  "submitExpiredAssessment",
  "generateProfessionalEvidence",
  "refreshProjectRecommendations",
  "generateActions",
]);

function listRoutes(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? listRoutes(fullPath) : entry.name === "route.ts" ? [fullPath] : [];
  });
}

function propertyName(node) {
  if (ts.isIdentifier(node) || ts.isStringLiteral(node)) return node.text;
  return null;
}

function getMethodBody(sourceFile) {
  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name?.text === "GET") return statement.body;
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (propertyName(declaration.name) === "GET" && declaration.initializer) {
          const initializer = declaration.initializer;
          if (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer)) return initializer.body;
        }
      }
    }
  }
  return null;
}

function chain(node) {
  const parts = [];
  let current = node;
  while (ts.isPropertyAccessExpression(current) || ts.isElementAccessExpression(current)) {
    parts.unshift(ts.isPropertyAccessExpression(current) ? current.name.text : current.argumentExpression?.text ?? "*");
    current = current.expression;
  }
  if (ts.isIdentifier(current)) parts.unshift(current.text);
  return parts;
}

function inspectBody(body) {
  const calls = new Set();
  const writes = [];
  if (!body) return { calls: [], writes: [], supported: false };
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      if (ts.isIdentifier(node.expression)) {
        calls.add(node.expression.text);
        if (sideEffectServices.has(node.expression.text)) writes.push({ call: node.expression.text, line: sourceLine(node) });
      }
      else if (ts.isPropertyAccessExpression(node.expression)) {
        const name = node.expression.name.text;
        const path = chain(node.expression);
        if (["createSnapshot", "saveSnapshot", "recordSnapshot", "storeDailyReadinessSnapshot"].includes(name)) {
          writes.push({ call: path.join("."), line: sourceLine(node) });
        }
        if (mutationMethods.has(name) && path.some((part) => ["prisma", "tx", "transaction"].includes(part))) {
          writes.push({ call: path.join("."), line: sourceLine(node) });
        }
        calls.add(name);
      }
    }
    ts.forEachChild(node, visit);
  };
  function sourceLine(node) { return node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1; }
  visit(body);
  return { calls: [...calls].sort(), writes, supported: true };
}

const result = listRoutes(apiRoot).map((file) => {
  const text = fs.readFileSync(file, "utf8");
  const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const body = getMethodBody(sourceFile);
  const details = inspectBody(body);
  return {
    route: `/${path.relative(apiRoot, file).replaceAll(path.sep, "/").replace(/\/route\.ts$/, "")}`,
    hasGet: Boolean(body),
    ...details,
  };
}).filter((route) => route.hasGet);

console.log(JSON.stringify({ scannedRouteFiles: listRoutes(apiRoot).length, getRouteCount: result.length, routes: result }, null, 2));
