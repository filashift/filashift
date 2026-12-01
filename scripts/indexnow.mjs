// Tell IndexNow (Bing and the other participating engines) which sitemap URLs changed in this release.
//
//   node scripts/indexnow.mjs --prev DIR  POST only pages whose prerendered HTML differs from DIR (the previous
//                                         release: *.html + sitemap.xml), plus pages new to the sitemap. A change
//                                         in any language sends all four language variants (en/es/de/fr).
//   node scripts/indexnow.mjs --all       POST every sitemap URL (one-time or manual full submission)
//   node scripts/indexnow.mjs --dry-run   print what would be sent, no network request (combine with the above)
// Without --prev or --all, or if DIR is unreadable, it falls back to every sitemap URL and says so.
//   SITEMAP=path node scripts/indexnow.mjs (default dist/public/sitemap.xml)
//
// The key is the public file client/public/<32 hex>.txt (served at https://filashift.com/<key>.txt; public by
// design, IndexNow fetches it to verify the ping). deploy/release.sh runs this after the smoke test; it never fails
// a release: every problem is logged and the script exits 0.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const HOST = "filashift.com";
const ENDPOINT = process.env.INDEXNOW_ENDPOINT || "https://api.indexnow.org/indexnow"; // override only to test failure handling
const dryRun = process.argv.includes("--dry-run");
const prevArg = process.argv.indexOf("--prev");
const PREV = prevArg > 0 ? process.argv[prevArg + 1] : null;
const locs = (xml) => [...new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()))];
// en path for any language variant: /es/faq -> /faq, /de/ -> /
const basePath = (u) => { const p = new URL(u).pathname; const m = p.match(/^\/(es|de|fr)(\/.*|$)/); return m ? (m[2] || "/") : p; };
const fileFor = (root, u) => { const p = new URL(u).pathname.replace(/\/+$/, ""); return join(root, p, "index.html"); };
// Ignore what changes on every release without changing the page: version, commit SHAs, hashed asset names.
const norm = (html) => html.replace(/\/assets\/[^"'\s)]+/g, "/assets/X").replace(/\b[0-9a-f]{40}\b/g, "SHA")
  .replace(/filashift-[0-9a-f]{7,40}\.tar\.gz/g, "SRC").replace(/\bv?\d+\.\d+\.\d+\b/g, "VER");
function changedUrls(all, newRoot) {
  if (!PREV) return [all, "no --prev given, sending all"];
  if (!existsSync(join(PREV, "sitemap.xml"))) return [all, `previous release not readable at ${PREV}, sending all`];
  const old = new Set(locs(readFileSync(join(PREV, "sitemap.xml"), "utf8")));
  const changed = new Set();
  for (const u of all) {
    const a = fileFor(newRoot, u), b = fileFor(PREV, u);
    if (!old.has(u) || !existsSync(b) || !existsSync(a) || norm(readFileSync(a, "utf8")) !== norm(readFileSync(b, "utf8"))) changed.add(basePath(u));
  }
  return [all.filter((u) => changed.has(basePath(u))), `${changed.size} changed or new page(s) of ${new Set(all.map(basePath)).size}`];
}

try {
  const keys = readdirSync(join(ROOT, "client/public")).filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));
  if (keys.length !== 1) throw new Error(`expected one client/public/<32 hex>.txt key file, found ${keys.length}`);
  const key = keys[0].slice(0, 32);
  if (readFileSync(join(ROOT, "client/public", keys[0]), "utf8").trim() !== key) throw new Error(`${keys[0]} does not contain its key`);
  const sitemap = readFileSync(resolve(ROOT, process.env.SITEMAP || "dist/public/sitemap.xml"), "utf8");
  const allUrls = locs(sitemap);
  const foreign = allUrls.filter((u) => new URL(u).host !== HOST);
  if (!allUrls.length || foreign.length || allUrls.length > 10000) throw new Error(`sitemap: ${allUrls.length} URLs, ${foreign.length} not on ${HOST}`);
  const sitemapPath = resolve(ROOT, process.env.SITEMAP || "dist/public/sitemap.xml");
  const [urlList, why] = process.argv.includes("--all") ? [allUrls, "--all"] : changedUrls(allUrls, resolve(sitemapPath, ".."));
  console.log(`IndexNow: ${why}; ${urlList.length} URL(s)`);
  if (!urlList.length) { console.log("IndexNow: nothing changed, no ping sent"); process.exit(0); }
  const body = { host: HOST, key, keyLocation: `https://${HOST}/${key}.txt`, urlList };
  if (dryRun) {
    console.log(`IndexNow dry run: would POST ${urlList.length} URLs to ${ENDPOINT}`);
    console.log(JSON.stringify({ ...body, urlList: urlList.length > 8 ? [...urlList.slice(0, 8), `… ${urlList.length - 8} more`] : urlList }, null, 2));
  } else {
    const res = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    // 200 = accepted, 202 = accepted, key validation pending; 4xx/429 are logged only
    console.log(`IndexNow: HTTP ${res.status} for ${urlList.length} URLs${res.ok ? "" : ` (${(await res.text()).slice(0, 200)})`}`);
  }
} catch (e) {
  console.log(`IndexNow: not sent (${e.message}); the release is not affected`);
}
