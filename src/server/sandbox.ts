import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { hmac, randomId, safeEqual } from "./crypto.js";

function requireHash() {
  return { createHash };
}

const FONT_FACES: Array<[string, string, number, string]> = [
  ["Fraunces", "Fraunces-Regular.woff2", 400, "normal"],
  ["Fraunces", "Fraunces-Bold.woff2", 700, "normal"],
  ["Fraunces", "Fraunces-Italic.woff2", 400, "italic"],
  ["Source Sans 3", "SourceSans3-Regular.woff2", 400, "normal"],
  ["Source Sans 3", "SourceSans3-Semibold.woff2", 600, "normal"],
  ["Source Sans 3", "SourceSans3-Bold.woff2", 700, "normal"],
  ["Source Sans 3", "SourceSans3-Italic.woff2", 400, "italic"],
  ["Source Code Pro", "SourceCodePro-Regular.woff2", 400, "normal"],
];

export function sandboxCsp(appOrigin: string, nonce: string): string {
  return [
    "sandbox allow-scripts",
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    "style-src 'unsafe-inline'",
    "img-src data:",
    "font-src data:",
    "connect-src 'none'",
    "frame-src 'none'",
    "child-src 'none'",
    "worker-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    `frame-ancestors ${appOrigin}`,
  ].join("; ");
}

export function sandboxTokenCss(): string {
  return `
:root {
  --font-display: "Fraunces", Palatino, serif;
  --font-sans: "Source Sans 3", "Segoe UI", sans-serif;
  --font-mono: "Source Code Pro", ui-monospace, Menlo, Consolas, monospace;
  --paper: #f7f4ee; --paper-solid: #fffdf9;
  --ink: #1c1915; --ink-2: #3d3832; --muted: #5c564e;
  --line: rgba(28, 25, 21, 0.12); --line-strong: rgba(28, 25, 21, 0.28);
  --accent: #0f6e6b; --accent-ink: #ffffff; --accent-soft: rgba(15, 110, 107, 0.12);
  --ok: #1d6b3a; --warn: #8a4b08; --bad: #9b2c2c;
  --glass-strong: rgba(255, 255, 255, 0.78); --glass-edge: rgba(255, 255, 255, 0.78);
  --glass-rim: rgba(255, 255, 255, 0.95); --glass-shadow: rgba(28, 40, 52, 0.18);
  --tap: 40px; --r-sm: 12px; --r-md: 18px;
}
html, body { margin: 0; background: #fffdf9; color: #1c1915; }
body { padding: 22px 24px 28px; font-family: var(--font-sans); }
`;
}

export function fontFaceCss(projectRoot: string): string {
  const dir = path.join(projectRoot, "src/assets/fonts");
  return FONT_FACES.map(([family, file, weight, style]) => {
    const data = readFileSync(path.join(dir, file)).toString("base64");
    return `@font-face{font-family:"${family}";src:url("data:font/woff2;base64,${data}") format("woff2");font-weight:${weight};font-style:${style};font-display:swap;}`;
  }).join("\n");
}

export const SANDBOX_BOOT = `(function(){window.addEventListener("message",function(event){if(event.source!==window.parent)return;var data=event.data||{};if(data.type!=="pw-bridge"||!event.ports||!event.ports[0])return;if(window.__pwAttachBridge)window.__pwAttachBridge(event.ports[0]);});window.parent.postMessage({type:"pw-sandbox-boot"},"*");})();`;

export function buildSandboxDocument(
  bundle: string,
  nonce: string,
  projectRoot: string,
  options?: { scriptHashes?: boolean },
): string {
  const kit = readKitCss(projectRoot);
  const safeBundle = bundle.replace(/<\/script/gi, "<\\/script");
  const fonts = fontFaceCss(projectRoot);
  const tokens = sandboxTokenCss();
  if (options?.scriptHashes) {
    const style = `${fonts}\n${tokens}\n${kit}`;
    const { createHash } = requireHash();
    const hash = (value: string) => createHash("sha256").update(value).digest("base64");
    const csp = [
      "default-src 'none'",
      `script-src 'sha256-${hash(SANDBOX_BOOT)}' 'sha256-${hash(safeBundle)}'`,
      `style-src 'sha256-${hash(style)}'`,
      "img-src data:",
      "font-src data:",
      "connect-src 'none'",
      "frame-src 'none'",
      "worker-src 'none'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
    ].join("; ");
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="no-referrer">
<style>${style}</style>
</head>
<body>
<div id="root"></div>
<script>${SANDBOX_BOOT}</script>
<script>${safeBundle}</script>
</body>
</html>`;
  }
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="referrer" content="no-referrer">
<style>${fonts}\n${tokens}\n${kit}</style>
</head>
<body>
<div id="root"></div>
<script nonce="${nonce}">${SANDBOX_BOOT}</script>
<script nonce="${nonce}">${safeBundle}</script>
</body>
</html>`;
}

let kitCache: string | null = null;
function readKitCss(projectRoot: string): string {
  if (kitCache) return kitCache;
  kitCache = readFileSync(path.join(projectRoot, "src/sdk/kit.css"), "utf8");
  return kitCache;
}

export function mintFrameTicket(secret: string, versionId: string, userId: string): string {
  const exp = Date.now() + 5 * 60_000;
  const nonce = randomId("ft");
  const payload = `${versionId}.${userId}.${exp}.${nonce}`;
  return `${payload}.${hmac(secret, payload)}`;
}

export function readFrameTicket(
  secret: string,
  ticket: string,
): { versionId: string; userId: string } | null {
  const parts = ticket.split(".");
  if (parts.length !== 5) return null;
  const [versionId, userId, exp, nonce, sig] = parts;
  const payload = `${versionId}.${userId}.${exp}.${nonce}`;
  if (!safeEqual(hmac(secret, payload), sig)) return null;
  if (Number(exp) < Date.now()) return null;
  return { versionId, userId };
}
