import assert from "node:assert/strict";
import test from "node:test";
import { checkPage } from "../../src/pipeline/check.ts";
import { checkPageStatic } from "../../src/pipeline/static.ts";
import { FAILING_PUSH_SOURCE, RUNBOOK_SOURCE, manifestFor } from "../../src/demo/samples.ts";

test("a valid runbook passes the full static pipeline", async () => {
  const result = await checkPage(
    { source: RUNBOOK_SOURCE, manifestText: manifestFor("API gateway incident runbook", ["page.kv"]) },
    process.cwd(),
  );
  assert.equal(result.ok, true, JSON.stringify(result.violations, null, 2));
  assert.ok(result.bundle && result.bundle.length > 100);
});

test("a hostile page is rejected with structured violations", () => {
  const result = checkPageStatic({
    source: FAILING_PUSH_SOURCE,
    manifestText: manifestFor("Unsafe page", []),
  });
  const ids = result.violations.map((item) => item.ruleId);
  assert.ok(ids.includes("security/forbidden-api"));
  assert.ok(ids.includes("design/kit-only"));
  assert.ok(result.violations.every((item) => item.fixHint && item.line >= 1));
});

test("page code is not executed during validation", async () => {
  const source = `import { PageHeader, Page } from "@pagewright/sdk";
throw new Error("executed");
export default function Boom() {
  return <Page><PageHeader title="Boom" /></Page>;
}
`;
  const result = await checkPage(
    { source, manifestText: manifestFor("Boom", []) },
    process.cwd(),
  );
  assert.equal(result.ok, true, JSON.stringify(result.violations, null, 2));
});
