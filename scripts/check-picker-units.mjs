// Local, read-only journey. Never submit the request form or post project data.
import assert from "node:assert/strict";
import {preview} from "vite";
import {chromium} from "playwright-core";
const srv=await preview({configFile:false,build:{outDir:"dist/public"},preview:{host:"127.0.0.1",port:0}});
const url=`http://127.0.0.1:${srv.httpServer.address().port}`;
const b=await chromium.launch({executablePath:process.env.CHROME||`${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome`});
try{
  for(const [lang,one,multi] of [["en","1 filament","4 slots"],["de","1 Filament","4 Slots"],["es","1 filamento","4 ranuras"],["fr","1 filament","4 emplacements"]]){
    const p=await b.newPage({viewport:{width:lang==="en"?1280:375,height:820},serviceWorkers:"block"}),posts=[];
    await p.route("**/*",r=>{if(r.request().method()==="POST"){posts.push(r.request().url());return r.abort()}return r.continue()});
    await p.addInitScript(()=>window.__PRERENDER=true);
    await p.goto(url+(lang==="en"?"/":`/${lang}/`));
    const picker=p.getByTestId("button-printer-picker"),search=p.getByTestId("input-printer-search");
    await picker.click();await search.fill("Prusa MINI");
    const mini=p.getByTestId("option-printer-prusa-mini");const before=process.env.BASELINE==="1";
    await mini.waitFor();let t=await mini.innerText();console.log(lang,t.trim().replace(/\s+/g," "));
    if(before){assert.match(t,/180×180 · 1/);}else{assert.ok(t.includes("180×180 mm"));assert.ok(t.includes(one));}
    await mini.click();assert.ok((await picker.innerText()).includes("Prusa MINI"));
    await picker.click();await search.fill("Snapmaker U1");
    const u=p.getByTestId("option-printer-snapmaker-u1");await u.waitFor();
    if(!before){const s=await u.innerText();assert.ok(s.includes(multi),s);const box=await u.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=p.viewportSize().width+1);}
    await search.fill("NoCatalogFixture731");await p.getByTestId("button-request-printer").filter({visible:true}).first().click();
    const m=p.getByTestId("input-request-model");await m.waitFor();assert.equal(await m.inputValue(),"NoCatalogFixture731");assert.deepEqual(posts,[]);
    await p.close();
  }
}finally{await b.close();await srv.close()}
