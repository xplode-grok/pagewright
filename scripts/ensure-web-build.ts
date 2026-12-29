import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

if (!existsSync("web-dist/index.html")) {
  const result = spawnSync("npm", ["run", "build"], { stdio: "inherit" });
  process.exit(result.status ?? 1);
}
