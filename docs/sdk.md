# SDK and kit

Pages import components from `@pagewright/sdk`. React hooks may be imported from `react` or re-exported by the SDK.

The kit owns layout, type, color, and controls. Pages must not use raw HTML, `className`, or `style`.

## Page structure

### Page

Root wrapper. Every page should render one `Page`.

### PageHeader

`title` is required. Optional `kicker`, `summary`, and `meta`. This is the page heading.

### Headline

Secondary heading.

### Section

`title` plus children.

### Body

Paragraph text.

## Layout

- `Columns` and `Grid` place children in a responsive grid.
- `Stack` stacks children vertically.
- `Row` places children in a wrapping row.
- `Rule` draws a divider.
- `Card` is a titled or untitled panel.

## Data display

- `Stat` takes `label`, `value`, and optional `hint`.
- `Table` takes `columns` and `rows`.
- `Chart` takes `label` and `items` of `{ label, value, max? }`.
- `List` takes `items`.
- `Badge` is a short status label.
- `Code` renders a string as preformatted text.
- `Callout` takes optional `title` and `tone` of `info`, `warn`, or `bad`.

## Controls

- `Button` needs visible children. Optional `onClick`, `variant`, and `disabled`.
- `TextField` takes `label`, `value`, and `onChange(value)`.
- `NumberField` takes `label`, `value`, and `onChange(value)`.
- `Select` takes `label`, `value`, `options`, and `onChange(value)`.
- `Checkbox` takes `label`, `checked`, and `onChange(checked)`.
- `Checklist` takes `items`, `values`, and `onChange(id, checked)`.

## Capabilities

### usePageStore

```tsx
const [acked, setAcked] = usePageStore("acked", false);
```

Requires `page.kv` in the manifest. The host stores values per page. Preview frames may deny storage.

### ExternalLink and openExternal

```tsx
<ExternalLink href="https://example.com/status">Open the status page</ExternalLink>
```

Requires `nav.external`. The host shows the real URL and asks the person to confirm.

## Example

```tsx
import { Page, PageHeader, Grid, Stat, Chart, Section } from "@pagewright/sdk";

export default function Health() {
  return (
    <Page>
      <PageHeader kicker="Platform" title="Service health" summary="On-call board." />
      <Grid>
        <Stat label="Open incidents" value={2} />
        <Stat label="p95 latency" value="312 ms" />
      </Grid>
      <Section title="Latency">
        <Chart label="p95 latency" items={[{ label: "Gateway", value: 312, max: 500 }]} />
      </Section>
    </Page>
  );
}
```
