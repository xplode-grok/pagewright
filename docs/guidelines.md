# Guidelines

Guidelines version `2026.12.2`. SDK version `0.1.0`.

The checker and this page come from the same rule list in `src/guidelines/catalog.ts`. `get_guidelines` returns the same list.

Every check in v0.1 is static. A green check does not make a page safe. The iframe sandbox, CSP, and capability bridge are the security boundary. Page code is never executed in the server process.

## Rules

### manifest/shape

manifest.json must declare title, description, capabilities, and baseVersion.

- Title: Manifest shape
- Severity: error
- Check: static
- Fix: Emit a JSON object with title, description, capabilities (array), and baseVersion (string or null).

### manifest/capability

Only page.kv and nav.external may be declared in v0.1.

- Title: Known capabilities
- Severity: error
- Check: static
- Fix: Remove unknown capabilities. Declare page.kv only if the page stores data, and nav.external only if it opens outside links.

### syntax/parse

page.tsx must parse as TypeScript with JSX.

- Title: Syntax
- Severity: error
- Check: static
- Fix: Fix the syntax error at the reported line and validate again.

### syntax/types

page.tsx must typecheck against React and the Pagewright SDK.

- Title: Types
- Severity: error
- Check: static
- Fix: Fix the type error. Import components from @pagewright/sdk and match their props.

### syntax/default-export

page.tsx must default-export a React component function.

- Title: Default export
- Severity: error
- Check: static
- Fix: Add `export default function PageName() { ... }`.

### import/allowlist

Pages may import only react and @pagewright/sdk.

- Title: Import allowlist
- Severity: error
- Check: static
- Fix: Remove the import. Use React hooks and @pagewright/sdk components only.

### security/forbidden-api

Pages must not use eval, Function, dynamic import, DOM sinks, network, storage, navigation, or frame escape APIs.

- Title: Forbidden APIs
- Severity: error
- Check: static
- Fix: Delete the forbidden call. Use SDK components, usePageStore, and openExternal instead.

### security/capability-use

usePageStore requires page.kv. openExternal and ExternalLink require nav.external.

- Title: Declared capabilities
- Severity: error
- Check: static
- Fix: Add the matching capability to manifest.json, or stop using that SDK API.

### design/kit-only

Pages must render kit components. Raw HTML elements, className, and style props are not allowed.

- Title: UI kit only
- Severity: error
- Check: static
- Fix: Replace the element with a kit component such as Page, PageHeader, Section, Card, Button, or Table.

### design/no-raw-color

Pages must not hard-code colors, font families, or CSS.

- Title: No raw colors or fonts
- Severity: error
- Check: static
- Fix: Remove the raw value. The kit already applies the Pagewright design tokens.

### a11y/control-name

Buttons and links need visible text. Fields need a label.

- Title: Control names
- Severity: error
- Check: static
- Fix: Pass children to Button or ExternalLink, and a label to TextField or NumberField.

### a11y/heading

Each page must include a PageHeader or Headline.

- Title: Page heading
- Severity: error
- Check: static
- Fix: Add <PageHeader title="..." /> near the top of the page.

### budget/source

page.tsx must be at most 48 KB and manifest.json at most 8 KB.

- Title: Source size
- Severity: error
- Check: static
- Fix: Split the page or remove unused code.

### budget/bundle

The built page bundle must be at most 750 KB.

- Title: Bundle size
- Severity: error
- Check: static
- Fix: Remove unused data and keep the page small.

### security/secret

Source must not contain private keys or obvious API tokens.

- Title: Secret scan
- Severity: error
- Check: static
- Fix: Remove the secret. Pages cannot hold credentials.

