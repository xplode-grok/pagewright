import { parentPort, workerData } from "node:worker_threads";
import { checkPage, type FullCheck } from "./check.js";
import type { PageInput } from "./static.js";

const input = workerData as { input: PageInput; projectRoot: string };

checkPage(input.input, input.projectRoot)
  .then((result: FullCheck) => {
    parentPort?.postMessage({ ok: true, result });
  })
  .catch((error: unknown) => {
    parentPort?.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : "Check failed",
    });
  });
