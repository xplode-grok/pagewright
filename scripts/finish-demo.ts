import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { BUILTIN_SANDBOX } from "../src/demo/generated-sandbox.ts";

const root = process.cwd();
const out = path.join(root, "demo-dist");
writeFileSync(path.join(out, ".nojekyll"), "");

mkdirSync(path.join(out, "fonts"), { recursive: true });
copyFileSync(path.join(root, "src/assets/fonts/LICENSE.txt"), path.join(out, "fonts", "LICENSE.txt"));
for (const name of readdirSync(path.join(root, "src/assets/fonts"))) {
  if (name.endsWith(".woff2")) copyFileSync(path.join(root, "src/assets/fonts", name), path.join(out, "fonts", name));
}

const docsOut = path.join(out, "docs");
mkdirSync(docsOut, { recursive: true });
const docsCss = `${readFileSync(path.join(root, "src/guidelines/tokens.css"), "utf8").replaceAll("../assets/fonts/", "../fonts/")}
${readFileSync(path.join(root, "src/demo/docs.css"), "utf8")}`;
writeFileSync(path.join(out, "assets", "docs.css"), docsCss);

for (const name of readdirSync(path.join(root, "docs"))) {
  if (!name.endsWith(".md")) continue;
  const md = readFileSync(path.join(root, "docs", name), "utf8");
  const title = name.replace(/\.md$/, "");
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>">
<title>${escapeHtml(title)} · Pagewright</title>
<link rel="stylesheet" href="../assets/docs.css">
</head>
<body>
<main class="demo-docs glass">
<p class="docs-nav"><a href="../">Back to the demo</a> · <a href="./index.html">Docs home</a></p>
${renderMarkdown(md)}
</main>
</body>
</html>`;
  writeFileSync(path.join(docsOut, `${title}.html`), html);
}

const scriptHashes = new Set<string>();
const styleHashes = new Set<string>();
for (const html of Object.values(BUILTIN_SANDBOX)) {
  for (const match of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    scriptHashes.add(`'sha256-${sha256(match[1])}'`);
  }
  for (const match of html.matchAll(/<style>([\s\S]*?)<\/style>/g)) {
    styleHashes.add(`'sha256-${sha256(match[1])}'`);
  }
}

const indexPath = path.join(out, "index.html");
let index = readFileSync(indexPath, "utf8");
const csp = [
  "default-src 'none'",
  `script-src 'self' ${[...scriptHashes].join(" ")}`,
  `style-src 'self' ${[...styleHashes].join(" ")}`,
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'self'",
  "worker-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");
index = index.replace(/content="default-src 'none';[^"]*"/, `content="${csp}"`);
writeFileSync(indexPath, index);
writeFileSync(path.join(out, "sandbox-docs.json"), JSON.stringify(BUILTIN_SANDBOX));

console.log("Demo site finished with .nojekyll, docs, and srcdoc sandbox documents");

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("base64");
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function renderMarkdown(md: string): string {
  const lines = md.replaceAll("\r\n", "\n").split("\n");
  const out: string[] = [];
  let inCode = false;
  let code: string[] = [];
  let inList = false;
  let inOrdered = false;
  let inTable = false;
  const closeList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
    if (inOrdered) {
      out.push("</ol>");
      inOrdered = false;
    }
    if (inTable) {
      out.push("</tbody></table>");
      inTable = false;
    }
  };
  for (const line of lines) {
    if (line.startsWith("```")) {
      if (inCode) {
        out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
        code = [];
        inCode = false;
      } else {
        closeList();
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      code.push(line);
      continue;
    }
    if (!line.trim()) {
      closeList();
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      closeList();
      const level = heading[1].length;
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    if (line.startsWith("- ")) {
      if (inOrdered || inTable) closeList();
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inline(line.slice(2))}</li>`);
      continue;
    }
    const ordered = /^\d+\.\s+(.*)$/.exec(line);
    if (ordered) {
      if (inList || inTable) closeList();
      if (!inOrdered) {
        out.push("<ol>");
        inOrdered = true;
      }
      out.push(`<li>${inline(ordered[1])}</li>`);
      continue;
    }
    if (line.startsWith("|")) {
      if (inList || inOrdered) closeList();
      if (/^\|\s*-+/.test(line)) continue;
      const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
      if (!inTable) {
        out.push("<table><thead><tr>" + cells.map((cell) => `<th>${inline(cell)}</th>`).join("") + "</tr></thead><tbody>");
        inTable = true;
      } else {
        out.push("<tr>" + cells.map((cell) => `<td>${inline(cell)}</td>`).join("") + "</tr>");
      }
      continue;
    }
    closeList();
    out.push(`<p>${inline(line)}</p>`);
  }
  closeList();
  return out.join("\n");
}

function inline(value: string): string {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
}
