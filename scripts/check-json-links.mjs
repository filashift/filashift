// Raw JSON links (test data, printer list) must open in a new tab so visitors keep their place in the converter,
// and use root paths so they also work under /es, /de and /fr (relative ./profiles/ 404s there).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.tsx$/.test(f) && files.push(p); } })("client/src");
let bad = 0, seen = 0;
for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/<a [^>]*href=["{][^>]*\.json"[^>]*>/g)) {
  seen++;
  if (!/href="\/(profiles|samples)\//.test(m[0]) || !/target="_blank"/.test(m[0]) || !/rel="noopener noreferrer"/.test(m[0])) { bad++; console.log(`FAIL ${f}: ${m[0]}`); }
}
if (bad || !seen) { if (!seen) console.log("FAIL no JSON links found"); process.exit(1); }
console.log(`PASS json links: ${seen} raw JSON links open in a new tab`);
