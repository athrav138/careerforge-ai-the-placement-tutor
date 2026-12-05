import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve("src/app/api");
const methods = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"]);
const authFunctionNames = new Set(["getCurrentUser", "getUser", "getSession", "getCurrentSession"]);

function routeFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? routeFiles(file) : entry.name === "route.ts" ? [file] : [];
  });
}

function methodNodes(sourceFile) {
  const found = [];
  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name && methods.has(statement.name.text)
      && statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) {
      found.push({ method: statement.name.text, body: statement.body });
    }
    if (!ts.isVariableStatement(statement) || !statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name) || !methods.has(declaration.name.text) || !declaration.initializer) continue;
      const value = declaration.initializer;
      if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) found.push({ method: declaration.name.text, body: value.body });
    }
  }
  return found;
}

function memberPath(node) {
  const names = [];
  let current = node;
  while (ts.isPropertyAccessExpression(current) || ts.isElementAccessExpression(current)) {
    names.unshift(ts.isPropertyAccessExpression(current) ? current.name.text : current.argumentExpression?.getText() ?? "*");
    current = current.expression;
  }
  if (ts.isIdentifier(current)) names.unshift(current.text);
  return names;
}

const result = routeFiles(root).map((file) => {
  const source = fs.readFileSync(file, "utf8");
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const exports = methodNodes(sourceFile).map(({ method, body }) => {
    const calls = new Set();
    const prismaCalls = new Set();
    const authCalls = new Set();
    let requestJson = false;
    let requestFormData = false;
    let catchCount = 0;
    if (body) {
      const visit = (node) => {
        if (ts.isCallExpression(node)) {
          if (ts.isIdentifier(node.expression)) {
            calls.add(node.expression.text);
            if (authFunctionNames.has(node.expression.text)) authCalls.add(node.expression.text);
          }
          if (ts.isPropertyAccessExpression(node.expression)) {
            const full = memberPath(node.expression).join(".");
            const leaf = node.expression.name.text;
            if (full.split(".").some((part) => ["prisma", "tx", "transaction"].includes(part))) prismaCalls.add(leaf);
            if (leaf === "json" && ts.isPropertyAccessExpression(node.expression.expression)
              && ["request", "req"].includes(node.expression.expression.expression.getText())) requestJson = true;
            if (leaf === "formData") requestFormData = true;
            if (["getCurrentUser", "getUser", "getSession", "getCurrentSession"].includes(leaf)) authCalls.add(leaf);
          }
        }
        if (ts.isTryStatement(node) && node.catchClause) catchCount += 1;
        ts.forEachChild(node, visit);
      };
      visit(body);
    }
    return {
      method,
      authenticationEvidence: [...authCalls],
      bodyInput: requestJson ? "json" : requestFormData ? "multipart" : "none detected",
      prismaMethods: [...prismaCalls].sort(),
      ownershipIndicators: /studentProfileId|studentId/.test(body?.getText() ?? ""),
      catchBlocks: catchCount,
      helperCalls: [...calls].filter((name) => ![...authCalls, ...prismaCalls].includes(name)).sort(),
    };
  });
  return {
    route: `/${path.relative(root, file).replaceAll(path.sep, "/").replace(/\/route\.ts$/, "")}`,
    exports,
  };
}).sort((a, b) => a.route.localeCompare(b.route));

console.log(JSON.stringify({ routeFiles: result.length, methodExports: result.reduce((sum, route) => sum + route.exports.length, 0), routes: result }, null, 2));
