// PLATE-01 browser journey. Run after npm run build: npx tsx scripts/check-plate-journey.ts
// Three-plate nameplate fixture (scripts/plate-fixture.ts), EN/ES/DE/FR at 390 and 1280 px, keyboard only for the
// plate choices. One file with plates 1 and 3, then every plate as its own file plus the .zip; each downloaded 3MF
// must hold exactly the chosen plates. Convert stays disabled with no plate chosen. Any non-GET request fails.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, type Page, type Locator } from "playwright-core";
import { preview } from "vite";
import { unzipSync, strFromU8 } from "fflate";
import { nameplateThreePlates } from "./plate-fixture";

const fixture = Buffer.from(nameplateThreePlates());
const s = await preview({ configFile: false, build: { outDir: "dist/public" }, preview: { host: "127.0.0.1", port: 0 } });
const url = `http://127.0.0.1:${(s.httpServer.address() as { port: number }).port}`;
const b = await chromium.launch({ executablePath: process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome` });
const W: Record<string, { legend: string; of: string; incl: string; zip: string; none: string }> = {
  en: { legend: "Plates to include", of: "of", incl: "Plates included", zip: "Download all plates (.zip)", none: "Choose at least one plate." },
  es: { legend: "Placas a incluir", of: "de", incl: "Placas incluidas", zip: "Descargar todas las placas (.zip)", none: "Elige al menos una placa." },
  de: { legend: "Enthaltene Druckplatten", of: "von", incl: "Enthaltene Druckplatten", zip: "Alle Druckplatten herunterladen (.zip)", none: "Wähle mindestens eine Druckplatte." },
  fr: { legend: "Plateaux à inclure", of: "sur", incl: "Plateaux inclus", zip: "Télécharger tous les plateaux (.zip)", none: "Choisissez au moins un plateau." },
};
async function download(p: Page, el: Locator) {
  await el.focus();
  const [d] = await Promise.all([p.waitForEvent("download"), el.press("Enter")]);
  return { name: d.suggestedFilename(), buf: new Uint8Array(await readFile((await d.path())!)) };
}
const platesOf = (buf: Uint8Array) => {
  const ms = strFromU8(unzipSync(buf)["Metadata/model_settings.config"]);
  return [...ms.matchAll(/<plate>([\s\S]*?)<\/plate>/g)].map((m) => [+/plater_id" value="(\d+)"/.exec(m[1])![1], /plater_name" value="([^"]*)"/.exec(m[1])![1]] as const);
};
const NAMES = ["Nameplate", "Base only", "Lettering"];
try {
  for (const lang of ["en", "es", "de", "fr"]) for (const width of [390, 1280]) {
    const w = W[lang];
    const p = await b.newPage({ viewport: { width, height: 900 }, serviceWorkers: "block", acceptDownloads: true }), bad: string[] = [];
    await p.route("**/*", (r) => { if (r.request().method() !== "GET") { bad.push(r.request().method() + " " + r.request().url()); return r.abort(); } return r.continue(); });
    await p.addInitScript(() => { (window as any).__PRERENDER = true; });
    await p.goto(`${url}/?lang=${lang}`);
    await p.getByTestId("button-printer-picker").click();
    await p.getByTestId("input-printer-search").fill("bambu lab a1 mini");
    await p.getByTestId("option-printer-bambu-lab-a1-mini").first().click();
    await p.getByTestId("input-file").setInputFiles({ name: "nameplate-3-plates.3mf", mimeType: "model/3mf", buffer: fixture });
    const card = p.locator('[data-testid^="card-file-"]').first();
    const id = (await card.getAttribute("data-testid"))!.replace("card-file-", "");
    const box = p.getByTestId(`plates-${id}`);
    await box.waitFor();
    assert.equal((await box.locator("legend").innerText()).trim(), w.legend, `${lang} legend`);
    const cb = (n: number) => p.getByTestId(`checkbox-plate-${id}-${n}`);
    for (const n of [1, 2, 3]) assert.ok(await cb(n).isChecked(), "all plates checked by default");
    const convertBtn = p.getByTestId(`button-convert-${id}`);
    // keyboard: uncheck plate 2
    await cb(2).focus(); await p.keyboard.press("Space");
    assert.equal(await cb(2).isChecked(), false);
    assert.ok(await p.getByTestId(`radio-one-file-${id}`).isChecked(), "one file is the default");
    // clear, disabled state, then back
    await p.getByTestId(`button-plates-none-${id}`).focus(); await p.keyboard.press("Enter");
    assert.ok(await convertBtn.isDisabled(), "convert disabled with no plate");
    assert.equal((await p.getByTestId(`text-plates-none-${id}`).innerText()).trim(), w.none);
    await cb(1).focus(); await p.keyboard.press("Space");
    await cb(3).focus(); await p.keyboard.press("Space");
    assert.ok(await convertBtn.isEnabled());
    // one file with plates 1 and 3
    await convertBtn.focus(); await p.keyboard.press("Enter");
    await card.getByTestId("download-summary").waitFor();
    const one = await download(p, p.getByTestId(`button-download-${id}`));
    assert.match(one.name, /_plates-1-3\.3mf$/, one.name);
    assert.deepEqual(platesOf(one.buf), [[1, "Nameplate"], [2, "Lettering"]], `${lang} one-file plates`);
    assert.equal((await card.getByTestId("summary-plates").innerText()).trim(), `${w.incl}: 1, 3 ${w.of} 3`);
    const list = (await download(p, card.getByTestId("button-load-list"))).buf;
    assert.ok(strFromU8(list).includes(`${w.incl}: 1, 3 ${w.of} 3`), "load list names the plates");
    // back, keep the choice, add plate 2, one file per plate
    await p.getByTestId(`button-adjust-${id}`).click();
    assert.equal(await cb(2).isChecked(), false, "choice kept after Adjust mapping");
    await p.getByTestId(`button-plates-all-${id}`).focus(); await p.keyboard.press("Enter");
    await p.getByTestId(`radio-one-file-${id}`).focus(); await p.keyboard.press("ArrowDown");
    assert.ok(await p.getByTestId(`radio-per-plate-${id}`).isChecked(), "per-plate chosen by keyboard");
    await convertBtn.focus(); await p.keyboard.press("Enter");
    await p.getByTestId(`plate-downloads-${id}`).waitFor();
    assert.equal(await p.getByTestId(`button-download-${id}`).count(), 0, "no single download in per-plate mode");
    const parts: Record<string, Uint8Array> = {};
    for (const n of [1, 2, 3]) {
      const d = await download(p, p.getByTestId(`link-plate-${id}-${n}`));
      assert.match(d.name, new RegExp(`_plate-${n}\\.3mf$`), d.name);
      assert.deepEqual(platesOf(d.buf), [[1, NAMES[n - 1]]], `${lang} plate ${n} file`);
      parts[d.name] = d.buf;
    }
    const zipBtn = p.getByTestId(`button-download-zip-${id}`);
    assert.equal((await zipBtn.innerText()).trim(), w.zip);
    const zip = await download(p, zipBtn);
    assert.match(zip.name, /_plates\.zip$/, zip.name);
    const zz = unzipSync(zip.buf);
    assert.deepEqual(Object.keys(zz).sort(), Object.keys(parts).sort(), "zip holds every plate file");
    for (const k in parts) assert.deepEqual(zz[k], parts[k], `zip copy of ${k} matches its link`);
    assert.equal((await card.getByTestId("summary-plates").innerText()).trim(), `${w.incl}: 1, 2, 3 ${w.of} 3`);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width, "no horizontal overflow");
    assert.deepEqual(bad, []);
    await p.screenshot({ path: `/tmp/plate-journey-${lang}-${width}.png`, fullPage: false });
    await p.close();
    console.log(`PASS ${lang} ${width}px: plates 1+3 in one file, three plate files and .zip match, disabled with none, no uploads`);
  }
} finally { await b.close(); await new Promise<void>((r) => s.httpServer.close(() => r())); }
