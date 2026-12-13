import { chromium } from "playwright-core";
import fs from "node:fs";
const SITE = "https://filashift.com";
const routes = fs.readFileSync("/tmp/routes.txt","utf8").trim().split("\n");
const b = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome` });
const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block", userAgent: "FilaShiftOpsAudit" });
const out = [];
for (const r of routes) {
  const p = await ctx.newPage();
  await p.goto(SITE + r, { waitUntil: "networkidle" });
  await p.waitForTimeout(400);
  const info = await p.evaluate(() => ({
    header: !!document.querySelector("header a[href='/'], header a[href$='/es/'], header a[href$='/de/'], header a[href$='/fr/'], header a"),
    links: [...document.querySelectorAll("a[href]")].map(a => ({ href: a.href, raw: a.getAttribute("href"), target: a.target, download: a.hasAttribute("download"), rel: a.rel, text: (a.innerText||a.getAttribute("aria-label")||"").trim().slice(0,60), tid: a.dataset.testid||"" })),
  }));
  out.push({ route: r, ...info });
  await p.close();
}
fs.writeFileSync("/tmp/audit.json", JSON.stringify(out));
await b.close();
console.log("pages", out.length, "links", out.reduce((n,o)=>n+o.links.length,0));
