import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { bundlePage } from "../src/pipeline/bundle.ts";
import { buildSandboxDocument } from "../src/server/sandbox.ts";
import {
  CALCULATOR_SOURCE,
  DASHBOARD_SOURCE,
  HANDOFF_SOURCE,
  PASSING_PUSH_SOURCE,
  RUNBOOK_SOURCE,
} from "../src/demo/samples.ts";

const root = process.cwd();
const entries = [
  ["runbook", RUNBOOK_SOURCE],
  ["dashboard", DASHBOARD_SOURCE],
  ["calculator", CALCULATOR_SOURCE],
  ["handoff", HANDOFF_SOURCE],
  ["status", PASSING_PUSH_SOURCE],
] as const;

const bundles: Record<string, string> = {};
const sandbox: Record<string, string> = {};
for (const [name, source] of entries) {
  const built = await bundlePage(source, root);
  if (!built.bundle) {
    console.error(name, built.violations);
    process.exit(1);
  }
  bundles[name] = built.bundle;
  sandbox[name] = buildSandboxDocument(built.bundle, "demo", root, { scriptHashes: true });
}

mkdirSync(path.join(root, "src/demo"), { recursive: true });
writeFileSync(
  path.join(root, "src/demo/generated-bundles.ts"),
  `export const BUILTIN_BUNDLES: Record<string, string> = ${JSON.stringify(bundles)};\n`,
);
writeFileSync(
  path.join(root, "src/demo/generated-sandbox.ts"),
  `export const BUILTIN_SANDBOX: Record<string, string> = ${JSON.stringify(sandbox)};\n`,
);
console.log("Wrote demo bundles and sandbox documents");
