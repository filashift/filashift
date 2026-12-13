// Run after npm run build. Raw JSON test-data links must open in a dialog (components/json-link.tsx), never replace
// the page: in a home-screen web app there is no back button. Links use root paths so they work under /es, /de, /fr.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { preview } from "vite";

const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.tsx$/.test(f) && files.push(p); } })("client/src");
let seen = 0;
for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/<(a|JsonLink)\s[^>]*href=["{][^>]*\.(json|txt)[`"][^>]*>/g)) {
  seen++;
  assert.equal(m[1], "JsonLink", `${f}: raw JSON/text link must use JsonLink: ${m[0]}`);
  assert.match(m[0], /href=("\/|\{`\$\{assetRoot\})/, `${f}: JSON link must use a root path: ${m[0]}`);
}
assert(seen >= 6, `expected at least 6 JSON links, found ${seen}`);
console.log(`PASS json links in source: ${seen} use JsonLink with root paths`);

const server = await preview({ configFile: false, build: { outDir: "dist/public" }, preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({ executablePath: process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome` });
try {
  for (const [prefix, width] of [["", 1280], ["/de", 390], ["/es", 390]]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => { window.__PRERENDER = true; });
    const page = await ctx.newPage();
    let popups = 0; ctx.on("page", () => popups++);
    const url = `http://127.0.0.1:${server.httpServer.address().port}${prefix}/tested`;
    await page.goto(url);
    for (const [id, key] of [["link-tested-json", '"printers"'], ["link-index-json", '"id"']]) {
      await page.getByTestId(id).click();
      const pre = page.getByTestId("text-json");
      await pre.waitFor();
      await assert.doesNotReject(pre.filter({ hasText: key }).waitFor({ timeout: 10000 }), `${id} shows the data`);
      assert.equal(page.url(), url, "page stays");
      const box = await page.getByTestId("dialog-json").boundingBox();
      assert(box && box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 800, "dialog fits the screen");
      assert(await page.getByTestId("link-json-download").isVisible());
      await page.getByTestId("button-json-close").click();
      await page.getByTestId("dialog-json").waitFor({ state: "detached" });
    }
    // the converter's Slicer-tested panel (where David found it)
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}${prefix}/?printer=flashforge-creator-5-pro`);
    const note = page.getByTestId("text-tested-note");
    await note.waitFor();
    await note.locator("summary").click();
    const link = note.locator('a[href="/profiles/tested.json"]');
    await link.click();
    await page.getByTestId("text-json").filter({ hasText: '"slicers"' }).waitFor({ timeout: 10000 });
    if (width < 500) await page.waitForTimeout(600), await page.screenshot({ path: `/tmp/json-dialog${prefix.replace("/", "-")}.png` });
    await page.getByTestId("button-json-close").click();
    await page.getByTestId("dialog-json").waitFor({ state: "detached" });
    assert(await note.isVisible(), "converter still showing after close");
    assert.equal(popups, 0, "no new tab or window");
    console.log(`PASS ${prefix || "/en"} ${width}px: test data opens in a dialog, page stays, close returns`);
    await ctx.close();
  }
} finally { await browser.close(); await server.close(); }

// Every prerendered page at phone width: external links open in a new tab, same-origin links go to a real page,
// a download, or a JsonLink dialog; nothing strands a home-screen web app without a way back.
{
  const ROOT = "dist/public";
  const routes = [];
  (function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (f !== "assets") walk(p); } else if (f === "index.html") routes.push("/" + d.slice(ROOT.length + 1)); } })(ROOT);
  const isRoute = (path) => { const p = join(ROOT, decodeURIComponent(path)); try { return statSync(p).isDirectory() ? existsSync(join(p, "index.html")) : statSync(p).isFile(); } catch { return false; } };
  const server = await preview({ configFile: false, build: { outDir: ROOT }, preview: { host: "127.0.0.1", port: 0 } });
  const browser = await chromium.launch({ executablePath: process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome` });
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  const bad = new Set(); let links = 0;
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => { window.__PRERENDER = true; });
    await ctx.route("**/data/config.json", (r) => r.fulfill({ json: { amazonTag: "filashift-20" } }));
    for (const route of routes.sort()) {
      const page = await ctx.newPage();
      await page.goto(origin + route, { waitUntil: "networkidle" });
      await page.waitForTimeout(200);
      const found = await page.evaluate(() => ({
        header: !!document.querySelector("header a[href]"),
        home: [...document.querySelectorAll("header a[href]")].some((a) => /^\/((es|de|fr)\/?)?$/.test(new URL(a.href).pathname)),
        links: [...document.querySelectorAll("a[href]")].map((a) => ({ href: a.href, target: a.target, rel: a.rel, download: a.hasAttribute("download"), file: a.hasAttribute("data-file-link") })),
      }));
      if (!found.header) bad.add(`${route}: no site header (no way back)`);
      if (!found.home) bad.add(`${route}: no link back to the main page in the site header`);
      for (const l of found.links) {
        links++;
        const u = new URL(l.href);
        if (u.protocol === "mailto:" || u.protocol === "blob:") continue;
        if (u.origin !== origin) {
          if (u.protocol !== "https:" && u.protocol !== "http:") { bad.add(`${route}: unexpected link ${l.href}`); continue; }
          if (l.target !== "_blank" || !/noopener|noreferrer/.test(l.rel)) bad.add(`${route}: external link opens in the same tab or without noopener: ${l.href}`);
          continue;
        }
        if (l.file) continue;
        if (l.target === "_blank") bad.add(`${route}: same-origin link opens a new tab: ${u.pathname}`);
        if (/\.[a-z0-9]+$/i.test(u.pathname) && !l.download) bad.add(`${route}: raw file without download or dialog: ${u.pathname}`);
        else if (!isRoute(u.pathname)) bad.add(`${route}: broken internal link: ${u.pathname}`);
      }
      await page.close();
    }
  } finally { await browser.close(); await server.close(); }
  if (bad.size) { console.log([...bad].join("\n")); process.exit(1); }
  console.log(`PASS links on ${routes.length} pages: ${links} links; external open in a new tab, internal resolve, raw files download or open in a dialog, every page has the site header with a link to the main page`);
}
