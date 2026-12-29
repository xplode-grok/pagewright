import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SANDBOX_BOOT } from "../../src/server/sandbox.ts";

test("bridge protocol uses a parent handshake and a transferred port", () => {
  assert.match(SANDBOX_BOOT, /pw-sandbox-boot/);
  assert.match(SANDBOX_BOOT, /pw-bridge/);
  assert.match(SANDBOX_BOOT, /event.source!==window.parent/);
  const host = readFileSync("src/web/SandboxFrame.tsx", "utf8");
  assert.match(host, /pw-sandbox-boot/);
  assert.match(host, /MessageChannel/);
  assert.match(host, /kv\.get/);
  assert.match(host, /nav\.external/);
  assert.match(host, /bootCount/);
  assert.match(host, /allowExternal/);
  const bridge = readFileSync("src/sdk/bridge.ts", "utf8");
  assert.match(bridge, /attachBridgePort/);
  assert.match(bridge, /bridgeCall/);
});
