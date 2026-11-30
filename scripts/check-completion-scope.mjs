// Functional coverage for the staged E6/E7/E1/E3/E8 changes; run against a local build.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright-core";
import {preview} from "vite";
const root=await preview({configFile:false,build:{outDir:"dist/public"},preview:{host:"127.0.0.1",port:0}});
const b=await chromium.launch({executablePath:process.env.CHROME||`${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome`});
try {
 const url=`http://127.0.0.1:${root.httpServer.address().port}`;
 for (const lang of ["en","es","fr","de"]) {
  const p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:"block"});
  await p.addInitScript(()=>{window.__PRERENDER=true;});
  const base=url+(lang==="en"?"/":`/${lang}/`); await p.goto(base);
  const chip=p.getByTestId("chip-printer-bambu-lab-a1"); await chip.click();
  await p.getByTestId("nozzle-0.6").click();
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem("filashift-printer-v1"))?.nozzle==="0.6");
  await p.getByTestId("input-slots").fill("3"); await p.reload();
  await p.waitForFunction(()=>document.querySelector("#slots")?.value==="3");
  assert.equal(await p.getByTestId("chip-printer-bambu-lab-a1").getAttribute("aria-pressed"),"true");
  const file=readFileSync(`${process.env.TD||process.env.HOME+"/td"}/x1c_paint.3mf`).toString("base64");
  await p.evaluate(base64=>{
    const dt=new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob(base64),s=>s.charCodeAt(0))],"control.3mf"));
    for(const name of ["dragenter","dragover","drop"])document.querySelector("footer").dispatchEvent(new DragEvent(name,{dataTransfer:dt,bubbles:true,cancelable:true}));
  },file);
  const card=p.locator('article[data-testid^="card-file"]'); await card.getByTestId("bed-scale").first().waitFor();
  assert.equal(await card.count(),1);
  const dims=await card.locator('[data-testid="bed-scale"] rect').first().getAttribute("width"); assert.equal(dims,"256");
  const spool=card.getByTestId("spool-check"); await spool.locator("summary").click();
  const weight=spool.locator("input").first(); await weight.fill("0"); const low=await spool.locator("output").first().innerText();
  await weight.fill("1000"); const high=await spool.locator("output").first().innerText(); assert.notEqual(low,high);
  const action=card.locator('button[data-testid^="button-convert-"]'); await action.scrollIntoViewIfNeeded();
  assert.equal(await action.evaluate(e=>getComputedStyle(e.parentElement).position),"sticky");
  assert.ok((await action.boundingBox()).height>=44);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await action.click(); await card.locator('[data-testid^="button-download-"]').first().waitFor();
  await p.goto(base+"?printer=voron-0-1"); await p.getByTestId("input-file").setInputFiles(`${process.env.TD||process.env.HOME+"/td"}/x1c_paint.3mf`);
  await p.getByTestId("bed-fit-next-step").first().waitFor();
  await p.locator("button").filter({hasText:/Forget saved|Olvidar los|Effacer les réglages|Gespeicherte Drucker/}).click();
  assert.equal(await p.evaluate(()=>localStorage.getItem("filashift-printer-v1")),null);
  await p.close(); console.log(`PASS ${lang}: drop, restore/forget, guide override, bed scale, grams, sticky convert and download`);
 }
} finally {await b.close();await root.close();}
