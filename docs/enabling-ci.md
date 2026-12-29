# Enabling CI and Pages workflows

This repository does not contain files under `.github/workflows/`. Ready-to-enable templates live in `ci/`.

To enable them later, copy:

- `ci/ci.yml` to `.github/workflows/ci.yml`
- `ci/pages.yml` to `.github/workflows/pages.yml`

The same checks are available now as npm scripts:

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run build:demo
npm run test:demo
```

`npm run test:e2e` and `npm run test:demo` build missing assets first, so they work from a fresh clone after `npm ci`.

`ci/pages.yml` builds the static demo and deploys it with GitHub Pages. The initial deploy can also publish the contents of `pagewright-pages.tar.gz` to the root of a `gh-pages` branch. That archive already includes `.nojekyll`.
