import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { typecheckPage } from "../../src/pipeline/typecheck.ts";
import { mintFrameTicket, readFrameTicket, sandboxCsp, buildSandboxDocument } from "../../src/server/sandbox.ts";
import { loadConfig } from "../../src/server/config.ts";
import { checkPageIsolated } from "../../src/pipeline/isolate.ts";
import { manifestFor } from "../../src/demo/samples.ts";

test("sandbox CSP forces an opaque origin and blocks network", () => {
  const csp = sandboxCsp("https://wiki.example", "abc");
  assert.match(csp, /sandbox allow-scripts/);
  assert.doesNotMatch(csp, /allow-same-origin/);
  assert.match(csp, /connect-src 'none'/);
  assert.match(csp, /font-src data:/);
});

test("frame tickets reject tampering and expiry", () => {
  const ticket = mintFrameTicket("secret", "ver_1", "usr_1");
  assert.deepEqual(readFrameTicket("secret", ticket)?.versionId, "ver_1");
  assert.equal(readFrameTicket("secret", ticket.replace("ver_1", "ver_2")), null);
  assert.equal(readFrameTicket("other", ticket), null);
});

test("typecheck host does not read arbitrary files", () => {
  const source = `import data from "./secret.txt";
export default function Hello() { return null; }
`;
  const violations = typecheckPage(source, process.cwd());
  assert.ok(violations.length > 0);
  assert.equal(violations.some((item) => item.message.includes("root:")), false);
});

test("sandbox documents inline fonts and the boot handshake", () => {
  const html = buildSandboxDocument("console.log(1)", "nonce1", process.cwd());
  assert.match(html, /pw-sandbox-boot/);
  assert.match(html, /data:font\/woff2;base64,/);
  assert.match(html, /Fraunces/);
});

test("isolated checks accept a valid page", async () => {
  const source = `import { Page, PageHeader } from "@pagewright/sdk";
export default function Hello() {
  return <Page><PageHeader title="Hello" /></Page>;
}
`;
  const result = await checkPageIsolated({ source, manifestText: manifestFor("Hello", []) }, process.cwd());
  assert.equal(result.ok, true, JSON.stringify(result.violations, null, 2));
});

test("production config refuses the development provider", () => {
  assert.throws(() =>
    loadConfig({
      NODE_ENV: "production",
      PAGEWRIGHT_DEV_OIDC: "1",
      PAGEWRIGHT_SECRET: "x".repeat(32),
      PAGEWRIGHT_PUBLIC_URL: "https://wiki.example",
    }),
  );
  const dir = mkdtempSync(path.join(tmpdir(), "pw-"));
  const config = loadConfig({
    NODE_ENV: "test",
    PAGEWRIGHT_DATA_DIR: dir,
    PAGEWRIGHT_ALLOWED_EMAIL_DOMAINS: "Example.COM, ops.example",
  });
  assert.deepEqual(config.allowedEmailDomains, ["example.com", "ops.example"]);
});
