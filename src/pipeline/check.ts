import { GUIDELINES_VERSION, type CheckResult, type Manifest, type Violation } from "../shared/types.js";
import { typecheckPage } from "./typecheck.js";
import { bundlePage } from "./bundle.js";
import { checkPageStatic, type PageInput } from "./static.js";
import { MAX_MANIFEST_BYTES, MAX_SOURCE_BYTES } from "./lint.js";
import { ruleById } from "../guidelines/catalog.js";

export { checkPageStatic, type PageInput };

export interface FullCheck extends CheckResult {
  manifest: Manifest | null;
  bundle: string | null;
}

function errorsOnly(violations: Violation[]): boolean {
  return violations.every((item) => item.severity !== "error");
}

/** Full server pipeline: static lint, typecheck, and bundle. Never executes page code. */
export async function checkPage(input: PageInput, projectRoot: string): Promise<FullCheck> {
  const sourceBytes = Buffer.byteLength(input.source, "utf8");
  const manifestBytes = Buffer.byteLength(input.manifestText, "utf8");
  if (sourceBytes > MAX_SOURCE_BYTES || manifestBytes > MAX_MANIFEST_BYTES) {
    const rule = ruleById("budget/source");
    const violations = [];
    if (sourceBytes > MAX_SOURCE_BYTES) {
      violations.push({
        ruleId: rule.id,
        severity: rule.severity,
        message: "page.tsx exceeds the 48 KB budget.",
        file: "page.tsx",
        line: 1,
        column: 1,
        fixHint: rule.fixHint,
      });
    }
    if (manifestBytes > MAX_MANIFEST_BYTES) {
      violations.push({
        ruleId: rule.id,
        severity: rule.severity,
        message: "manifest.json exceeds the 8 KB budget.",
        file: "manifest.json",
        line: 1,
        column: 1,
        fixHint: rule.fixHint,
      });
    }
    return {
      ok: false,
      guidelinesVersion: GUIDELINES_VERSION,
      violations,
      bundleBytes: null,
      staticOnly: true,
      manifest: null,
      bundle: null,
    };
  }

  const first = checkPageStatic(input);
  const violations = [...first.violations];

  if (first.manifest && errorsOnly(violations)) {
    violations.push(...typecheckPage(input.source, projectRoot));
  }

  let bundle: string | null = null;
  if (first.manifest && errorsOnly(violations)) {
    const built = await bundlePage(input.source, projectRoot);
    violations.push(...built.violations);
    bundle = built.bundle;
  }

  const ok = Boolean(first.manifest && bundle && errorsOnly(violations));
  return {
    ok,
    guidelinesVersion: GUIDELINES_VERSION,
    violations,
    bundleBytes: bundle ? Buffer.byteLength(bundle, "utf8") : null,
    staticOnly: true,
    manifest: first.manifest,
    bundle: ok ? bundle : null,
  };
}
