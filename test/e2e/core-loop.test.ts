import assert from "node:assert/strict";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { serve } from "@hono/node-server";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { chromium, type Browser } from "playwright";
import { loadConfig } from "../../src/server/config.ts";
import { openDb, type Db } from "../../src/server/db.ts";
import { createApp } from "../../src/server/app.ts";
import { RUNBOOK_SOURCE, DASHBOARD_SOURCE, FAILING_PUSH_SOURCE, manifestFor } from "../../src/demo/samples.ts";

const port = 8791;
const publicUrl = `http://127.0.0.1:${port}`;

function chromePath(): string | undefined {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  if (existsSync("/usr/bin/google-chrome")) return "/usr/bin/google-chrome";
  return undefined;
}

async function login(subject: string): Promise<string> {
  const jar = new Map<string, string>();
  const store = (response: Response) => {
    const cookies = response.headers.getSetCookie?.() ?? [];
    for (const cookie of cookies) {
      const [pair] = cookie.split(";");
      const idx = pair.indexOf("=");
      jar.set(pair.slice(0, idx), pair.slice(idx + 1));
    }
  };
  const header = () => [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");

  let response = await fetch(`${publicUrl}/auth/login`, { redirect: "manual" });
  store(response);
  const authorize = response.headers.get("location");
  assert.ok(authorize);
  response = await fetch(authorize, { redirect: "manual", headers: { cookie: header() } });
  store(response);
  const html = await response.text();
  const fields = Object.fromEntries(
    [...html.matchAll(/name="([^"]+)" value="([^"]*)"/g)].map((match) => [match[1], match[2]]),
  );
  const body = new URLSearchParams({ ...fields, subject });
  response = await fetch(`${publicUrl}/dev-oidc/authorize`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie: header() },
    body,
  });
  store(response);
  const callback = response.headers.get("location");
  assert.ok(callback);
  response = await fetch(callback, { redirect: "manual", headers: { cookie: header() } });
  store(response);
  const session = jar.get("pw_session");
  assert.ok(session, "session cookie missing");
  return `pw_session=${session}`;
}

async function api(cookie: string, pathName: string, init: RequestInit = {}) {
  const me = await fetch(`${publicUrl}/api/me`, { headers: { cookie } });
  const meJson = (await me.json()) as { csrf: string };
  const headers = new Headers(init.headers);
  headers.set("cookie", cookie);
  if (init.method && init.method !== "GET") {
    headers.set("content-type", "application/json");
    headers.set("x-csrf-token", meJson.csrf);
  }
  const response = await fetch(`${publicUrl}${pathName}`, { ...init, headers });
  const data = await response.json();
  return { response, data };
}

async function mcpClient(token: string): Promise<Client> {
  const client = new Client({ name: "pagewright-test", version: "0.1.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${publicUrl}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);
  return client;
}

test("core loop: OIDC, MCP push, review, sandbox, denials", { timeout: 90_000 }, async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), "pagewright-"));
  process.env.PAGEWRIGHT_DEV_OIDC = "1";
  process.env.PAGEWRIGHT_PUBLIC_URL = publicUrl;
  process.env.PAGEWRIGHT_DATA_DIR = dataDir;
  process.env.PAGEWRIGHT_SECRET = "test-secret-test-secret-test-secret";
  process.env.PORT = String(port);
  process.env.NODE_ENV = "test";

  const config = loadConfig();
  const db: Db = openDb(config.dataDir);
  const app = await createApp(config, db);
  const server = serve({ fetch: app.fetch, port, hostname: "127.0.0.1" });
  const clients: Client[] = [];
  let browser: Browser | null = null;

  t.after(async () => {
    await Promise.all(clients.map((client) => client.close().catch(() => undefined)));
    await browser?.close().catch(() => undefined);
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  for (let i = 0; i < 20; i++) {
    try {
      const health = await fetch(`${publicUrl}/health`);
      if (health.ok) break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  const editorCookie = await login("editor");
  const reviewerCookie = await login("reviewer");

  const spaces = await api(editorCookie, "/api/spaces");
  const spaceId = spaces.data.spaces[0].id as string;

  const minted = await api(editorCookie, "/api/tokens", {
    method: "POST",
    body: JSON.stringify({ spaceId, name: "test", days: 1 }),
  });
  assert.equal(minted.response.status, 200);
  const token = minted.data.token as string;

  const client = await mcpClient(token);
  clients.push(client);

  const guidelines = await client.callTool({ name: "get_guidelines", arguments: {} });
  assert.match(JSON.stringify(guidelines), /2026\.12\.2/);

  const manifest = manifestFor("API gateway incident runbook", ["page.kv"]);
  const validated = await client.callTool({
    name: "validate_page",
    arguments: { source: RUNBOOK_SOURCE, manifest },
  });
  const validatedText = (validated.content as Array<{ text: string }>)[0].text;
  assert.equal(JSON.parse(validatedText).ok, true);

  const failed = await client.callTool({
    name: "push_page",
    arguments: { source: FAILING_PUSH_SOURCE, manifest: manifestFor("Unsafe page", []) },
  });
  assert.equal(failed.isError, true);

  const pushed = await client.callTool({
    name: "push_page",
    arguments: { source: RUNBOOK_SOURCE, manifest, slug: "runbook" },
  });
  const pushedText = (pushed.content as Array<{ text: string }>)[0].text;
  const pushedJson = JSON.parse(pushedText) as { pageId: string; versionId: string; published: boolean };
  assert.equal(pushedJson.published, false);

  const selfApprove = await api(editorCookie, `/api/reviews/${pushedJson.versionId}/approve`, {
    method: "POST",
    body: "{}",
  });
  assert.equal(selfApprove.response.status, 403);

  const tokenApprove = await fetch(`${publicUrl}/api/reviews/${pushedJson.versionId}/approve`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: "{}",
  });
  assert.equal(tokenApprove.status, 401);

  const tokenPage = await fetch(`${publicUrl}/api/pages/${pushedJson.pageId}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(tokenPage.status, 401);

  const tokenKv = await fetch(`${publicUrl}/api/bridge/kv`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ pageId: pushedJson.pageId, op: "get", key: "acked" }),
  });
  assert.equal(tokenKv.status, 401);

  const approve = await api(reviewerCookie, `/api/reviews/${pushedJson.versionId}/approve`, {
    method: "POST",
    body: "{}",
  });
  assert.equal(approve.response.status, 200, JSON.stringify(approve.data));

  const reviewerMint = await api(reviewerCookie, "/api/tokens", {
    method: "POST",
    body: JSON.stringify({ spaceId, name: "reviewer-push", days: 1 }),
  });
  assert.equal(reviewerMint.response.status, 200);
  const reviewerClient = await mcpClient(reviewerMint.data.token as string);
  clients.push(reviewerClient);
  const ownPush = await reviewerClient.callTool({
    name: "push_page",
    arguments: {
      source: DASHBOARD_SOURCE,
      manifest: manifestFor("Service health draft", []),
      slug: "service-health-draft",
    },
  });
  assert.equal(ownPush.isError, undefined, JSON.stringify(ownPush.content));
  const ownJson = JSON.parse((ownPush.content as Array<{ text: string }>)[0].text) as { versionId: string };
  assert.ok(ownJson.versionId);
  const ownApprove = await api(reviewerCookie, `/api/reviews/${ownJson.versionId}/approve`, {
    method: "POST",
    body: "{}",
  });
  assert.equal(ownApprove.response.status, 403);
  assert.match(String(ownApprove.data.error), /cannot approve your own push/);

  const closed = await api(reviewerCookie, "/api/spaces", {
    method: "POST",
    body: JSON.stringify({ name: "Closed desk" }),
  });
  assert.equal(closed.response.status, 200);
  const outsiderTree = await api(editorCookie, `/api/spaces/${closed.data.id}/tree`);
  assert.equal(outsiderTree.response.status, 403);
  const editorSpaces = await api(editorCookie, "/api/spaces");
  assert.equal(
    editorSpaces.data.spaces.some((space: { id: string }) => space.id === closed.data.id),
    false,
  );

  const noCookie = await fetch(`${publicUrl}/api/spaces`);
  assert.equal(noCookie.status, 401);

  browser = await chromium.launch({
    executablePath: chromePath(),
    args: ["--no-sandbox"],
  });
  const page = await browser.newPage();
  await page.context().addCookies([
    {
      name: "pw_session",
      value: reviewerCookie.split("=")[1],
      url: publicUrl,
    },
  ]);
  await page.goto(`${publicUrl}/`);
  const pushedSpace = spaces.data.spaces[0].name as string;
  await page.getByLabel("Space").selectOption({ label: pushedSpace });
  await page.getByRole("button", { name: /API gateway incident runbook/ }).click();
  const frame = page.frameLocator("iframe");
  await frame.getByText("API gateway incident runbook").waitFor({ timeout: 15000 });

  const isolation = await page.evaluate(() => {
    const iframe = document.querySelector("iframe");
    return {
      sandbox: iframe?.getAttribute("sandbox") ?? null,
      contentDocument: iframe?.contentDocument ?? null,
    };
  });
  assert.equal(isolation.sandbox, "allow-scripts");
  assert.equal(isolation.contentDocument, null);

  const frameSrc = await page.locator("iframe").getAttribute("src");
  assert.ok(frameSrc);
  const anonymousFrame = await fetch(frameSrc);
  assert.equal(anonymousFrame.status, 403);
  const frameResponse = await fetch(frameSrc, { headers: { cookie: reviewerCookie } });
  assert.equal(frameResponse.status, 200);
  const csp = frameResponse.headers.get("content-security-policy") || "";
  assert.match(csp, /sandbox allow-scripts/);
  assert.match(csp, /connect-src 'none'/);
  assert.match(csp, /frame-ancestors /);
  assert.equal(frameResponse.headers.get("cache-control"), "no-store");
  assert.equal(frameResponse.headers.get("x-frame-options"), null);
  const editorFrame = await fetch(frameSrc, { headers: { cookie: editorCookie } });
  assert.equal(editorFrame.status, 403);

  const hostileBundle = `(function () {
    var report = { pwHostile: true, parentDom: false, cookie: "blocked", network: "blocked" };
    try { report.parentDom = Boolean(parent.document && parent.document.body); } catch (e) { report.parentDom = false; }
    try { report.cookie = document.cookie ? "open" : "empty"; } catch (e) { report.cookie = "blocked"; }
    var done = false;
    function finish() { if (done) return; done = true; parent.postMessage(report, "*"); }
    try {
      fetch("https://example.com/").then(function () { report.network = "open"; finish(); }).catch(function () { report.network = "blocked"; finish(); });
    } catch (e) {
      report.network = "blocked";
      finish();
    }
    setTimeout(finish, 1500);
  })();`;
  db.prepare(`UPDATE versions SET bundle = ? WHERE id = ?`).run(hostileBundle, pushedJson.versionId);

  await page.reload();
  await page.getByLabel("Space").selectOption({ label: pushedSpace });
  await page.getByRole("button", { name: /API gateway incident runbook/ }).click();
  const report = await page.evaluate(() => {
    return new Promise<{ pwHostile: boolean; parentDom: boolean; cookie: string; network: string }>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("hostile sandbox report timed out")), 8000);
      window.addEventListener("message", (event) => {
        const data = event.data as { pwHostile?: boolean };
        if (!data?.pwHostile) return;
        clearTimeout(timer);
        resolve(event.data as { pwHostile: boolean; parentDom: boolean; cookie: string; network: string });
      });
    });
  });
  assert.equal(report.parentDom, false);
  assert.equal(report.cookie, "blocked");
  assert.equal(report.network, "blocked");
});
