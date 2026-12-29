import type { Manifest, Violation } from "../shared/types.js";
import { parseManifest } from "./manifest.js";
import { lintPage } from "./lint.js";

export interface PageInput {
  source: string;
  manifestText: string;
}

/** Browser-safe static checks: manifest, syntax lint, imports, kit, a11y, secrets, source size. */
export function checkPageStatic(input: PageInput): { manifest: Manifest | null; violations: Violation[] } {
  const parsed = parseManifest(input.manifestText);
  const violations = [...parsed.violations, ...lintPage(input.source, parsed.manifest)];
  return { manifest: parsed.manifest, violations };
}
