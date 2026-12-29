import { Worker } from "node:worker_threads";
import type { PageInput } from "./static.js";
import type { FullCheck } from "./check.js";
import { GUIDELINES_VERSION, type Violation } from "../shared/types.js";
import { ruleById } from "../guidelines/catalog.js";
import { MAX_MANIFEST_BYTES, MAX_SOURCE_BYTES } from "./lint.js";

const MAX_CONCURRENT = 2;
const MAX_QUEUE = 8;
const MAX_PER_OWNER = 2;
const TIMEOUT_MS = 8_000;

let active = 0;
const queue: Array<() => void> = [];
const ownerLoad = new Map<string, number>();

function budgetViolation(file: "page.tsx" | "manifest.json", message: string): Violation {
  const rule = ruleById("budget/source");
  return { ruleId: rule.id, severity: rule.severity, message, file, line: 1, column: 1, fixHint: rule.fixHint };
}

function oversizeResult(input: PageInput): FullCheck | null {
  const sourceBytes = Buffer.byteLength(input.source, "utf8");
  const manifestBytes = Buffer.byteLength(input.manifestText, "utf8");
  if (sourceBytes <= MAX_SOURCE_BYTES && manifestBytes <= MAX_MANIFEST_BYTES) return null;
  const violations: Violation[] = [];
  if (sourceBytes > MAX_SOURCE_BYTES) {
    violations.push(budgetViolation("page.tsx", "page.tsx exceeds the 48 KB budget."));
  }
  if (manifestBytes > MAX_MANIFEST_BYTES) {
    violations.push(budgetViolation("manifest.json", "manifest.json exceeds the 8 KB budget."));
  }
  return {
    ok: false,
    guidelinesVersion: GUIDELINES_VERSION,
    violations,
    bundleBytes: null,
    staticOnly: true,
    manifest: null,
    bundle: null,
  };
}

function acquire(): Promise<void> {
  if (active < MAX_CONCURRENT) {
    active += 1;
    return Promise.resolve();
  }
  if (queue.length >= MAX_QUEUE) {
    return Promise.reject(Object.assign(new Error("Check capacity reached"), { status: 503 }));
  }
  return new Promise((resolve) => {
    queue.push(() => {
      active += 1;
      resolve();
    });
  });
}

function release() {
  active = Math.max(0, active - 1);
  const next = queue.shift();
  if (next) next();
}

function workerUrl(): URL {
  const self = import.meta.url;
  return new URL(self.endsWith(".ts") ? "./check-worker.ts" : "./check-worker.js", self);
}

export async function checkPageIsolated(input: PageInput, projectRoot: string, ownerKey = "anon"): Promise<FullCheck> {
  const oversized = oversizeResult(input);
  if (oversized) return oversized;

  const load = ownerLoad.get(ownerKey) ?? 0;
  if (load >= MAX_PER_OWNER) {
    throw Object.assign(new Error("Check capacity reached for this token"), { status: 429 });
  }
  ownerLoad.set(ownerKey, load + 1);
  try {
    await acquire();
    try {
      return await runWorker(input, projectRoot);
    } finally {
      release();
    }
  } finally {
    const next = (ownerLoad.get(ownerKey) ?? 1) - 1;
    if (next <= 0) ownerLoad.delete(ownerKey);
    else ownerLoad.set(ownerKey, next);
  }
}

function runWorker(input: PageInput, projectRoot: string): Promise<FullCheck> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerUrl(), {
      workerData: { input, projectRoot },
      execArgv: process.execArgv,
      resourceLimits: { maxOldGenerationSizeMb: 256, maxYoungGenerationSizeMb: 64 },
    });
    const timer = setTimeout(() => {
      void worker.terminate();
      reject(Object.assign(new Error("Page check timed out"), { status: 503 }));
    }, TIMEOUT_MS);
    worker.on("message", (message: { ok: boolean; result?: FullCheck; error?: string }) => {
      clearTimeout(timer);
      void worker.terminate();
      if (message.ok && message.result) resolve(message.result);
      else reject(new Error(message.error || "Page check failed"));
    });
    worker.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    worker.on("exit", (code) => {
      if (code !== 0) {
        clearTimeout(timer);
        reject(new Error("Page check worker exited"));
      }
    });
  });
}
