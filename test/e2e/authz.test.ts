import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { serve } from "@hono/node-server";
import { loadConfig } from "../../src/server/config.ts";
import { openDb, type Db } from "../../src/server/db.ts";
import { createApp } from "../../src/server/app.ts";
import { DASHBOARD_SOURCE, manifestFor } from "../../src/demo/samples.ts";
import { sha256 } from "../../src/server/crypto.ts";

const port = 8793;
const publicUrl = `http://127.0.0.1:${port}`;

async function login(subject: string): Promise<string> {
  const jar = new Map<string, string>();
  const store = (response: Response) => {
    for (const cookie of response.headers.getSetCookie?.() ?? []) {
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
  response = await fetch(authorize, { redirect: "manual" });
  const html = await response.text();
  const fields = Object.fromEntries([...html.matchAll(/name="([^"]+)" value="([^"]*)"/g)].map((match) => [match[1], match[2]]));
  response = await fetch(`${publicUrl}/dev-oidc/authorize`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...fields, subject }),
  });
  store(response);
  const callback = response.headers.get("location");
  assert.ok(callback);
  response = await fetch(callback, { redirect: "manual", headers: { cookie: header() } });
  store(response);
  const session = jar.get("pw_session");
  assert.ok(session);
  return `pw_session=${session}`;
}

async function csrf(cookie: string): Promise<string> {
  const me = await fetch(`${publicUrl}/api/me`, { headers: { cookie } });
  return ((await me.json()) as { csrf: string }).csrf;
}

test("authz, CSRF, tokens, OIDC failures, and stale approvals", { timeout: 60_000 }, async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), "pagewright-authz-"));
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
  t.after(async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  for (let i = 0; i < 20; i++) {
    try {
      if ((await fetch(`${publicUrl}/health`)).ok) break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  const editorCookie = await login("editor");
  const reviewerCookie = await login("reviewer");
  const editorCsrf = await csrf(editorCookie);
  const reviewerCsrf = await csrf(reviewerCookie);

  const noCsrf = await fetch(`${publicUrl}/api/tokens`, {
    method: "POST",
    headers: { cookie: editorCookie, "content-type": "application/json" },
    body: JSON.stringify({ spaceId: "missing", name: "x" }),
  });
  assert.equal(noCsrf.status, 403);

  const badRedirect = await fetch(
    `${publicUrl}/dev-oidc/authorize?client_id=pagewright-dev&response_type=code&redirect_uri=${encodeURIComponent("https://evil.example/cb")}&code_challenge=abc&code_challenge_method=S256`,
  );
  assert.equal(badRedirect.status, 400);

  const badState = await fetch(`${publicUrl}/auth/callback?code=nope&state=missing`, { redirect: "manual" });
  assert.equal(badState.status, 400);

  const spaces = await fetch(`${publicUrl}/api/spaces`, { headers: { cookie: editorCookie } });
  const spaceId = ((await spaces.json()) as { spaces: Array<{ id: string }> }).spaces[0].id;

  const minted = await fetch(`${publicUrl}/api/tokens`, {
    method: "POST",
    headers: { cookie: editorCookie, "content-type": "application/json", "x-csrf-token": editorCsrf },
    body: JSON.stringify({ spaceId, name: "scope", days: 1 }),
  });
  const tokenBody = (await minted.json()) as { token: string; id: string };
  assert.equal(minted.status, 200);

  db.prepare(`UPDATE mcp_tokens SET expires_at = ? WHERE id = ?`).run(Date.now() - 1000, tokenBody.id);
  const expired = await fetch(`${publicUrl}/mcp`, {
    method: "POST",
    headers: { authorization: `Bearer ${tokenBody.token}`, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  assert.equal(expired.status, 401);

  const minted2 = await fetch(`${publicUrl}/api/tokens`, {
    method: "POST",
    headers: { cookie: editorCookie, "content-type": "application/json", "x-csrf-token": editorCsrf },
    body: JSON.stringify({ spaceId, name: "revoke", days: 1 }),
  });
  const token2 = (await minted2.json()) as { token: string; id: string };
  await fetch(`${publicUrl}/api/tokens/${token2.id}/revoke`, {
    method: "POST",
    headers: { cookie: editorCookie, "content-type": "application/json", "x-csrf-token": editorCsrf },
    body: "{}",
  });
  const revoked = await fetch(`${publicUrl}/mcp`, {
    method: "POST",
    headers: { authorization: `Bearer ${token2.token}`, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  assert.equal(revoked.status, 401);

  const minted3 = await fetch(`${publicUrl}/api/tokens`, {
    method: "POST",
    headers: { cookie: editorCookie, "content-type": "application/json", "x-csrf-token": editorCsrf },
    body: JSON.stringify({ spaceId, name: "push", days: 1 }),
  });
  const token3 = ((await minted3.json()) as { token: string }).token;

  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
  const client = new Client({ name: "authz", version: "0.1.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${publicUrl}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token3}` } },
    }),
  );
  t.after(() => client.close().catch(() => undefined));

  const pushed = await client.callTool({
    name: "push_page",
    arguments: { source: DASHBOARD_SOURCE, manifest: manifestFor("Service health", []), slug: "service-health" },
  });
  const versionId = JSON.parse((pushed.content as Array<{ text: string }>)[0].text).versionId as string;

  const editorApprove = await fetch(`${publicUrl}/api/reviews/${versionId}/approve`, {
    method: "POST",
    headers: { cookie: editorCookie, "content-type": "application/json", "x-csrf-token": editorCsrf },
    body: "{}",
  });
  assert.equal(editorApprove.status, 403);

  const first = fetch(`${publicUrl}/api/reviews/${versionId}/approve`, {
    method: "POST",
    headers: { cookie: reviewerCookie, "content-type": "application/json", "x-csrf-token": reviewerCsrf },
    body: "{}",
  });
  const second = fetch(`${publicUrl}/api/reviews/${versionId}/approve`, {
    method: "POST",
    headers: { cookie: reviewerCookie, "content-type": "application/json", "x-csrf-token": reviewerCsrf },
    body: "{}",
  });
  const results = await Promise.all([first, second]);
  const statuses = results.map((item) => item.status).sort();
  assert.deepEqual(statuses, [200, 409]);

  const stale = await fetch(`${publicUrl}/api/reviews/${versionId}/approve`, {
    method: "POST",
    headers: { cookie: reviewerCookie, "content-type": "application/json", "x-csrf-token": reviewerCsrf },
    body: "{}",
  });
  assert.equal(stale.status, 409);

  const loginStart = await fetch(`${publicUrl}/auth/login`, { redirect: "manual" });
  const authorize = loginStart.headers.get("location");
  await loginStart.arrayBuffer();
  assert.ok(authorize);
  const state = new URL(authorize).searchParams.get("state");
  assert.ok(state);
  const unbound = await fetch(`${publicUrl}/auth/callback?code=nope&state=${encodeURIComponent(state)}`, { redirect: "manual" });
  assert.equal(unbound.status, 400);
  const rebound = await fetch(`${publicUrl}/auth/callback?code=nope&state=${encodeURIComponent(state)}`, {
    redirect: "manual",
    headers: { cookie: "pw_login=wrong-browser" },
  });
  assert.equal(rebound.status, 400);

  const unknownSandbox = await fetch(`${publicUrl}/sandbox/not-a-frame`);
  assert.equal(unknownSandbox.status, 404);
  assert.equal(unknownSandbox.headers.get("x-frame-options"), "DENY");
  assert.match(unknownSandbox.headers.get("content-security-policy") || "", /default-src 'self'/);

  const badRole = await fetch(`${publicUrl}/api/spaces/${spaceId}/members`, {
    method: "POST",
    headers: { cookie: reviewerCookie, "content-type": "application/json", "x-csrf-token": reviewerCsrf },
    body: JSON.stringify({ userId: "usr_missing", role: "superuser" }),
  });
  assert.equal(badRole.status, 400);

  const healthStarted = Date.now();
  const oversize = client.callTool({
    name: "validate_page",
    arguments: { source: `export default function TooBig(){return null}\n${"x".repeat(60_000)}`, manifest: manifestFor("Too big", []) },
  });
  const health = await fetch(`${publicUrl}/health`);
  assert.equal(health.ok, true);
  assert.ok(Date.now() - healthStarted < 1_000);
  const oversizeResult = await oversize;
  assert.match(JSON.stringify(oversizeResult), /budget\/source/);

  const huge = await fetch(`${publicUrl}/api/spaces`, {
    method: "POST",
    headers: {
      cookie: reviewerCookie,
      "content-type": "application/json",
      "x-csrf-token": reviewerCsrf,
      connection: "close",
    },
    body: JSON.stringify({ name: "x".repeat(300_000) }),
  });
  assert.equal(huge.status, 413);
  await huge.arrayBuffer().catch(() => undefined);

  const mcpHuge = await fetch(`${publicUrl}/mcp`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token3}`,
      "content-type": "application/json",
      connection: "close",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "validate_page", arguments: { source: "x".repeat(200_000), manifest: "{}" } } }),
  });
  assert.equal(mcpHuge.status, 413);
  await mcpHuge.arrayBuffer().catch(() => undefined);

  const chunked = await fetch(`${publicUrl}/api/spaces`, {
    method: "POST",
    headers: {
      cookie: reviewerCookie,
      "content-type": "application/json",
      "x-csrf-token": reviewerCsrf,
      connection: "close",
    },
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(JSON.stringify({ name: "y".repeat(300_000) })));
        controller.close();
      },
    }),
    duplex: "half",
  } as RequestInit);
  assert.equal(chunked.status, 413);

  void sha256;
});

test("approving a stale parent is refused and the live page stays put", { timeout: 60_000 }, async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), "pagewright-stale-"));
  process.env.PAGEWRIGHT_DEV_OIDC = "1";
  process.env.PAGEWRIGHT_PUBLIC_URL = "http://127.0.0.1:8794";
  process.env.PAGEWRIGHT_DATA_DIR = dataDir;
  process.env.PAGEWRIGHT_SECRET = "test-secret-test-secret-test-secret";
  process.env.PORT = "8794";
  process.env.NODE_ENV = "test";

  const config = loadConfig();
  const db: Db = openDb(config.dataDir);
  const app = await createApp(config, db);
  const server = serve({ fetch: app.fetch, port: 8794, hostname: "127.0.0.1" });
  t.after(async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  for (let i = 0; i < 20; i++) {
    try {
      if ((await fetch("http://127.0.0.1:8794/health")).ok) break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  async function loginLocal(subject: string): Promise<string> {
    const jar = new Map<string, string>();
    const store = (response: Response) => {
      for (const cookie of response.headers.getSetCookie?.() ?? []) {
        const [pair] = cookie.split(";");
        const idx = pair.indexOf("=");
        jar.set(pair.slice(0, idx), pair.slice(idx + 1));
      }
    };
    const header = () => [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    let response = await fetch("http://127.0.0.1:8794/auth/login", { redirect: "manual" });
    store(response);
    const authorize = response.headers.get("location");
    assert.ok(authorize);
    response = await fetch(authorize, { redirect: "manual" });
    const html = await response.text();
    const fields = Object.fromEntries([...html.matchAll(/name="([^"]+)" value="([^"]*)"/g)].map((match) => [match[1], match[2]]));
    response = await fetch("http://127.0.0.1:8794/dev-oidc/authorize", {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ...fields, subject }),
    });
    store(response);
    const callback = response.headers.get("location");
    assert.ok(callback);
    response = await fetch(callback, { redirect: "manual", headers: { cookie: header() } });
    store(response);
    return `pw_session=${jar.get("pw_session")}`;
  }

  const editorCookie = await loginLocal("editor");
  const reviewerCookie = await loginLocal("reviewer");
  const editorMe = await fetch("http://127.0.0.1:8794/api/me", { headers: { cookie: editorCookie } });
  const reviewerMe = await fetch("http://127.0.0.1:8794/api/me", { headers: { cookie: reviewerCookie } });
  const editorCsrf = ((await editorMe.json()) as { csrf: string }).csrf;
  const reviewerCsrf = ((await reviewerMe.json()) as { csrf: string }).csrf;
  const spaces = await fetch("http://127.0.0.1:8794/api/spaces", { headers: { cookie: editorCookie } });
  const spaceId = ((await spaces.json()) as { spaces: Array<{ id: string }> }).spaces[0].id;
  const minted = await fetch("http://127.0.0.1:8794/api/tokens", {
    method: "POST",
    headers: { cookie: editorCookie, "content-type": "application/json", "x-csrf-token": editorCsrf },
    body: JSON.stringify({ spaceId, name: "stale", days: 1 }),
  });
  const token = ((await minted.json()) as { token: string }).token;
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
  const client = new Client({ name: "stale", version: "0.1.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://127.0.0.1:8794/mcp"), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  );
  t.after(() => client.close().catch(() => undefined));

  const first = await client.callTool({
    name: "push_page",
    arguments: { source: DASHBOARD_SOURCE, manifest: manifestFor("Service health", []), slug: "stale-health" },
  });
  const firstJson = JSON.parse((first.content as Array<{ text: string }>)[0].text) as { pageId: string; versionId: string };
  const approveFirst = await fetch(`http://127.0.0.1:8794/api/reviews/${firstJson.versionId}/approve`, {
    method: "POST",
    headers: { cookie: reviewerCookie, "content-type": "application/json", "x-csrf-token": reviewerCsrf },
    body: "{}",
  });
  assert.equal(approveFirst.status, 200);

  const second = await client.callTool({
    name: "push_page",
    arguments: {
      source: DASHBOARD_SOURCE.replace("Live board for the current on-call shift.", "Updated board."),
      manifest: manifestFor("Service health", [], firstJson.versionId),
      pageId: firstJson.pageId,
    },
  });
  const secondJson = JSON.parse((second.content as Array<{ text: string }>)[0].text) as { versionId: string };
  const third = await client.callTool({
    name: "push_page",
    arguments: {
      source: DASHBOARD_SOURCE.replace("Live board for the current on-call shift.", "Another board."),
      manifest: manifestFor("Service health", [], firstJson.versionId),
      pageId: firstJson.pageId,
    },
  });
  const thirdJson = JSON.parse((third.content as Array<{ text: string }>)[0].text) as { versionId: string };

  const approveSecond = await fetch(`http://127.0.0.1:8794/api/reviews/${secondJson.versionId}/approve`, {
    method: "POST",
    headers: { cookie: reviewerCookie, "content-type": "application/json", "x-csrf-token": reviewerCsrf },
    body: "{}",
  });
  assert.equal(approveSecond.status, 200);

  const reviewThird = await fetch(`http://127.0.0.1:8794/api/reviews/${thirdJson.versionId}`, {
    headers: { cookie: reviewerCookie },
  });
  const reviewBody = (await reviewThird.json()) as { version: { stale: boolean; previousSource: string } };
  assert.equal(reviewBody.version.stale, true);
  assert.match(reviewBody.version.previousSource, /Updated board/);

  const approveThird = await fetch(`http://127.0.0.1:8794/api/reviews/${thirdJson.versionId}/approve`, {
    method: "POST",
    headers: { cookie: reviewerCookie, "content-type": "application/json", "x-csrf-token": reviewerCsrf },
    body: "{}",
  });
  assert.equal(approveThird.status, 409);
  const page = await fetch(`http://127.0.0.1:8794/api/pages/${firstJson.pageId}`, { headers: { cookie: reviewerCookie } });
  const pageBody = (await page.json()) as { page: { currentVersionId: string } };
  assert.equal(pageBody.page.currentVersionId, secondJson.versionId);
});
