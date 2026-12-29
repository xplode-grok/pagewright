import { GUIDELINES_VERSION, SDK_VERSION } from "../shared/types.js";
import { RULES } from "./catalog.js";

export function guidelinesDocument(): string {
  const rules = RULES.map(
    (rule) =>
      `### ${rule.id}\n\n${rule.summary}\n\n- Severity: ${rule.severity}\n- Check: static\n- Fix: ${rule.fixHint}\n`,
  ).join("\n");

  return `# Pagewright guidelines ${GUIDELINES_VERSION}

These guidelines are the human half of the same rule list the checker runs. Every validate and every push uses guidelines ${GUIDELINES_VERSION} and SDK ${SDK_VERSION}.

All checks in v0.1 are static. They are hygiene for authors and reviewers. The sandbox is the security boundary. Page code is never executed in the server process. Headless browser checks are not part of this release.

## Page format

A page is exactly two files:

- \`page.tsx\` — one React module with a default export
- \`manifest.json\` — title, description, capabilities, baseVersion

Allowed capabilities: \`page.kv\` (per-page key-value storage) and \`nav.external\` (user-confirmed external links).

## Authoring loop

1. Call \`get_guidelines\`.
2. Write \`page.tsx\` and \`manifest.json\`.
3. Call \`validate_page\` and fix every violation.
4. Call \`push_page\`. A passing push creates an immutable pending version. It does not publish.
5. A different person approves the version in the web UI.

MCP tokens cannot approve, read page data, change permissions, or delete.

## Design

Pages use the Pagewright kit only: editorial headings, layout, tables, charts, and form controls from \`@pagewright/sdk\`. Do not use raw HTML, raw colors, raw fonts, \`className\`, or \`style\`.

Import only \`react\` and \`@pagewright/sdk\`.

## Rules

${rules}
`;
}

export function guidelinesMachineReadable() {
  return {
    version: GUIDELINES_VERSION,
    sdk: SDK_VERSION,
    staticOnly: true,
    runtimeChecks: [] as string[],
    imports: ["react", "@pagewright/sdk"],
    capabilities: ["page.kv", "nav.external"],
    budgets: { sourceBytes: 48_000, manifestBytes: 8_000, bundleBytes: 750_000 },
    rules: RULES,
  };
}
