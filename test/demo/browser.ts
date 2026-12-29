import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve("demo-dist");
const port = 8792;
const shotDir = path.resolve("test-results");

function chromePath(): string | undefined {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  if (existsSync("/usr/bin/google-chrome")) return "/usr/bin/google-chrome";
  return undefined;
}

function contentType(file: string): string {
  if (file.endsWith(".html")) return "text/html; charset=utf-8";
  if (file.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (file.endsWith(".css")) return "text/css; charset=utf-8";
  if (file.endsWith(".woff2")) return "font/woff2";
  if (file.endsWith(".txt")) return "text/plain; charset=utf-8";
  if (file.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}

const server = createServer((req, res) => {
  const url = new URL(req.url || "/", `http://127.0.0.1:${port}`);
  if (!url.pathname.startsWith("/pagewright")) {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  let rel = url.pathname.slice("/pagewright".length) || "/";
  if (rel === "/") rel = "/index.html";
  const file = path.resolve(root, `.${rel}`);
  if (!file.startsWith(root) || !existsSync(file)) {
    res.writeHead(404);
    res.end("missing");
    return;
  }
  res.writeHead(200, { "content-type": contentType(file) });
  res.end(readFileSync(file));
});

await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--no-sandbox"],
});

mkdirSync(shotDir, { recursive: true });
const errors: string[] = [];

function watch(page: import("playwright").Page, label: string) {
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`${label}: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`${label}: ${err.message}`));
}

async function visit(width: number, height: number, shot: string) {
  const page = await browser.newPage({ viewport: { width, height } });
  watch(page, String(width));
  await page.goto(`http://127.0.0.1:${port}/pagewright/`, { waitUntil: "networkidle", timeout: 20000 });
  await page.getByRole("button", { name: "Enter as Maya Chen" }).click();
  await page.getByRole("button", { name: /API gateway incident runbook/ }).click();
  const frame = page.frameLocator("iframe");
  await frame.getByText("API gateway incident runbook").waitFor({ timeout: 15000 });
  await page.getByRole("button", { name: /On-call handoff/ }).click();
  await page.frameLocator("iframe").getByText("On-call handoff").waitFor({ timeout: 15000 });
  await page.getByRole("button", { name: /API gateway incident runbook/ }).click();
  await page.frameLocator("iframe").getByText("API gateway incident runbook").waitFor({ timeout: 15000 });
  const sandbox = await page.locator("iframe").getAttribute("sandbox");
  if (sandbox !== "allow-scripts") throw new Error("iframe sandbox is not allow-scripts");
  const src = await page.locator("iframe").getAttribute("src");
  if (src) throw new Error("demo iframe should use srcdoc, not a standalone URL");
  await page.screenshot({ path: shot });
  await page.close();
}

try {
  await visit(1280, 800, path.join(shotDir, "demo_desktop_runbook.png"));
  await visit(390, 844, path.join(shotDir, "demo_mobile_runbook.png"));

  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, "review");
  await page.goto(`http://127.0.0.1:${port}/pagewright/`, { waitUntil: "networkidle", timeout: 20000 });
  await page.getByRole("button", { name: "Enter as Maya Chen" }).click();
  await page.getByRole("button", { name: "Simulate failing push" }).click();
  await page.getByText("security/forbidden-api").waitFor({ timeout: 10000 });
  await page.getByRole("button", { name: "Simulate passing push" }).click();
  await page.getByText("Passing push queued").waitFor({ timeout: 10000 });
  await page.getByLabel("Demo persona").selectOption("reviewer");
  await page.getByRole("button", { name: "Review" }).first().click();
  await page.getByRole("button", { name: "Open review", exact: true }).click();
  await page.frameLocator("iframe").getByText("Public status note").waitFor({ timeout: 15000 });
  const capabilityBox = page.getByLabel("I reviewed the new capabilities");
  if (await capabilityBox.isChecked()) throw new Error("approval checkbox must start unchecked");
  await page.screenshot({ path: path.join(shotDir, "demo_desktop_review.png") });
  await capabilityBox.check();
  await page.getByRole("button", { name: "Approve" }).click();
  await page.getByText("Nothing waiting.").waitFor({ timeout: 10000 });
  await page.getByRole("button", { name: /Public status note/ }).waitFor({ timeout: 10000 });
  await page.close();

  const docs = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(docs, "docs");
  await docs.goto(`http://127.0.0.1:${port}/pagewright/docs/index.html`, { waitUntil: "networkidle", timeout: 20000 });
  await docs.getByRole("heading", { name: "Pagewright" }).waitFor({ timeout: 10000 });
  await docs.screenshot({ path: path.join(shotDir, "demo_desktop_docs.png") });
  await docs.close();

  const missing = await fetch(`http://127.0.0.1:${port}/pagewright/sandbox/runbook.html`);
  if (missing.status !== 404) throw new Error("standalone sandbox files must not be published");
} finally {
  await browser.close();
  server.close();
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("Demo browser checks passed");
