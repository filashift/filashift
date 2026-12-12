// Checks store-link building in lib/shop.ts: {url} and {path} templates, params, and store codes.
(globalThis as any).window = { location: { hostname: "x", pathname: "/", hash: "", search: "" }, localStorage: { getItem: () => null, setItem() {} }, navigator: { language: "en" }, addEventListener() {} };
(globalThis as any).localStorage = (globalThis as any).window.localStorage;
const { shopUrl, storeCode } = await import("../client/src/lib/shop.ts");
const poly = { template: "https://shop.polymaker.com/discount/FILASHIFT?redirect={path}", params: { utm_source: "superfiliate", utm_medium: "influencer", utm_campaign: "FILASHIFT" }, code: "FILASHIFT" };
const cfg = { affiliates: { "us.polymaker.com": poly, "www.flashforge.com": { template: "https://flashforge.sjv.io/aNg6Nq?u={url}" }, "store.sunlu.com": { params: { sca_ref: "1.abc" }, code: "ABC" } } };
const cases: [string, string, string?][] = [
  ["https://us.polymaker.com/products/polylite-pla?variant=1", "https://shop.polymaker.com/discount/FILASHIFT?redirect=%2Fproducts%2Fpolylite-pla%3Fvariant%3D1%26utm_source%3Dsuperfiliate%26utm_medium%3Dinfluencer%26utm_campaign%3DFILASHIFT", "FILASHIFT"],
  ["https://www.flashforge.com/products/a?v=1", "https://flashforge.sjv.io/aNg6Nq?u=https%3A%2F%2Fwww.flashforge.com%2Fproducts%2Fa%3Fv%3D1"],
  ["https://store.sunlu.com/products/p", "https://store.sunlu.com/products/p?sca_ref=1.abc&sca_source=filashift-finder", "ABC"],
  ["https://kingroon.com/products/k", "https://kingroon.com/products/k"],
];
let bad = 0;
for (const [u, want, code = ""] of cases) {
  const got = shopUrl(u, cfg, "finder").href, c = storeCode(u, cfg);
  if (got !== want || c !== code) { bad++; console.log(`FAIL ${u}\n  got  ${got} ${c}\n  want ${want} ${code}`); }
}
if (bad) process.exit(1);
console.log(`PASS affiliate links: ${cases.length} store links built as expected`);
