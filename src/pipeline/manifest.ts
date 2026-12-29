import { CAPABILITIES, type Capability, type Manifest, type Violation } from "../shared/types.js";
import { ruleById } from "../guidelines/catalog.js";

function violation(ruleId: string, message: string, line = 1): Violation {
  const rule = ruleById(ruleId);
  return {
    ruleId,
    severity: rule.severity,
    message,
    file: "manifest.json",
    line,
    column: 1,
    fixHint: rule.fixHint,
  };
}

export function parseManifest(raw: string): { manifest: Manifest | null; violations: Violation[] } {
  const violations: Violation[] = [];
  if (new TextEncoder().encode(raw).length > 8_000) {
    violations.push(violation("budget/source", "manifest.json exceeds the 8 KB budget."));
    return { manifest: null, violations };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    violations.push(violation("manifest/shape", "manifest.json is not valid JSON."));
    return { manifest: null, violations };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    violations.push(violation("manifest/shape", "manifest.json must be a JSON object."));
    return { manifest: null, violations };
  }

  const obj = parsed as Record<string, unknown>;
  const title = obj.title;
  const description = obj.description;
  const capabilities = obj.capabilities;
  const baseVersion = obj.baseVersion;

  if (typeof title !== "string" || title.trim().length < 1 || title.length > 120) {
    violations.push(violation("manifest/shape", "title must be a string of 1 to 120 characters."));
  }
  if (typeof description !== "string" || description.length > 500) {
    violations.push(violation("manifest/shape", "description must be a string of at most 500 characters."));
  }
  if (!Array.isArray(capabilities) || capabilities.some((item) => typeof item !== "string")) {
    violations.push(violation("manifest/shape", "capabilities must be an array of strings."));
  }
  if (!(baseVersion === null || typeof baseVersion === "string")) {
    violations.push(violation("manifest/shape", "baseVersion must be a string or null."));
  }

  const caps: Capability[] = [];
  if (Array.isArray(capabilities)) {
    for (const item of capabilities) {
      if (typeof item !== "string") continue;
      if (!(CAPABILITIES as readonly string[]).includes(item)) {
        violations.push(violation("manifest/capability", `Unknown capability "${item}".`));
      } else if (!caps.includes(item as Capability)) {
        caps.push(item as Capability);
      }
    }
  }

  if (violations.length > 0) return { manifest: null, violations };

  return {
    manifest: {
      title: (title as string).trim(),
      description: description as string,
      capabilities: caps,
      baseVersion: baseVersion as string | null,
    },
    violations,
  };
}
