# In-browser demo

The static demo is labeled as fictional data. It reuses the real UI, static checks, approval rules, and sandbox runtime over an in-memory backend.

On first load the demo explains the product and the review loop. Visitors can enter as Maya Chen or Jonah Ellis, open sample pages for operations, platform, and finance, simulate a passing and a failing MCP push, and approve as the second person.

The demo executes only its built-in sample bundles, always inside an opaque-origin iframe with `sandbox="allow-scripts"`. Sample documents are loaded with `srcdoc`. They are not published as standalone HTML files. The demo does not take code or HTML from the URL or from storage. It has no service worker and makes no third-party requests.

Docs for the demo are under `docs/` on the same site and use the same type and glass styling.

The published site is meant to be served under `/pagewright/`. The built files, including `.nojekyll`, can be placed at the root of a `gh-pages` branch. GitHub Pages then serves that branch at `https://xplode-grok.github.io/pagewright/`.
