# Security model and limits

Treat every page as hostile, including pages a reviewer approved.

## Boundary

- Pages render in an iframe with `sandbox="allow-scripts"` only. `allow-same-origin` is never set.
- The sandbox response also sends CSP `sandbox allow-scripts`, so opening a frame URL directly is still an opaque origin.
- Only `/sandbox/frame` is a sandbox document. Other `/sandbox/*` paths return 404 and keep the app security headers.
- The sandbox document sends a CSP that blocks network connections, forms, workers, and nested frames.
- Fonts inside the sandbox are inlined as `data:` WOFF2. The frame does not fetch host font URLs.
- The host accepts one `pw-sandbox-boot` message per frame and then talks through a `MessageChannel` port. A second boot or a second iframe load tears the frame down.
- External links are confirmed only when the live or previewed version declares `nav.external`.
- The page never receives a session cookie or MCP token.
- On the default same-origin deployment, a frame ticket is not enough. The request must also carry the session of the user named in the ticket.
- Frame responses send `Cache-Control: no-store`.
- Optional `PAGEWRIGHT_SANDBOX_ORIGIN` serves the frame from a separate origin. The app CSP `frame-src` then includes that origin. In that mode the ticket remains a short-lived bearer capability because the app cookie is not sent cross-site.

## Untrusted source

Typechecking and bundling do not execute page code. The typecheck host reads only the page source, the SDK, React types, and the TypeScript libraries. Triple-slash references and imports outside the allowlist are rejected. Source or manifest over the size budget is rejected immediately, without linting. Remaining checks run in a worker with a timeout, a memory cap, a small global concurrency limit, and a per-token cap. Request bodies are limited by actual byte count, including chunked uploads and requests that send `Content-Length`. MCP bodies have a tighter cap.

## Sign-in and sessions

The server binds `127.0.0.1` unless `PAGEWRIGHT_BIND` is set. The development OIDC provider is allowed only when `PAGEWRIGHT_PUBLIC_URL` is a loopback address.

OIDC `state` and PKCE are bound to a short-lived HttpOnly `pw_login` cookie. The callback requires that cookie. The ID token issuer must match the configured issuer. An email claim is accepted only when `email_verified` is true.

Every `/api` route except `/api/me` requires a session. Mutating routes also require CSRF. MCP tokens are refused on browser APIs. A successful OIDC sign-in creates a user record. It does not grant space membership.

Expired pending logins and sessions are deleted on later sign-in writes. Pending logins are also capped.

In production, `PAGEWRIGHT_PUBLIC_URL` and `PAGEWRIGHT_OIDC_ISSUER` must be HTTPS, and `PAGEWRIGHT_SECRET` must be a long non-placeholder value.

## Capabilities

v0.1 supports per-page key-value storage and user-confirmed external links. The host draws the confirmation and shows the real URL. A page may store a limited number of keys.

## Review

Every version, including edits, starts pending. The person who pushed it cannot approve it. Only a human session can approve, reject, or roll back. Concurrent approvals fail once the version is no longer pending.

Approval also fails with HTTP 409 unless the version's parent is still the live version. The review diff is against the live page, and the UI marks a stale version. `push_page` refuses a `parentId` from another space and rechecks `baseVersion` against the live page at insert time.

Rollback to a previously approved version is allowed for a reviewer or admin without a second approval, because that version already passed review. The action is audited.

## Residual risks

- A sandboxed frame can still try to navigate itself. Pagewright tears the frame down after a second load. It cannot navigate the top window without a sandbox flag that Pagewright does not grant.
- Browsers do not all honor a CSP control for WebRTC. A sandboxed page might still open a WebRTC connection even though ordinary network fetches are blocked.
- A separate sandbox origin makes the frame ticket a bearer capability for that version until it expires.
- Opaque origins and browser sandbox bugs are outside Pagewright's control.
- Review quality depends on the person reading the diff.
- Docker publishes the process on the container network, so the image sets `PAGEWRIGHT_BIND=0.0.0.0`. The local trial compose file still publishes only on host loopback.

Static checks can be bypassed by a determined author if a rule is incomplete. That is why the sandbox stays in place after approval.
