import ts from "typescript";
import { ruleById } from "../guidelines/catalog.js";
import type { Capability, Manifest, Violation } from "../shared/types.js";

const ALLOWED_IMPORTS = new Set(["react", "@pagewright/sdk"]);

export const MAX_SOURCE_BYTES = 48_000;
export const MAX_MANIFEST_BYTES = 8_000;

const KIT = new Set([
  "Page",
  "PageHeader",
  "Masthead",
  "Headline",
  "Section",
  "Body",
  "Columns",
  "Rule",
  "Stack",
  "Row",
  "Grid",
  "Card",
  "Callout",
  "Button",
  "TextField",
  "NumberField",
  "Select",
  "Checkbox",
  "Checklist",
  "Table",
  "Stat",
  "Chart",
  "List",
  "Code",
  "Badge",
  "ExternalLink",
]);

const FORBIDDEN_IDS = new Set([
  "eval",
  "Function",
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "Worker",
  "SharedWorker",
  "importScripts",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "document",
  "window",
  "self",
  "parent",
  "top",
  "opener",
  "frames",
  "globalThis",
  "process",
  "require",
  "module",
  "Buffer",
  "location",
  "history",
  "navigator",
  "postMessage",
  "open",
  "RTCPeerConnection",
  "webkitRTCPeerConnection",
  "Notification",
  "BroadcastChannel",
]);

const FORBIDDEN_PROPS = new Set([
  "innerHTML",
  "outerHTML",
  "insertAdjacentHTML",
  "dangerouslySetInnerHTML",
  "cookie",
  "write",
  "writeln",
  "location",
  "history",
  "parent",
  "top",
  "opener",
  "frames",
  "document",
]);

const SECRET_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----/, label: "a private key" },
  { re: /\bAKIA[0-9A-Z]{16}\b/, label: "an AWS access key id" },
  { re: /\b(?:api[_-]?key|secret|token|password)[ \t]{0,8}[:=][ \t]{0,8}['"][^'"]{8,200}['"]/i, label: "a credential assignment" },
];

function v(ruleId: string, message: string, file: string, line: number, column: number): Violation {
  const rule = ruleById(ruleId);
  return { ruleId, severity: rule.severity, message, file, line, column, fixHint: rule.fixHint };
}

function loc(source: ts.SourceFile, node: ts.Node): { line: number; column: number } {
  const pos = source.getLineAndCharacterOfPosition(node.getStart(source));
  return { line: pos.line + 1, column: pos.character + 1 };
}

function isLineSpace(code: number): boolean {
  return code === 9 || code === 11 || code === 12 || code === 32 || code === 0xa0 || code === 0xfeff;
}

function isLineBreak(code: number): boolean {
  return code === 10 || code === 13 || code === 0x2028 || code === 0x2029;
}

/** Linear scan for the triple-slash comments TypeScript treats as directives. */
export function hasTripleSlashDirective(sourceText: string): boolean {
  const n = sourceText.length;
  let i = 0;
  while (i < n) {
    let j = i;
    while (j < n && isLineSpace(sourceText.charCodeAt(j))) j += 1;
    if (
      j + 2 < n &&
      sourceText.charCodeAt(j) === 47 &&
      sourceText.charCodeAt(j + 1) === 47 &&
      sourceText.charCodeAt(j + 2) === 47
    ) {
      let k = j + 3;
      while (k < n && isLineSpace(sourceText.charCodeAt(k))) k += 1;
      if (k < n && sourceText.charCodeAt(k) === 60) return true;
    }
    while (i < n && !isLineBreak(sourceText.charCodeAt(i))) i += 1;
    if (i < n && sourceText.charCodeAt(i) === 13 && sourceText.charCodeAt(i + 1) === 10) i += 2;
    else if (i < n) i += 1;
  }
  return false;
}

function sdkNameFromImport(node: ts.ImportDeclaration): { namespace: boolean; names: string[] } {
  const names: string[] = [];
  const clause = node.importClause;
  if (!clause) return { namespace: false, names };
  if (clause.name) names.push(clause.name.text);
  const bindings = clause.namedBindings;
  if (!bindings) return { namespace: false, names };
  if (ts.isNamespaceImport(bindings)) return { namespace: true, names: [bindings.name.text] };
  for (const element of bindings.elements) names.push(element.name.text);
  return { namespace: false, names };
}

export function lintPage(sourceText: string, manifest: Manifest | null): Violation[] {
  const violations: Violation[] = [];
  const bytes = new TextEncoder().encode(sourceText).length;
  if (bytes > MAX_SOURCE_BYTES) {
    violations.push(v("budget/source", "page.tsx exceeds the 48 KB budget.", "page.tsx", 1, 1));
    return violations;
  }

  for (const pattern of SECRET_PATTERNS) {
    const match = pattern.re.exec(sourceText);
    if (match && match.index !== undefined) {
      const before = sourceText.slice(0, match.index);
      const line = before.split("\n").length;
      violations.push(v("security/secret", `Source contains ${pattern.label}.`, "page.tsx", line, 1));
    }
  }

  if (hasTripleSlashDirective(sourceText)) {
    violations.push(v("import/allowlist", "Triple-slash references are not allowed.", "page.tsx", 1, 1));
  }

  const source = ts.createSourceFile("page.tsx", sourceText, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
  const parseDiagnostics = (source as unknown as { parseDiagnostics?: ts.Diagnostic[] }).parseDiagnostics ?? [];
  for (const diagnostic of parseDiagnostics) {
    const start = diagnostic.start ?? 0;
    const pos = source.getLineAndCharacterOfPosition(start);
    violations.push(
      v(
        "syntax/parse",
        ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
        "page.tsx",
        pos.line + 1,
        pos.character + 1,
      ),
    );
  }

  let hasDefaultExport = false;
  let hasHeading = false;
  let usesKv = false;
  let usesExternal = false;
  const sdkNamespaces = new Set<string>();

  const visit = (node: ts.Node) => {
    if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier;
      if (!ALLOWED_IMPORTS.has(spec.text)) {
        const at = loc(source, spec);
        violations.push(v("import/allowlist", `Re-export from "${spec.text}" is not allowed.`, "page.tsx", at.line, at.column));
      } else if (spec.text === "@pagewright/sdk") {
        usesKv = true;
        usesExternal = true;
      }
    }

    if (ts.isImportDeclaration(node)) {
      const spec = node.moduleSpecifier;
      if (ts.isStringLiteral(spec)) {
        if (!ALLOWED_IMPORTS.has(spec.text)) {
          const at = loc(source, spec);
          violations.push(v("import/allowlist", `Import "${spec.text}" is not allowed.`, "page.tsx", at.line, at.column));
        }
        if (spec.text === "@pagewright/sdk") {
          const imported = sdkNameFromImport(node);
          if (imported.namespace || node.importClause?.name) {
            for (const name of imported.names) sdkNamespaces.add(name);
            if (node.importClause?.name) sdkNamespaces.add(node.importClause.name.text);
          }
          for (const name of imported.names) {
            if (name === "usePageStore") usesKv = true;
            if (name === "openExternal" || name === "ExternalLink") usesExternal = true;
          }
        }
      }
    }

    if (ts.isExportAssignment(node) && !node.isExportEquals) hasDefaultExport = true;
    if (
      (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) &&
      node.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.DefaultKeyword)
    ) {
      hasDefaultExport = true;
    }

    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const at = loc(source, node);
      violations.push(v("security/forbidden-api", "Dynamic import is not allowed.", "page.tsx", at.line, at.column));
    }

    if (ts.isIdentifier(node) && FORBIDDEN_IDS.has(node.text)) {
      const parent = node.parent;
      const isProperty = ts.isPropertyAccessExpression(parent) && parent.name === node;
      const isImport = ts.isImportSpecifier(parent) || ts.isImportClause(parent) || ts.isNamespaceImport(parent);
      if (!isProperty && !isImport) {
        const at = loc(source, node);
        violations.push(v("security/forbidden-api", `"${node.text}" is not allowed in page code.`, "page.tsx", at.line, at.column));
      }
    }

    if (ts.isPropertyAccessExpression(node) && FORBIDDEN_PROPS.has(node.name.text)) {
      const at = loc(source, node.name);
      violations.push(v("security/forbidden-api", `"${node.name.text}" is not allowed in page code.`, "page.tsx", at.line, at.column));
    }

    if (ts.isElementAccessExpression(node) && node.argumentExpression && ts.isStringLiteral(node.argumentExpression)) {
      const prop = node.argumentExpression.text;
      if (FORBIDDEN_PROPS.has(prop) || FORBIDDEN_IDS.has(prop)) {
        const at = loc(source, node.argumentExpression);
        violations.push(v("security/forbidden-api", `"${prop}" is not allowed in page code.`, "page.tsx", at.line, at.column));
      }
      if (ts.isIdentifier(node.expression) && sdkNamespaces.has(node.expression.text)) {
        if (prop === "usePageStore") usesKv = true;
        if (prop === "openExternal" || prop === "ExternalLink") usesExternal = true;
      }
    }

    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && sdkNamespaces.has(node.expression.text)) {
      if (node.name.text === "usePageStore") usesKv = true;
      if (node.name.text === "openExternal" || node.name.text === "ExternalLink") usesExternal = true;
    }

    if (ts.isVariableDeclaration(node) && node.initializer && ts.isIdentifier(node.initializer) && sdkNamespaces.has(node.initializer.text)) {
      if (ts.isObjectBindingPattern(node.name)) {
        for (const element of node.name.elements) {
          const imported = element.propertyName && ts.isIdentifier(element.propertyName) ? element.propertyName.text : ts.isIdentifier(element.name) ? element.name.text : "";
          if (imported === "usePageStore") usesKv = true;
          if (imported === "openExternal" || imported === "ExternalLink") usesExternal = true;
        }
      }
    }

    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(source);
      if (name === "style" || name === "className" || name === "dangerouslySetInnerHTML") {
        const at = loc(source, node);
        violations.push(v("design/kit-only", `JSX attribute "${name}" is not allowed.`, "page.tsx", at.line, at.column));
      }
    }

    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source);
      if (tag === "PageHeader" || tag === "Masthead" || tag === "Headline") hasHeading = true;
      if (/^[a-z]/.test(tag) || tag.includes(".")) {
        const at = loc(source, node.tagName);
        violations.push(v("design/kit-only", `Raw element <${tag}> is not allowed. Use the kit.`, "page.tsx", at.line, at.column));
      } else if (!KIT.has(tag)) {
        const at = loc(source, node.tagName);
        violations.push(v("design/kit-only", `<${tag}> is not a Pagewright kit component.`, "page.tsx", at.line, at.column));
      }

      if (tag === "Button" || tag === "ExternalLink") {
        const parent = node.parent;
        const hasChild =
          ts.isJsxOpeningElement(node) &&
          ts.isJsxElement(parent) &&
          parent.children.some((child) => !(ts.isJsxText(child) && child.getText(source).trim() === ""));
        if (!hasChild) {
          const at = loc(source, node);
          violations.push(v("a11y/control-name", `<${tag}> needs visible text.`, "page.tsx", at.line, at.column));
        }
      }

      if (tag === "TextField" || tag === "NumberField" || tag === "Checkbox" || tag === "Select" || tag === "Chart") {
        const label = node.attributes.properties.find(
          (prop) => ts.isJsxAttribute(prop) && prop.name.getText(source) === "label",
        );
        if (!label) {
          const at = loc(source, node);
          violations.push(v("a11y/control-name", `<${tag}> needs a label.`, "page.tsx", at.line, at.column));
        }
      }
    }

    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const text = node.text;
      if (/#[0-9a-fA-F]{3,8}\b/.test(text) || /\b(?:rgb|hsl)a?\(/.test(text) || /font-family[ \t]{0,8}:/.test(text)) {
        const at = loc(source, node);
        violations.push(v("design/no-raw-color", "Raw colors, fonts, or CSS are not allowed.", "page.tsx", at.line, at.column));
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(source);

  if (!hasDefaultExport) {
    violations.push(v("syntax/default-export", "page.tsx must default-export a component.", "page.tsx", 1, 1));
  }
  if (!hasHeading) {
    violations.push(v("a11y/heading", "Add a PageHeader or Headline.", "page.tsx", 1, 1));
  }

  if (manifest) {
    const caps = new Set<Capability>(manifest.capabilities);
    if (usesKv && !caps.has("page.kv")) {
      violations.push(v("security/capability-use", "usePageStore requires the page.kv capability.", "manifest.json", 1, 1));
    }
    if (usesExternal && !caps.has("nav.external")) {
      violations.push(v("security/capability-use", "External navigation requires the nav.external capability.", "manifest.json", 1, 1));
    }
  }

  return violations;
}
