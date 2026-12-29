import { writeFileSync } from "node:fs";
import { RULES } from "../src/guidelines/catalog.ts";
import { GUIDELINES_VERSION, SDK_VERSION } from "../src/shared/types.ts";

const rules = RULES.map(
  (rule) => `### ${rule.id}

${rule.summary}

- Title: ${rule.title}
- Severity: ${rule.severity}
- Check: static
- Fix: ${rule.fixHint}
`,
).join("\n");

writeFileSync(
  "docs/guidelines.md",
  `# Guidelines

Guidelines version \`${GUIDELINES_VERSION}\`. SDK version \`${SDK_VERSION}\`.

The checker and this page come from the same rule list in \`src/guidelines/catalog.ts\`. \`get_guidelines\` returns the same list.

Every check in v0.1 is static. A green check does not make a page safe. The iframe sandbox, CSP, and capability bridge are the security boundary. Page code is never executed in the server process.

## Rules

${rules}
`,
);
console.log("Wrote docs/guidelines.md");
