// LOAD-01 + SPOOL-01. Run after npm run build. Local sample only; any non-GET request fails the check.
// The load list must match the slots in the downloaded 3MF; My spools must stay on the device and clear with "Forget my spools".
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { unzipSync, strFromU8 } from "fflate";
const s=await preview({configFile:false,build:{outDir:"dist/public"},preview:{host:"127.0.0.1",port:0}});
const url=`http://127.0.0.1:${s.httpServer.address().port}`;
const b=await chromium.launch({executablePath:process.env.CHROME||`${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome`});
const L={en:["Slot","In My spools","Not in My spools","My spools"],es:["Ranura","En Mis bobinas","No está en Mis bobinas","Mis bobinas"],de:["Slot","In Meine Spulen","Nicht in Meine Spulen","Meine Spulen"],fr:["Emplacement","Dans Mes bobines","Absent de Mes bobines","Mes bobines"]};
async function download(p,el){await el.focus();const [d]=await Promise.all([p.waitForEvent("download"),el.press("Enter")]);return {name:d.suggestedFilename(),buf:await readFile(await d.path())};}
const slotsOf=buf=>{const z=unzipSync(buf),xml=strFromU8(z["Metadata/model_settings.config"]||z["Metadata/Slic3r_PE_model.config"]);return [...xml.matchAll(/<object\b[^>]*>([\s\S]*?)<\/object>/g)].map(m=>Number(/key="extruder" value="(\d+)"/.exec(m[1])?.[1]));};
try{
  for(const [lang,printer,width] of [["en","prusa-mini",1280],["es","creality-k1c-cfs-c",390],["de","flashforge-creator-5-pro",390],["fr","snapmaker-u1",320],["en","flashforge-creator-5-pro",390]]){
    const [slotWord,inW,notW,panelW]=L[lang];
    const p=await b.newPage({viewport:{width,height:900},serviceWorkers:"block",acceptDownloads:true}),bad=[];
    await p.route("**/*",r=>{if(r.request().method()!=="GET"){bad.push(r.request().method()+" "+r.request().url());return r.abort()}return r.continue()});
    await p.addInitScript(()=>{window.__PRERENDER=true});
    const card=p.locator('[data-testid^="card-file-"]').first();
    const go=async()=>{
      await p.goto(`${url}/?lang=${lang}`);
      await p.getByTestId("button-printer-picker").click();await p.getByTestId("input-printer-search").fill(printer.replace(/-/g," "));
      await p.getByTestId(`option-printer-${printer}`).first().click();
      await p.getByTestId("input-file").setInputFiles("client/public/samples/filashift-nameplate.3mf");
      await card.locator('[data-testid^="button-convert-"]').click();await card.getByTestId("download-summary").waitFor();
    };
    await go();
    const res=card;
    assert.equal(await res.getByTestId("summary-spool-1").count(),0,"no spool lines while My spools is empty");
    const threeMF=slotsOf((await download(p,card.locator('[data-testid^="button-download-"]'))).buf);
    const list=await download(p,res.getByTestId("button-load-list"));
    assert.match(list.name,/-load-list\.txt$/);
    const model=await p.getByTestId("button-printer-picker").innerText();
    const text=list.buf.toString("utf8");
    const listed=[...text.matchAll(/^\S.*? (\d+): /gm)].map(m=>Number(m[1]));
    assert.deepEqual(listed,[...new Set(threeMF)].sort((a,b)=>a-b),`${lang} ${printer} load list slots ${listed} vs 3MF ${threeMF}`);
    assert.ok(text.toLowerCase().includes(slotWord.toLowerCase()),`${lang} slot wording`);
    if(process.env.DUMP) console.log(text);
    assert.ok(text.split("\n")[2].includes(model.trim().split("\n")[0].replace(/^.*?(Prusa|Creality|Flashforge|Snapmaker)/,"$1")),`target in list: ${model} / ${text.split("\n")[2]}`);
    assert.doesNotMatch(text,new RegExp(inW));
    // Add a spool that matches slot 1 (same material, near color) via the panel, keyboard only.
    const m=/ 1: ([^·\r\n]+?) · (#[0-9A-F]{6})/i.exec(text);assert.ok(m,text);
    const [type,hex]=[m[1].trim(),m[2]];
    const panel=p.getByTestId("my-spools");assert.ok((await panel.locator("summary").innerText()).startsWith(panelW));
    await panel.locator("summary").click();
    await p.getByTestId("select-spool-material").selectOption(type);
    const near="#"+hex.slice(1).match(/../g).map(c=>Math.min(255,parseInt(c,16)+4).toString(16).padStart(2,"0")).join("");
    await p.getByTestId("input-spool-color").fill(near);
    await p.getByTestId("input-spool-name").fill("Shelf A");await p.getByTestId("input-spool-name").press("Enter");
    await p.getByTestId("item-my-spool").first().waitFor();
    assert.match(await res.getByTestId("summary-spool-1").innerText(),new RegExp(`${inW}.*Shelf A`));
    const after=(await download(p,res.getByTestId("button-load-list"))).buf.toString("utf8");
    assert.match(after,new RegExp(`${inW}: ${type}`));
    assert.equal(slotsOf((await download(p,card.locator('[data-testid^="button-download-"]'))).buf).join(),threeMF.join(),"3MF unchanged by My spools");
    for(const i of new Set(threeMF)) if(i!==1){ const t=await res.getByTestId(`summary-spool-${i}`).innerText(); if(!/Shelf A/.test(t)) assert.ok(t.startsWith(notW),t); }
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    // Survives reload, then forget clears it.
    await go();
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("filashift.mySpools.v1")).length),1);
    await p.getByTestId("my-spools").locator("summary").click();
    await p.getByTestId("button-forget-spools").click();
    assert.equal(await p.evaluate(()=>localStorage.getItem("filashift.mySpools.v1")),null);
    assert.equal(await card.getByTestId("summary-spool-1").count(),0);
    assert.deepEqual(bad,[]);await p.close();
    console.log(`PASS ${lang} ${printer} (${width}px): load list matches 3MF slots ${[...new Set(threeMF)]}, spool match, reload, forget, no uploads`);
  }
}finally{await b.close();await s.close();}
