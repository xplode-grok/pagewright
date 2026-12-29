# Pagewright

**Early release. Not production-ready.** Do not use this version for real organizational data until an independent security review is done.

Pagewright is a self-hosted enterprise wiki where every page is a small React app. Your own AI writes the page and pushes it only over MCP. Pagewright checks the page against design and security guidelines. A second person must approve it before it goes live.

![Pagewright demo home](docs/images/home.png)

- Source: [github.com/xplode-grok/pagewright](https://github.com/xplode-grok/pagewright)
- Live demo: [xplode-grok.github.io/pagewright](https://xplode-grok.github.io/pagewright/)

## What you get

- OIDC sign-in. There is no password path.
- Spaces, roles, and a page tree.
- MCP tools for guidelines, validation, push, list, and source read.
- Static guideline checks, then a sandboxed preview.
- Second-person review, history, rollback, and an audit log.

The visual theme is editorial type and liquid-glass chrome. The product is still a wiki for platform, operations, and finance work.

## Quickstart

```bash
npm ci
npm run build
PAGEWRIGHT_DEV_OIDC=1 PAGEWRIGHT_PUBLIC_URL=http://127.0.0.1:8787 npm start
```

Open http://127.0.0.1:8787. The local development provider is off by default. With the flag above you can sign in as Maya Chen or Jonah Ellis.

Local Docker trial, bound to loopback:

```bash
docker compose up --build
```

Production compose is separate. See [docs/self-hosting.md](docs/self-hosting.md).

## Checks

These commands work from a fresh clone after `npm ci`. End-to-end and demo checks build missing assets first.

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run build:demo
npm run test:demo
```

Workflow templates live in `ci/`. See [docs/enabling-ci.md](docs/enabling-ci.md).

## Docs

- [Overview](docs/index.md)
- [Architecture](docs/architecture.md)
- [Self-hosting](docs/self-hosting.md)
- [OIDC setup](docs/oidc.md)
- [MCP client](docs/mcp.md)
- [Writing pages](docs/writing-pages.md)
- [SDK and kit](docs/sdk.md)
- [Manifest](docs/manifest.md)
- [Guidelines](docs/guidelines.md)
- [Security model](docs/security.md)
- [Demo](docs/demo.md)

## License

Apache-2.0. Copyright The Pagewright contributors.

Fonts: Fraunces, Source Sans 3, and Source Code Pro, subset as WOFF2, SIL Open Font License 1.1. See `src/assets/fonts/LICENSE.txt`.
