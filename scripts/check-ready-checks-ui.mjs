// COMP-01 browser check. Run after npm run build. Uses the local sample, the browser and no external service.
// The ready-to-slice checks show six localized lines inside "What changed?", match the report, and fit a 320 px phone.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { readFileSync } from "node:fs";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
const s=await preview({configFile:false,build:{outDir:"dist/public"},preview:{host:"127.0.0.1",port:0}});
const b=await chromium.launch({executablePath:process.env.CHROME||`${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome`});
const SHOTS=process.env.SHOTS;
const T={
  en:["What changed?","Ready-to-slice checks","Adjusted for this printer","Check in your slicer","OK"],
  es:["¿Qué cambió?","Comprobaciones antes de laminar","Ajustado para esta impresora","Revísalo en tu laminador","Correcto"],
  de:["Was hat sich geändert?","Prüfungen vor dem Slicen","Für diesen Drucker angepasst","Im Slicer prüfen","OK"],
  fr:["Qu’est-ce qui a changé ?","Vérifications avant tranchage","Ajusté pour cette imprimante","À vérifier dans votre trancheur","OK"],
};
const SAMPLE="client/public/samples/filashift-nameplate.3mf";
// the sample 8× larger: too big for the Voron 0.1 bed
const z=unzipSync(readFileSync(SAMPLE));
z["3D/3dmodel.model"]=strToU8(strFromU8(z["3D/3dmodel.model"]).replace(/(<item\b[^>]*transform=")([^"]*)"/g,(_m,a,t)=>{const v=t.split(" ").map(Number);for(const i of [0,4,8])v[i]*=8;return `${a}${v.join(" ")}"`;}));
const BIG=Buffer.from(zipSync(z));
// expected status per destination; unlisted checks are OK
const EXPECT={"flashforge-creator-5-pro":{limits:"adjusted"},"snapmaker-u1":{},"voron-0-1":{slots:"adjusted"},"voron-0-1 big":{bed:"check",slots:"adjusted"}};
try{
  // "sample" = the built-in sample panel (Creator 5 Pro); otherwise the visitor's own file in the converter
  for(const [lang,width,printer,file] of [["en",1280,"flashforge-creator-5-pro","sample"],["de",390,"flashforge-creator-5-pro","sample"],["fr",320,"flashforge-creator-5-pro","sample"],
    ["es",320,"snapmaker-u1","file"],["en",390,"voron-0-1","file"],["fr",320,"voron-0-1 big","big"],["es",390,"voron-0-1 big","big"]]){
    const p=await b.newPage({viewport:{width,height:900},serviceWorkers:"block"});
    await p.addInitScript(()=>{window.__PRERENDER=true});
    await p.goto(`http://127.0.0.1:${s.httpServer.address().port}/?lang=${lang}`);
    let panel;
    if(file==="sample"){
      await p.getByTestId("sample-panel").locator("summary").click();
      await p.getByTestId("sample-run").click();
      panel=p.getByTestId("sample-result");
    }else{
      const id=printer.split(" ")[0];
      await p.getByTestId("button-printer-picker").click();await p.getByTestId("input-printer-search").fill(id.replace(/-/g," "));
      await p.getByTestId(`option-printer-${id}`).first().click();
      await p.getByTestId("input-file").setInputFiles(file==="big"?{name:"nameplate-big.3mf",mimeType:"model/3mf",buffer:BIG}:SAMPLE);
      panel=p.locator('[data-testid^="card-file-"]').first();
      await panel.locator('[data-testid^="button-convert-"]').click();
    }
    await panel.getByRole("heading",{name:T[lang][0]}).waitFor();
    const box=panel.getByTestId("summary-checks");
    assert.match(await box.innerText(),new RegExp(T[lang][1]));
    const items=box.locator("li");
    assert.equal(await items.count(),6);
    for(const id of ["bed","slots","nozzle","limits","temps","plate"]){
      const li=box.getByTestId(`summary-check-${id}`), st=await li.getAttribute("data-status"), want=EXPECT[printer][id]??"pass";
      assert.equal(st,want,`${lang} ${printer} ${id}`);
      const label={pass:T[lang][4],adjusted:T[lang][2],check:T[lang][3]}[st];
      assert.ok((await li.innerText()).includes(label),`${lang} ${id}: ${await li.innerText()}`);
      const lines=await li.evaluate(e=>Math.round(e.getBoundingClientRect().height/parseFloat(getComputedStyle(e).lineHeight)));
      assert.ok(lines<=2,`${lang} ${id} wraps to ${lines} lines`);
    }
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,"no sideways scroll");
    if(SHOTS) await panel.getByTestId("download-summary").screenshot({path:`${SHOTS}/ready-checks-${lang}-${printer.replace(" ","-")}-${width}px.png`});
    console.log(`PASS ${lang} ${printer} (${width}px): six localized checks match the report, no sideways scroll`);
    await p.close();
  }
}finally{await b.close();await new Promise(r=>s.httpServer.close(r));}
