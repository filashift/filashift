// Run after npm run build. No external traffic.
// E4: FAQ entries named after the exact slicer messages (Bambu Studio 02.09.01.70, OrcaSlicer 2.5.2 wording,
// es/de/fr questions use each slicer's own translation) on /faq and in its FAQPage JSON-LD, en/es/de/fr.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";

const L = {
  "": [
    "Bambu Studio says \"The 3mf is not from Bambu Lab, load geometry data and color data only.\" What does it mean?",
    "OrcaSlicer says \"The 3MF is not supported by OrcaSlicer, loading geometry data only.\" What should I do?",
    "OrcaSlicer shows \"Invalid values found in the 3MF\" when I open a Bambu Studio project. Is the file broken?"
  ],
  "/es": [
    "Bambu Studio dice «El 3mf no es de Bambu Lab, solo se cargan los datos de geometría y color.» ¿Qué significa?",
    "OrcaSlicer dice «El 3MF no es de Orca Slicer, cargando sólo datos de geometría.» ¿Qué hago?",
    "OrcaSlicer muestra «Valores inválidos encontrados en el 3MF» al abrir un proyecto de Bambu Studio. ¿Está dañado el archivo?"
  ],
  "/de": [
    "Bambu Studio meldet „Die 3MF-Datei stammt nicht von Bambu Lab, nur Geometrie- und Farbdaten werden geladen.“ Was bedeutet das?",
    "OrcaSlicer meldet „Der 3MF stammt nicht vom OrcaSlicer, lade nur die Geometriedaten.“ Was soll ich tun?",
    "OrcaSlicer zeigt „Ungültige Werte in der 3MF-Datei gefunden“, wenn ich ein Bambu-Studio-Projekt öffne. Ist die Datei beschädigt?"
  ],
  "/fr": [
    "Bambu Studio affiche « Le 3mf ne provient pas de Bambu Lab, seules les données géométriques et de couleur seront chargées. » Qu'est-ce que cela veut dire ?",
    "OrcaSlicer affiche « Le 3MF n'est pas pris en charge par OrcaSlicer, chargement des données géométriques uniquement. » Que faire ?",
    "OrcaSlicer affiche « Valeurs invalides trouvées dans le 3MF » quand j'ouvre un projet Bambu Studio. Le fichier est-il endommagé ?"
  ]
};
const EN_MSG = ["The 3mf is not from Bambu Lab, load geometry data and color data only.", "The 3MF is not supported by OrcaSlicer, loading geometry data only.", "Invalid values found in the 3MF"];
const server = await preview({ configFile: false, build: { outDir: "dist/public" }, preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({ executablePath: process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome` });
const ld = (page, type) => page.evaluate((type) => [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => { const j = JSON.parse(s.textContent); return j["@graph"] || [j]; }).filter((j) => j["@type"] === type), type);
try {
  const root = `http://127.0.0.1:${server.httpServer.address().port}`;
  for (const [prefix, qs] of Object.entries(L)) {
    const page = await browser.newPage({ viewport: { width: 390, height: 850 }, serviceWorkers: "block" });
    await page.addInitScript(() => { window.__PRERENDER = true; });
    const external = [];
    page.on("request", (r) => { if (new URL(r.url()).hostname !== "127.0.0.1") external.push(r.url()); });
    await page.goto(`${root}${prefix}/faq`);
    const faq = () => ld(page, "FAQPage").then((x) => x[0]);
    await page.getByRole("button", { name: qs[0] }).waitFor();
    for (const [i, q] of qs.entries()) {
      const trig = page.getByRole("button", { name: q });
      await trig.click();
      const e = (await faq()).mainEntity.find((x) => x.name === q);
      assert(e, `FAQPage JSON-LD has ${q}`);
      // every answer names the English message too, so English-UI users and searches find it
      assert(e.acceptedAnswer.text.includes(EN_MSG[i]) || q.includes(EN_MSG[i]), `English message in ${q}`);
      assert(/02\.09\.01\.70|2\.5\.2/.test(e.acceptedAnswer.text), "tested slicer version named");
      assert(await page.getByText(e.acceptedAnswer.text.slice(0, 40), { exact: false }).first().isVisible());
    }
    assert.deepEqual(external, []);
    console.log(`PASS ${prefix || "/en"}: 3 slicer-message FAQ entries (page + JSON-LD)`);
    await page.close();
  }
} finally { await browser.close(); await server.close(); }
