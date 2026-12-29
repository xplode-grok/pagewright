import type { RuleDoc } from "../shared/types.js";

/** Single source of rule metadata. The checker and the human guidelines both read this list. */
export const RULES: RuleDoc[] = [
  {
    id: "manifest/shape",
    title: "Manifest shape",
    severity: "error",
    summary: "manifest.json must declare title, description, capabilities, and baseVersion.",
    fixHint: "Emit a JSON object with title, description, capabilities (array), and baseVersion (string or null).",
    static: true,
  },
  {
    id: "manifest/capability",
    title: "Known capabilities",
    severity: "error",
    summary: "Only page.kv and nav.external may be declared in v0.1.",
    fixHint: "Remove unknown capabilities. Declare page.kv only if the page stores data, and nav.external only if it opens outside links.",
    static: true,
  },
  {
    id: "syntax/parse",
    title: "Syntax",
    severity: "error",
    summary: "page.tsx must parse as TypeScript with JSX.",
    fixHint: "Fix the syntax error at the reported line and validate again.",
    static: true,
  },
  {
    id: "syntax/types",
    title: "Types",
    severity: "error",
    summary: "page.tsx must typecheck against React and the Pagewright SDK.",
    fixHint: "Fix the type error. Import components from @pagewright/sdk and match their props.",
    static: true,
  },
  {
    id: "syntax/default-export",
    title: "Default export",
    severity: "error",
    summary: "page.tsx must default-export a React component function.",
    fixHint: "Add `export default function PageName() { ... }`.",
    static: true,
  },
  {
    id: "import/allowlist",
    title: "Import allowlist",
    severity: "error",
    summary: "Pages may import only react and @pagewright/sdk.",
    fixHint: "Remove the import. Use React hooks and @pagewright/sdk components only.",
    static: true,
  },
  {
    id: "security/forbidden-api",
    title: "Forbidden APIs",
    severity: "error",
    summary: "Pages must not use eval, Function, dynamic import, DOM sinks, network, storage, navigation, or frame escape APIs.",
    fixHint: "Delete the forbidden call. Use SDK components, usePageStore, and openExternal instead.",
    static: true,
  },
  {
    id: "security/capability-use",
    title: "Declared capabilities",
    severity: "error",
    summary: "usePageStore requires page.kv. openExternal and ExternalLink require nav.external.",
    fixHint: "Add the matching capability to manifest.json, or stop using that SDK API.",
    static: true,
  },
  {
    id: "design/kit-only",
    title: "UI kit only",
    severity: "error",
    summary: "Pages must render kit components. Raw HTML elements, className, and style props are not allowed.",
    fixHint: "Replace the element with a kit component such as Page, PageHeader, Section, Card, Button, or Table.",
    static: true,
  },
  {
    id: "design/no-raw-color",
    title: "No raw colors or fonts",
    severity: "error",
    summary: "Pages must not hard-code colors, font families, or CSS.",
    fixHint: "Remove the raw value. The kit already applies the Pagewright design tokens.",
    static: true,
  },
  {
    id: "a11y/control-name",
    title: "Control names",
    severity: "error",
    summary: "Buttons and links need visible text. Fields need a label.",
    fixHint: "Pass children to Button or ExternalLink, and a label to TextField or NumberField.",
    static: true,
  },
  {
    id: "a11y/heading",
    title: "Page heading",
    severity: "error",
    summary: "Each page must include a PageHeader or Headline.",
    fixHint: "Add <PageHeader title=\"...\" /> near the top of the page.",
    static: true,
  },
  {
    id: "budget/source",
    title: "Source size",
    severity: "error",
    summary: "page.tsx must be at most 48 KB and manifest.json at most 8 KB.",
    fixHint: "Split the page or remove unused code.",
    static: true,
  },
  {
    id: "budget/bundle",
    title: "Bundle size",
    severity: "error",
    summary: "The built page bundle must be at most 750 KB.",
    fixHint: "Remove unused data and keep the page small.",
    static: true,
  },
  {
    id: "security/secret",
    title: "Secret scan",
    severity: "error",
    summary: "Source must not contain private keys or obvious API tokens.",
    fixHint: "Remove the secret. Pages cannot hold credentials.",
    static: true,
  },
];

export function ruleById(id: string): RuleDoc {
  const rule = RULES.find((item) => item.id === id);
  if (!rule) throw new Error(`Unknown rule ${id}`);
  return rule;
}
