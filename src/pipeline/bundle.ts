import path from "node:path";
import * as esbuild from "esbuild";
import { ruleById } from "../guidelines/catalog.js";
import type { Violation } from "../shared/types.js";

export async function bundlePage(
  sourceText: string,
  projectRoot: string,
): Promise<{ bundle: string | null; violations: Violation[] }> {
  const rule = ruleById("budget/bundle");
  try {
    const result = await esbuild.build({
      stdin: {
        contents: `import App from "./page.tsx";\nimport { mountPage } from "./boot.tsx";\nmountPage(App);\n`,
        resolveDir: projectRoot,
        sourcefile: "entry.tsx",
        loader: "tsx",
      },
      bundle: true,
      write: false,
      format: "iife",
      platform: "browser",
      target: "es2022",
      jsx: "automatic",
      minify: true,
      define: { "process.env.NODE_ENV": '"production"' },
      logLevel: "silent",
      absWorkingDir: projectRoot,
      nodePaths: [],
      plugins: [
        {
          name: "pagewright-allowlist",
          setup(build) {
            build.onResolve({ filter: /^\.\/page\.tsx$/ }, () => ({ path: "page.tsx", namespace: "page" }));
            build.onLoad({ filter: /.*/, namespace: "page" }, () => ({ contents: sourceText, loader: "tsx", resolveDir: projectRoot }));
            build.onResolve({ filter: /^\.\/boot\.tsx$/ }, () => ({
              path: path.join(projectRoot, "src/sdk/boot.tsx"),
            }));
            build.onResolve({ filter: /^@pagewright\/sdk$/ }, () => ({
              path: path.join(projectRoot, "src/sdk/index.tsx"),
            }));
            build.onResolve({ filter: /^@pagewright\/sdk$/ }, () => ({
              path: path.join(projectRoot, "src/sdk/index.tsx"),
            }));
            build.onResolve({ filter: /.*/, namespace: "page" }, (args) => {
              if (args.path === "react" || args.path === "react/jsx-runtime" || args.path === "@pagewright/sdk") return undefined;
              return { errors: [{ text: `Import "${args.path}" is not allowed.` }] };
            });
          },
        },
      ],
    });
    const bundle = result.outputFiles?.[0]?.text ?? "";
    if (Buffer.byteLength(bundle, "utf8") > 750_000) {
      return {
        bundle: null,
        violations: [
          {
            ruleId: rule.id,
            severity: rule.severity,
            message: "Built bundle exceeds the 750 KB budget.",
            file: "page.tsx",
            line: 1,
            column: 1,
            fixHint: rule.fixHint,
          },
        ],
      };
    }
    return { bundle, violations: [] };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bundle failed.";
    return {
      bundle: null,
      violations: [
        {
          ruleId: "syntax/parse",
          severity: "error",
          message,
          file: "page.tsx",
          line: 1,
          column: 1,
          fixHint: ruleById("syntax/parse").fixHint,
        },
      ],
    };
  }
}
