import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(scriptDir, "..");
const root = path.resolve(frontendDir, "..");
const outputDir = path.join(root, "docs", "screenshots");

async function available(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

function start(command, args, cwd) {
  const child = spawn(command, args, {
    cwd,
    stdio: "ignore",
    windowsHide: true,
    shell: process.platform === "win32"
  });
  child.unref();
  return child;
}

async function waitFor(url, timeout = 45000) {
  const startTime = Date.now();
  while (Date.now() - startTime < timeout) {
    if (await available(url)) return;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error(`Server did not become ready: ${url}`);
}

await mkdir(outputDir, { recursive: true });

if (!(await available("http://127.0.0.1:8000/openapi.json"))) {
  console.log("Starting backend...");
  start("python", [
    "-m", "uvicorn", "main:app",
    "--host", "127.0.0.1", "--port", "8000"
  ], path.join(root, "backend"));
}

await waitFor("http://127.0.0.1:8000/openapi.json");

if (!(await available("http://127.0.0.1:5174"))) {
  console.log("Starting frontend...");
  start("npm", [
    "run", "dev", "--",
    "--host", "127.0.0.1",
    "--port", "5174",
    "--strictPort"
  ], frontendDir);
}

await waitFor("http://127.0.0.1:5174");

const pages = [
  ["01-landing", "/"],
  ["02-overview", "/overview"],
  ["03-run-agent", "/run-agent"],
  ["04-campaign-analysis", "/campaigns"],
  ["05-budget-allocation", "/allocations"],
  ["06-ab-testing", "/experiments"],
  ["07-creative-analysis", "/creatives"],
  ["08-evidence-viewer", "/evidence"],
  ["09-evaluation", "/evaluation"],
  ["10-run-history", "/history"],
  ["11-settings", "/settings"]
];

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1
});

const gallery = [
  "# Orchestrate — Platform Screenshots",
  "",
  "Actual screenshots captured from the running application.",
  ""
];

try {
  for (const [name, route] of pages) {
    console.log(`Capturing ${route}`);

    await page.goto(`http://127.0.0.1:5174${route}`, {
      waitUntil: "domcontentloaded",
      timeout: 45000
    });

    await page.locator("body").waitFor();
    await page.waitForTimeout(1200);

    // Scroll through the page to load any deferred content.
    const height = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < height; y += 700) {
      await page.evaluate(value => window.scrollTo(0, value), y);
      await page.waitForTimeout(100);
    }

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);

    const filename = `${name}.png`;
    await page.screenshot({
      path: path.join(outputDir, filename),
      fullPage: true,
      animations: "disabled"
    });

    const title = await page.title();
    gallery.push(`## ${name.replace(/^\d+-/, "").replaceAll("-", " ")}`);
    gallery.push("");
    gallery.push(`![${name}](${filename})`);
    gallery.push("");
    console.log(`Saved ${filename} (${title})`);
  }
} finally {
  await browser.close();
}

await writeFile(
  path.join(root, "docs", "SCREENSHOTS.md"),
  gallery.join("\n"),
  "utf8"
);

console.log(`\nCaptured ${pages.length} actual application pages.`);
console.log(`Gallery: ${outputDir}`);
