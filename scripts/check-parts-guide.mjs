// Local build only. No retailer visits. TD points to the existing virtual bench.
import {chromium} from "playwright-core";
import {preview} from "vite";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const root=await preview({configFile:false,appType:"spa",build:{outDir:"dist/public"},preview:{host:"127.0.0.1",port:0}});
const base=`http://127.0.0.1:${root.httpServer.address().port}`;
const browser=await chromium.launch({executablePath:process.env.CHROME||`${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome`});
const catalog=JSON.parse(readFileSync("client/public/profiles/index.json")),td=process.env.TD||`${process.env.HOME}/td`;
const files=[`${td}/x1c_paint.3mf`,`${td}/ad5x_project.3mf`,process.env.PRUSA_FIXTURE||"/tmp/prusa_synth.3mf",`${td}/badge_2plates.3mf`];
const langs=["en","es","de","fr"],labels=["Check price on Amazon","Consultar precio en Amazon","Preis bei Amazon prüfen","Consulter le prix sur Amazon"];
const disclosures=["As an Amazon Associate we earn from qualifying purchases.","Como afiliado de Amazon","Als Amazon-Partner","En tant que Partenaire Amazon"];
const externals=[],results=[];
async function setup(lang,width,cfg){
  const p=await browser.newPage({viewport:{width,height:844},serviceWorkers:"block",acceptDownloads:true});
  await p.addInitScript(()=>{window.__PRERENDER=true});
  await p.route("**/*",async route=>{
    const u=new URL(route.request().url());
    if(u.protocol==="blob:"||u.protocol==="data:")return route.continue();
    if(u.origin!==base){externals.push(u.href);return route.abort()}
    if(u.pathname==="/data/config.json")return route.fulfill({json:cfg});
    if(u.pathname==="/data/printer-parts.json")return route.fulfill({json:cfg.fixture});
    if(u.pathname.includes("converter.worker")&&u.pathname.endsWith(".js")){
      const r=await route.fetch();
      // Control only the test-clock timestamp embedded in ZIP entries.
      return route.fulfill({response:r,body:`{const D=Date;globalThis.Date=class extends D {constructor(...a){super(...(a.length?a:[1796040000000]))}static now(){return 1796040000000}};}\n`+await r.text()});
    }
    if(route.request().isNavigationRequest())return route.fulfill({contentType:"text/html",body:readFileSync("dist/public/index.html")});
    return route.continue();
  });
  return p;
}
async function inspect(el,lang,tag,model){
  const i=langs.indexOf(lang);await el.locator("a[rel~=sponsored]").first().waitFor();
  const txt=await el.innerText();assert.ok(txt.includes(disclosures[i]));assert.doesNotMatch(txt,/(?:[$€£]\s*\d|\d[.,]\d{2}\s*(?:USD|EUR))/);
  const links=el.locator("a[rel~=sponsored]");assert.ok(await links.count()>=8);
  const notes=el.locator("[data-buying-note]");
  assert.equal(await notes.count(),await el.getAttribute("data-testid")==="page-parts"?await links.count():0);
  for(const a of await links.all()){const u=new URL(await a.getAttribute("href"));assert.equal(u.hostname,"www.amazon.com");assert.equal(u.searchParams.get("tag"),tag);assert.ok(u.searchParams.get("k").includes(model));assert.equal(await a.getAttribute("rel"),"sponsored nofollow noopener");assert.equal(await a.innerText(),labels[i]);}
}
try {
  for(const [i,lang] of langs.entries()){
    const pre=lang==="en"?"":`/${lang}`;
    for(const width of [390,1280]){
      const p=await setup(lang,width,{amazonTag:"base-20",amazonPartsPageTag:"guide-20"});
      await p.goto(base+pre+"/parts");const el=p.getByTestId("page-parts");
      await inspect(el,lang,"guide-20","Flashforge Creator 5 Pro");assert.equal(await el.locator("option").count(),catalog.length);
      await el.locator("select").selectOption("bambu-lab-x1-carbon");await inspect(el,lang,"guide-20","Bambu Lab X1 Carbon");
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      for(const path of ["guides","filament"]){await p.goto(`${base}${pre}/${path}`);await p.locator(`a[href="${pre}/parts"]`).first().waitFor();}
      await p.close();
    }
    for(const enabled of [false,true]){
      const p=await setup(lang,390,{amazonTag:"base-20",partsReportEnabled:enabled,...(i%2?{amazonPartsReportTag:"result-20"}:{})});
      await p.goto(`${base}${pre}/?printer=flashforge-creator-5-pro`);await p.getByTestId("input-file").setInputFiles(files[i]);
      await p.locator('button[data-testid^="button-convert-"]').first().click();
      const dl=p.locator('a[download][href^="blob:"]').first();await dl.waitFor();
      const hash=createHash("sha256").update(Buffer.from(await dl.evaluate(async a=>Array.from(new Uint8Array(await (await fetch(a.href)).arrayBuffer()))))).digest("hex");
      const box=p.getByTestId("report-parts"), lines=await p.locator('[data-testid^="list-report-"] li').allTextContents();
      if(enabled)assert.deepEqual(lines,results[i].lines);
      if(enabled){await box.waitFor();assert.ok(await dl.evaluate((a)=>!!(a.compareDocumentPosition(document.querySelector('[data-testid="report-parts"]'))&Node.DOCUMENT_POSITION_FOLLOWING)));await box.locator("summary").click();await inspect(box,lang,i%2?"result-20":"base-20","Flashforge Creator 5 Pro");assert.equal(hash,results[i].hash);assert.equal(await dl.evaluate(a=>a.getBoundingClientRect().top+scrollY),results[i].y);}
      else {assert.equal(await box.count(),0);results[i]={hash,lines,y:await dl.evaluate(a=>a.getBoundingClientRect().top+scrollY)};}
      await p.close();
    }
    console.log(`${lang}: two viewport widths, disclosures, navigation and request checks; ${files[i]} byte-identical on/off ${results[i].hash}.`);
  }
  const batch=await setup("en",390,{amazonTag:"batch-20"});await batch.goto(`${base}/?printer=flashforge-creator-5-pro`);
  await batch.getByTestId("input-file").setInputFiles(files[0]);await batch.locator('button[data-testid^="button-convert-"]').first().waitFor();
  await batch.getByTestId("batch-printers").locator("summary").click();await batch.getByTestId("button-batch-printer-picker").click();
  await batch.getByTestId("input-printer-search").fill("Snapmaker U1");await batch.getByTestId("option-printer-snapmaker-u1").first().click();await batch.getByTestId("batch-convert").click();
  for(const [i,model] of ["Flashforge Creator 5 Pro","Snapmaker U1"].entries()){
    await batch.getByTestId(`batch-download-${i}`).waitFor();await batch.getByTestId(`batch-report-${i}`).click();
    const box=batch.getByTestId(`batch-item-${i}`).getByTestId("report-parts");await box.locator("summary").click();await inspect(box,"en","batch-20",model);
  }
  await batch.close();console.log("Two-printer batch: each result follows its own destination.");
  const broken=await setup("en",390,{amazonTag:"bench-20",partsCatalogExternal:true,fixture:{version:1}});
  await broken.goto(`${base}/parts`);await broken.getByText("Parts links are unavailable.").waitFor();
  await broken.goto(`${base}/?printer=flashforge-creator-5-pro`);await broken.getByTestId("input-file").setInputFiles(files[0]);await broken.locator('button[data-testid^="button-convert-"]').first().click();
  await broken.locator('a[download][href^="blob:"]').first().waitFor();assert.equal(await broken.getByTestId("report-parts").count(),0);await broken.close();
  const fixture=JSON.parse(readFileSync("client/public/parts-guide.json"));fixture.models={"flashforge-creator-5-pro":{nozzle:{asin:"B012345678",source:"https://manufacturer.invalid/fixture-only"}}};
  const exact=await setup("en",390,{amazonTag:"bench-20",partsCatalogExternal:true,fixture});await exact.goto(`${base}/parts`);
  const item=exact.getByTestId("page-parts").locator("li").first();await item.getByText("Manufacturer reference").waitFor();assert.equal(await item.locator("a[rel~=sponsored]").getAttribute("href"),"https://www.amazon.com/dp/B012345678?tag=bench-20");assert.equal(await item.getByText("Search results").count(),0);
  await exact.getByTestId("page-parts").locator("select").selectOption("bambu-lab-x1-carbon");assert.equal(await exact.getByText("Manufacturer reference").count(),0);await exact.close();
  assert.deepEqual(externals,[]);console.log("Malformed external catalog isolated; exact-model-only fixture and tag fallback passed; no external requests.");
} finally{await browser.close();await root.close()}
