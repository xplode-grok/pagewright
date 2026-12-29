import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

if (!existsSync("demo-dist/index.html")) {
  const result = spawnSync("npm", ["run", "build:demo"], { stdio: "inherit" });
  process.exit(result.status ?? 1);
}
