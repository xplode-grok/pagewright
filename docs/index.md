# Pagewright

Pagewright is a self-hosted wiki where every page is a small React app. Your own AI writes the page over MCP. Pagewright checks it against design and security guidelines. A second person must approve it before anyone can use it.

This is an early release. It is not production-ready.

Live demo: [https://xplode-grok.github.io/pagewright/](https://xplode-grok.github.io/pagewright/)

Source: [https://github.com/xplode-grok/pagewright](https://github.com/xplode-grok/pagewright)

## What v0.1 includes

- OIDC sign-in
- Spaces, roles, and a page tree
- MCP tools: `get_guidelines`, `validate_page`, `push_page`, `list_pages`, `get_page`
- Static guideline checks
- Second-person review, history, and rollback
- A sandboxed page runtime
- An audit log of pushes and review decisions

## What v0.1 does not include

Postgres, object storage, realtime editing, SCIM, SAML, an egress proxy, and headless browser checks are out of scope. Static checks are hygiene. The sandbox is the security boundary.

## Where to go next

- [Architecture](architecture.md)
- [Self-hosting](self-hosting.md)
- [OIDC setup](oidc.md)
- [Connecting an MCP client](mcp.md)
- [Writing pages](writing-pages.md)
- [SDK and kit](sdk.md)
- [Manifest fields](manifest.md)
- [Guidelines](guidelines.md)
- [Security model](security.md)
- [Demo](demo.md)
