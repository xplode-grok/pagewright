# Writing pages

A page is `page.tsx` plus `manifest.json`.

```tsx
import { Page, PageHeader, Body } from "@pagewright/sdk";

export default function Hello() {
  return (
    <Page>
      <PageHeader kicker="Platform" title="Hello" summary="A plain page." />
      <Body>Ready for review.</Body>
    </Page>
  );
}
```

```json
{
  "title": "Hello",
  "description": "A plain page.",
  "capabilities": [],
  "baseVersion": null
}
```

Import only `react` and `@pagewright/sdk`. Render only kit components. Declare `page.kv` before calling `usePageStore`, and `nav.external` before opening an outside link.

Call `validate_page`, fix every violation, then `push_page`. A reviewer who did not push the version must approve it.

See [SDK and kit](sdk.md), [Manifest](manifest.md), and [Guidelines](guidelines.md).
