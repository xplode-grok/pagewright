# Architecture

Pagewright is a single-organization TypeScript server with SQLite, a React web UI, and a static demo.

## Request paths

- The browser UI talks to `/api/*` with a session cookie and a CSRF header.
- An AI client talks only to `/mcp` with a bearer token.
- A published or pending page is rendered only through `/sandbox/frame`.
- Sign-in uses the authorization code flow against the configured OIDC issuer.

## Authoring loop

1. An editor mints an MCP token for one space.
2. The AI calls `get_guidelines`, writes `page.tsx` and `manifest.json`, then `validate_page`.
3. `push_page` runs the same checks. On success it stores an immutable pending version. It never publishes.
4. A different person with reviewer or admin role opens Review, reads the diff against the live page and the sandbox preview, and approves or rejects.
5. Approval makes that version the live page only if its parent is still the live version. A stale approval is refused.

## Runtime

Page code is never executed in the server process. The server typechecks and bundles the source, then serves the bundle inside an iframe with `sandbox="allow-scripts"`. The host and the frame talk through a `MessageChannel` port.

## Storage

SQLite holds users, sessions, spaces, memberships, pages, versions, hashed MCP tokens, page key-value data, and the audit log. The data directory is `PAGEWRIGHT_DATA_DIR`.

## Roles

- `viewer` can read published pages in a space.
- `editor` can mint tokens and push pages.
- `reviewer` can approve, reject, and roll back.
- `admin` can manage members and spaces.

Organization admin is separate from space admin. The first admin is the configured issuer and subject.
