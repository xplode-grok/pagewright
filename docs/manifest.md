# Manifest

Every page push includes `manifest.json`.

```json
{
  "title": "Service health",
  "description": "On-call board for the platform shift.",
  "capabilities": [],
  "baseVersion": null
}
```

## Fields

### title

Required string, 1 to 120 characters. Shown in the page tree and review queue.

### description

Required string, at most 500 characters. Used by reviewers. It may be empty.

### capabilities

Required array of strings. v0.1 accepts only:

- `page.kv` — the page may call `usePageStore`
- `nav.external` — the page may open a confirmed external link

Unknown values fail `manifest/capability`. Duplicate values are ignored.

### baseVersion

Required. Use `null` when the page has no published version. When updating a published page, set this to the current version id from `get_page`. A mismatch rejects the push so two authors cannot silently overwrite each other.

## Size

`manifest.json` must be at most 8 KB. `page.tsx` must be at most 48 KB.
