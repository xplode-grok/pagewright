import assert from "node:assert/strict";
import test from "node:test";
import { checkPageIsolated } from "../../src/pipeline/isolate.ts";
import { hasTripleSlashDirective, lintPage } from "../../src/pipeline/lint.ts";
import { loadConfig } from "../../src/server/config.ts";
import { buildSandboxDocument } from "../../src/server/sandbox.ts";
import { parseManifest } from "../../src/pipeline/manifest.ts";
import { manifestFor } from "../../src/demo/samples.ts";

const VALID = `import { Page, PageHeader } from "@pagewright/sdk";
export default function Hello() {
  return <Page><PageHeader title="Hello" /></Page>;
}
`;

test("oversize isolated checks return immediately without a worker lint", async () => {
  const source = `${" ".repeat(80)}\n`.repeat(3_000);
  const started = Date.now();
  const result = await checkPageIsolated({ source, manifestText: manifestFor("Hello", []) }, process.cwd());
  const elapsed = Date.now() - started;
  assert.equal(result.ok, false);
  assert.ok(result.violations.some((item) => item.ruleId === "budget/source"));
  assert.equal(result.bundle, null);
  assert.ok(elapsed < 250, `oversize check took ${elapsed}ms`);
});

test("triple-slash detection stays linear and still catches TypeScript directives", () => {
  assert.equal(hasTripleSlashDirective(VALID), false);
  assert.equal(hasTripleSlashDirective(`/// <reference path="./x.d.ts" />\n${VALID}`), true);
  assert.equal(hasTripleSlashDirective(`\t///\t<reference types="node" />\n${VALID}`), true);
  assert.equal(hasTripleSlashDirective(`//// <reference path="./x.d.ts" />\n${VALID}`), false);
  const started = Date.now();
  assert.equal(hasTripleSlashDirective(`${" ".repeat(80)}\n`.repeat(4_000)), false);
  assert.ok(Date.now() - started < 50);
  assert.ok(lintPage(`/// <reference path="/etc/passwd" />\n${VALID}`, null).some((item) => item.ruleId === "import/allowlist"));
});

test("lint catches self.location and namespace SDK imports", () => {
  const selfLocation = `import { Page, PageHeader } from "@pagewright/sdk";
export default function Hello() {
  void self.location;
  return <Page><PageHeader title="Hello" /></Page>;
}
`;
  assert.ok(lintPage(selfLocation, null).some((item) => item.ruleId === "security/forbidden-api"));

  const namespaced = `import * as sdk from "@pagewright/sdk";
export default function Hello() {
  sdk.usePageStore("k", false);
  return <sdk.Page><sdk.PageHeader title="Hello" /></sdk.Page>;
}
`;
  const ids = lintPage(namespaced, parseManifest(manifestFor("Hello", [])).manifest).map((item) => item.ruleId);
  assert.ok(ids.includes("security/capability-use"));

  const computed = `import { Page, PageHeader } from "@pagewright/sdk";
export default function Hello() {
  void self["location"];
  return <Page><PageHeader title="Hello" /></Page>;
}
`;
  assert.ok(lintPage(computed, null).some((item) => item.ruleId === "security/forbidden-api"));

  const destructured = `import * as sdk from "@pagewright/sdk";
const { openExternal } = sdk;
export default function Hello() {
  void openExternal;
  return <sdk.Page><sdk.PageHeader title="Hello" /></sdk.Page>;
}
`;
  const destructuredIds = lintPage(destructured, parseManifest(manifestFor("Hello", [])).manifest).map((item) => item.ruleId);
  assert.ok(destructuredIds.includes("security/capability-use"));
});

test("sandbox script escaping is case-insensitive", () => {
  const html = buildSandboxDocument("console.log('</SCRIPT>')", "n1", process.cwd());
  assert.equal(html.includes("</SCRIPT>"), false);
  assert.match(html, /<\\\/script/i);
});

test("default bind is loopback and production rejects weak settings", () => {
  const local = loadConfig({ NODE_ENV: "test" });
  assert.equal(local.bindHost, "127.0.0.1");
  assert.throws(() =>
    loadConfig({
      NODE_ENV: "test",
      PAGEWRIGHT_DEV_OIDC: "1",
      PAGEWRIGHT_PUBLIC_URL: "http://wiki.example:8787",
    }),
  );
  assert.throws(() =>
    loadConfig({
      NODE_ENV: "production",
      PAGEWRIGHT_SECRET: "x".repeat(32),
      PAGEWRIGHT_PUBLIC_URL: "http://wiki.example",
      PAGEWRIGHT_OIDC_ISSUER: "https://idp.example",
      PAGEWRIGHT_OIDC_CLIENT_ID: "id",
      PAGEWRIGHT_OIDC_CLIENT_SECRET: "secret",
    }),
  );
  assert.throws(() =>
    loadConfig({
      NODE_ENV: "production",
      PAGEWRIGHT_SECRET: "replace-with-a-long-random-secret",
      PAGEWRIGHT_PUBLIC_URL: "https://wiki.example",
      PAGEWRIGHT_OIDC_ISSUER: "https://idp.example",
      PAGEWRIGHT_OIDC_CLIENT_ID: "id",
      PAGEWRIGHT_OIDC_CLIENT_SECRET: "secret",
    }),
  );
});
