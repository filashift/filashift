// SEARCH-01: exact and whole-word model matches rank first; the same printers are still found. Local, read-only; POSTs are blocked.
import assert from "node:assert/strict";
import {preview} from "vite";
import {chromium} from "playwright-core";
const srv=await preview({configFile:false,build:{outDir:"dist/public"},preview:{host:"127.0.0.1",port:0}});
const url=`http://127.0.0.1:${srv.httpServer.address().port}`;
const b=await chromium.launch({executablePath:process.env.CHROME||`${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome`});
const first={"K1C":"creality-k1c","k1c":"creality-k1c","Prusa MINI":"prusa-mini","Snapmaker U1":"snapmaker-u1","Creator 5 Pro":"flashforge-creator-5-pro","K1C CFS":"creality-k1c-cfs-c","X1C":"bambu-lab-x1-carbon"};
const found={"K1C":["creality-k1c-cfs-c"],"Creator 5":["flashforge-creator-5","flashforge-creator-5-pro"],"Prusa MINI":["prusa-mini-is"]};
try{
  for(const lang of ["en","es","de","fr"]) for(const width of [390,1280]){
    const p=await b.newPage({viewport:{width,height:820},serviceWorkers:"block"}),posts=[];
    await p.route("**/*",r=>{if(r.request().method()!=="GET"){posts.push(r.request().url());return r.abort()}return r.continue()});
    await p.addInitScript(()=>window.__PRERENDER=true);
    await p.goto(url+(lang==="en"?"/":`/${lang}/`));
    await p.getByTestId("button-printer-picker").click();
    const search=p.getByTestId("input-printer-search");
    const ids=async q=>{await search.fill(q);await p.waitForTimeout(150);return (await p.locator('[cmdk-item][data-testid^="option-printer-"]').evaluateAll(n=>n.map(e=>e.dataset.testid.slice(15))));};
    for(const [q,id] of Object.entries(first)){
      const r=await ids(q);if(id==="bambu-lab-x1-carbon"&&!r.includes(id)) continue; // fixture only if catalog has it
      assert.equal(r[0],id,`${lang} ${width} "${q}" first: ${r.slice(0,4)}`);
    }
    for(const [q,want] of Object.entries(found)){const r=await ids(q);for(const w of want) assert.ok(r.includes(w),`${q} finds ${w}`);}
    await ids("K1C");await search.press("Enter");
    assert.match(await p.getByTestId("button-printer-picker").innerText(),/K1C/);assert.doesNotMatch(await p.getByTestId("button-printer-picker").innerText(),/CFS/);
    await p.getByTestId("button-printer-picker").click();
    await search.fill("NoCatalogFixture731");
    await p.getByTestId("button-request-printer").filter({visible:true}).first().waitFor();
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.deepEqual(posts,[]);await p.close();
  }
  console.log("PASS search ranking: exact and whole-word matches first, same printers found, request form on no match (en/es/de/fr, 390/1280 px)");
}finally{await b.close();await srv.close()}
