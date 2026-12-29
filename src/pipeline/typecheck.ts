import { createRequire } from "node:module";
import path from "node:path";
import ts from "typescript";
import { ruleById } from "../guidelines/catalog.js";
import type { Violation } from "../shared/types.js";

const require = createRequire(import.meta.url);

function allowedRoots(projectRoot: string): string[] {
  const tsLib = path.dirname(require.resolve("typescript"));
  return [
    path.join(projectRoot, "src/sdk"),
    path.join(projectRoot, "node_modules/react"),
    path.join(projectRoot, "node_modules/@types/react"),
    path.join(projectRoot, "node_modules/@types/react-dom"),
    path.join(projectRoot, "node_modules/csstype"),
    tsLib,
  ].map((item) => path.resolve(item));
}

function isAllowed(fileName: string, roots: string[], pageFile: string): boolean {
  const resolved = path.resolve(fileName);
  if (resolved === pageFile) return true;
  return roots.some((root) => resolved === root || resolved.startsWith(root + path.sep));
}

function isTraversable(dirName: string, roots: string[], projectRoot: string): boolean {
  const resolved = path.resolve(dirName);
  if (resolved === path.resolve(projectRoot)) return true;
  if (isAllowed(resolved, roots, "")) return true;
  return roots.some((root) => root.startsWith(resolved + path.sep));
}

export function typecheckPage(sourceText: string, projectRoot: string): Violation[] {
  const fileName = path.resolve(projectRoot, "page.tsx");
  const sdkPath = path.resolve(projectRoot, "src/sdk/index.tsx");
  const roots = allowedRoots(projectRoot);
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    esModuleInterop: true,
    baseUrl: projectRoot,
    paths: { "@pagewright/sdk": [sdkPath] },
    types: [],
    typeRoots: [],
  };

  const host = ts.createCompilerHost(options, true);
  const originalRead = host.readFile.bind(host);
  const originalExists = host.fileExists.bind(host);
  const originalDir = host.directoryExists?.bind(host);
  const originalReal = host.realpath?.bind(host);

  host.fileExists = (name) => {
    if (path.resolve(name) === fileName) return true;
    return isAllowed(name, roots, fileName) && originalExists(name);
  };
  host.readFile = (name) => {
    if (path.resolve(name) === fileName) return sourceText;
    if (!isAllowed(name, roots, fileName)) return undefined;
    return originalRead(name);
  };
  host.directoryExists = (name) => {
    if (!isTraversable(name, roots, projectRoot)) return false;
    return originalDir ? originalDir(name) : false;
  };
  host.realpath = (name) => {
    const real = originalReal ? originalReal(name) : name;
    if (path.resolve(name) === fileName) return fileName;
    return isAllowed(real, roots, fileName) ? real : name;
  };
  host.getSourceFile = (name, languageVersion) => {
    if (path.resolve(name) === fileName) {
      return ts.createSourceFile(fileName, sourceText, languageVersion, true, ts.ScriptKind.TSX);
    }
    if (!isAllowed(name, roots, fileName)) return undefined;
    const text = host.readFile(name);
    if (text === undefined) return undefined;
    return ts.createSourceFile(name, text, languageVersion, true);
  };

  const program = ts.createProgram({ rootNames: [fileName, sdkPath], options, host });
  const diagnostics = ts.getPreEmitDiagnostics(program).filter((diagnostic) => {
    const file = diagnostic.file?.fileName ?? "";
    return file.endsWith("page.tsx") || file === fileName;
  });

  const rule = ruleById("syntax/types");
  return diagnostics.map((diagnostic) => {
    const file = diagnostic.file;
    const start = diagnostic.start ?? 0;
    const pos = file ? file.getLineAndCharacterOfPosition(start) : { line: 0, character: 0 };
    return {
      ruleId: rule.id,
      severity: rule.severity,
      message: ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
      file: "page.tsx",
      line: pos.line + 1,
      column: pos.character + 1,
      fixHint: rule.fixHint,
    };
  });
}
