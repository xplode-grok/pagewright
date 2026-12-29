import assert from "node:assert/strict";
import test from "node:test";
import { RULES } from "../../src/guidelines/catalog.ts";
import { checkPage } from "../../src/pipeline/check.ts";
import { checkPageStatic } from "../../src/pipeline/static.ts";
import { parseManifest } from "../../src/pipeline/manifest.ts";
import { diffLines } from "../../src/web/diff.ts";
import { manifestFor } from "../../src/demo/samples.ts";

const VALID = `import { Page, PageHeader, Body } from "@pagewright/sdk";

export default function Hello() {
  return (
    <Page>
      <PageHeader title="Hello" summary="A plain page." />
      <Body>Ready for review.</Body>
    </Page>
  );
}
`;

function ids(source: string, manifest = manifestFor("Hello", [])) {
  return checkPageStatic({ source, manifestText: manifest }).violations.map((item) => item.ruleId);
}

test("catalog lists every enforced rule", () => {
  assert.equal(RULES.length, 15);
  assert.ok(RULES.every((rule) => rule.id && rule.fixHint && rule.summary));
});

test("manifest/shape passes and fails", () => {
  assert.equal(parseManifest(manifestFor("Hello", [])).violations.length, 0);
  assert.ok(parseManifest("{").violations.some((item) => item.ruleId === "manifest/shape"));
  assert.ok(parseManifest(JSON.stringify({ title: "Hello" })).violations.some((item) => item.ruleId === "manifest/shape"));
});

test("manifest/capability passes and fails", () => {
  assert.equal(parseManifest(manifestFor("Hello", ["page.kv"])).manifest?.capabilities[0], "page.kv");
  assert.ok(parseManifest(manifestFor("Hello", ["admin.everything"])).violations.some((item) => item.ruleId === "manifest/capability"));
});

test("syntax/parse passes and fails", () => {
  assert.equal(ids(VALID).includes("syntax/parse"), false);
  assert.ok(ids("export default function (").includes("syntax/parse"));
});

test("syntax/default-export passes and fails", () => {
  assert.equal(ids(VALID).includes("syntax/default-export"), false);
  assert.ok(ids(`import { Page, PageHeader } from "@pagewright/sdk";\nexport function Hello(){ return <Page><PageHeader title="Hello" /></Page>; }\n`).includes("syntax/default-export"));
});

test("import/allowlist passes and fails", () => {
  assert.equal(ids(VALID).includes("import/allowlist"), false);
  assert.ok(ids(`import fs from "node:fs";\n${VALID}`).includes("import/allowlist"));
  assert.ok(ids(`/// <reference path="/etc/passwd" />\n${VALID}`).includes("import/allowlist"));
});

test("security/forbidden-api passes and fails", () => {
  assert.equal(ids(VALID).includes("security/forbidden-api"), false);
  assert.ok(ids(VALID.replace("Ready for review.", "x") + "\nfetch('/x');\n").includes("security/forbidden-api") || ids(`import { Page, PageHeader } from "@pagewright/sdk";\nexport default function Hello(){ fetch("/x"); return <Page><PageHeader title="Hello" /></Page>; }\n`).includes("security/forbidden-api"));
});

test("security/capability-use passes and fails", () => {
  const source = `import { Page, PageHeader, usePageStore } from "@pagewright/sdk";
export default function Hello() {
  const [value, setValue] = usePageStore("k", false);
  return <Page><PageHeader title="Hello" /></Page>;
}
`;
  assert.equal(ids(source, manifestFor("Hello", ["page.kv"])).includes("security/capability-use"), false);
  assert.ok(ids(source, manifestFor("Hello", [])).includes("security/capability-use"));
});

test("design/kit-only passes and fails", () => {
  assert.equal(ids(VALID).includes("design/kit-only"), false);
  assert.ok(ids(VALID.replace("<Body>Ready for review.</Body>", "<div>Ready</div>")).includes("design/kit-only"));
});

test("design/no-raw-color passes and fails", () => {
  assert.equal(ids(VALID).includes("design/no-raw-color"), false);
  assert.ok(ids(`${VALID}\nconst accent = "#ff0000";\n`).includes("design/no-raw-color"));
});

test("a11y/control-name passes and fails", () => {
  const ok = `import { Page, PageHeader, Button } from "@pagewright/sdk";
export default function Hello() {
  return <Page><PageHeader title="Hello" /><Button>Save</Button></Page>;
}
`;
  const bad = `import { Page, PageHeader, TextField } from "@pagewright/sdk";
export default function Hello() {
  return <Page><PageHeader title="Hello" /><TextField value="" onChange={() => undefined} /></Page>;
}
`;
  assert.equal(ids(ok).includes("a11y/control-name"), false);
  assert.ok(ids(bad).includes("a11y/control-name"));
});

test("a11y/heading passes and fails", () => {
  assert.equal(ids(VALID).includes("a11y/heading"), false);
  assert.ok(ids(`import { Page, Body } from "@pagewright/sdk";\nexport default function Hello(){ return <Page><Body>Hi</Body></Page>; }\n`).includes("a11y/heading"));
});

test("budget/source passes and fails", () => {
  assert.equal(parseManifest(manifestFor("Hello", [])).violations.some((item) => item.ruleId === "budget/source"), false);
  const huge = "x".repeat(9_000);
  assert.ok(parseManifest(JSON.stringify({ title: "Hello", description: huge, capabilities: [], baseVersion: null })).violations.some((item) => item.ruleId === "budget/source" || item.ruleId === "manifest/shape"));
  const bigSource = `${VALID}\n${"// pad\n".repeat(8_000)}`;
  assert.ok(ids(bigSource).includes("budget/source"));
});

test("security/secret passes and fails", () => {
  assert.equal(ids(VALID).includes("security/secret"), false);
  assert.ok(ids(`${VALID}\nconst password = "supersecret";\n`).includes("security/secret"));
});

test("syntax/types and budget/bundle run on the full pipeline", async () => {
  const ok = await checkPage({ source: VALID, manifestText: manifestFor("Hello", []) }, process.cwd());
  assert.equal(ok.ok, true, JSON.stringify(ok.violations, null, 2));
  assert.equal(ok.violations.some((item) => item.ruleId === "syntax/types"), false);
  assert.equal(ok.violations.some((item) => item.ruleId === "budget/bundle"), false);

  const bad = await checkPage({
    source: `import { Page, PageHeader } from "@pagewright/sdk";
export default function Hello() {
  const n: number = "nope";
  return <Page><PageHeader title="Hello" /></Page>;
}
`,
    manifestText: manifestFor("Hello", []),
  }, process.cwd());
  assert.equal(bad.ok, false);
  assert.ok(bad.violations.some((item) => item.ruleId === "syntax/types"));
});

test("diff marks added and removed lines", () => {
  const diff = diffLines("alpha\nbeta\n", "alpha\ngamma\n");
  assert.ok(diff.some((line) => line.op === "-" && line.text === "beta"));
  assert.ok(diff.some((line) => line.op === "+" && line.text === "gamma"));
  assert.ok(diff.some((line) => line.op === " " && line.text === "alpha"));
});
