// COMP-02 browser check. Run after npm run build. Builds a local three-plate fixture with slice data, then checks
// the original slice estimate line in four languages and that a project without slice data shows none.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright-core";
import { preview } from "vite";
const FIX="/tmp/filashift-est3.3mf";
execFileSync("npx",["tsx","scripts/check-source-estimate.ts"],{env:{...process.env,FIXTURE_OUT:FIX},stdio:"inherit"});
const s=await preview({configFile:false,build:{outDir:"dist/public"},preview:{host:"127.0.0.1",port:0}});
const b=await chromium.launch({executablePath:process.env.CHROME||`${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome`});
const SHOTS=process.env.SHOTS;
const W={en:"Original slice estimate",es:"Estimación del laminado original",de:"Schätzung aus dem ursprünglichen Slicing",fr:"Estimation du tranchage d’origine"};
try{
  for(const [lang,width,file] of [["en",1280,FIX],["es",320,FIX],["de",390,FIX],["fr",320,FIX],["en",390,"client/public/samples/filashift-nameplate.3mf"]]){
    const p=await b.newPage({viewport:{width,height:900},serviceWorkers:"block"});
    await p.addInitScript(()=>{window.__PRERENDER=true});
    await p.goto(`http://127.0.0.1:${s.httpServer.address().port}/?lang=${lang}`);
    await p.getByTestId("button-printer-picker").click();await p.getByTestId("input-printer-search").fill("flashforge creator 5 pro");
    await p.getByTestId("option-printer-flashforge-creator-5-pro").first().click();
    await p.getByTestId("input-file").setInputFiles(file);
    const card=p.locator('[data-testid^="card-file-"]').first();
    await card.locator('[data-testid^="button-convert-"]').click();
    const sum=card.getByTestId("download-summary");await sum.waitFor();
    const est=sum.getByTestId("summary-estimate");
    if(file===FIX){
      const t=await est.innerText();
      assert.ok(t.includes(W[lang]),t);
      // 8160 + 1200 + 600 s = 2 h 46 min; 29.57 + 5 + 2 g = 36.6 g
      assert.match(t,/2 h 46 min/);
      assert.match(t,/36[.,]6 g/);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,"no sideways scroll");
      if(SHOTS) await sum.screenshot({path:`${SHOTS}/estimate-${lang}-${width}px.png`});
      console.log(`PASS ${lang} (${width}px): original estimate 2 h 46 min · 36.6 g, labeled, no sideways scroll`);
    }else{
      assert.equal(await est.count(),0,"no estimate without slice data");
      console.log(`PASS ${lang} (${width}px): no estimate line for a file without slice data`);
    }
    await p.close();
  }
}finally{await b.close();await new Promise(r=>s.httpServer.close(r));}
