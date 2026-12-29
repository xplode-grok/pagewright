import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("web-dist/fonts", { recursive: true });
copyFileSync("src/assets/fonts/LICENSE.txt", "web-dist/fonts/LICENSE.txt");
