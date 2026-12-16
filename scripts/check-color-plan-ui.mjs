// COMP-03 browser check. Run after npm run build. Uses the local sample and no external service.
// More colors than slots gives one localized color-plan line; enough slots gives none.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
const s=await preview({configFile:false,build:{outDir:"dist/public"},preview:{host:"127.0.0.1",port:0}});
const b=await chromium.launch({executablePath:process.env.CHROME||`${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome`});
const SHOTS=process.env.SHOTS;
const W={en:"2 colors on 1 slot: colors that share a slot print in the same filament",es:"2 colores en 1 ranura: los colores que comparten ranura se imprimen con el mismo filamento",
  de:"2 Farben auf 1 Slot: Farben mit gemeinsamem Slot werden mit demselben Filament gedruckt",fr:"2 couleurs sur 1 emplacement\u00a0: les couleurs qui partagent un emplacement s’impriment avec le même filament"};
try{
  for(const [lang,width,printer] of [["en",1280,"voron-0-1"],["es",320,"voron-0-1"],["de",390,"voron-0-1"],["fr",320,"voron-0-1"],["en",390,"flashforge-creator-5-pro"]]){
    const p=await b.newPage({viewport:{width,height:900},serviceWorkers:"block"});
    await p.addInitScript(()=>{window.__PRERENDER=true});
    await p.goto(`http://127.0.0.1:${s.httpServer.address().port}/?lang=${lang}`);
    await p.getByTestId("button-printer-picker").click();await p.getByTestId("input-printer-search").fill(printer.replace(/-/g," "));
    await p.getByTestId(`option-printer-${printer}`).first().click();
    await p.getByTestId("input-file").setInputFiles("client/public/samples/filashift-nameplate.3mf");
    const card=p.locator('[data-testid^="card-file-"]').first();
    await card.locator('[data-testid^="button-convert-"]').click();
    const sum=card.getByTestId("download-summary");await sum.waitFor();
    const line=sum.getByTestId("summary-color-plan");
    if(printer==="voron-0-1"){
      assert.equal((await line.innerText()).replace(/[ \t\n]+/g," ").trim(),W[lang]);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,"no sideways scroll");
      if(SHOTS) await sum.screenshot({path:`${SHOTS}/color-plan-${lang}-${width}px.png`});
      console.log(`PASS ${lang} (${width}px): "${W[lang]}"`);
    }else{
      assert.equal(await line.count(),0);
      console.log(`PASS ${lang} ${printer} (${width}px): enough slots, no color-plan line`);
    }
    await p.close();
  }
}finally{await b.close();await new Promise(r=>s.httpServer.close(r));}
