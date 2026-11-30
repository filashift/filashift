// Header version number opens the footer release notes in place (no navigation) on desktop and phone, all four languages.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
const server = process.env.BASE ? null : await preview({configFile:false,build:{outDir:"dist/public"},preview:{host:"127.0.0.1",port:0}});
const base = process.env.BASE || `http://127.0.0.1:${server.httpServer.address().port}`;
const browser = await chromium.launch({executablePath:process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome`});
try {
  for (const [lang,w,path] of [["",1280,"/"],["/es",390,"/parts"],["/de",1280,"/filament"],["/fr",390,"/guides"]]) {
    const ctx = await browser.newContext({viewport:{width:w,height:800},serviceWorkers:"block"});
    if (server) await ctx.addInitScript(()=>{window.__PRERENDER=true;});
    const p = await ctx.newPage(), errs=[]; p.on("pageerror",e=>errs.push(e.message));
    await p.goto(`${base}${lang}${path}`);
    const v = p.getByTestId("app-version"); await v.waitFor();
    assert.match(await v.innerText(), /^v\d+\.\d+/);
    // Production pages are long and have lazily rendered sections whose height changes while scrolling
    // past them (data-backed tables, content-visibility). Simulate that so the scroll must keep re-aligning.
    await p.evaluate(()=>{const f=document.querySelector("footer"), box=document.createElement("div");
      for(let i=0;i<40;i++){const s=document.createElement("section");s.style.cssText="content-visibility:auto;contain-intrinsic-size:auto 20px";const d=document.createElement("div");d.style.height="300px";s.appendChild(d);box.appendChild(s);}
      f.parentNode.insertBefore(box,f);});
    const before = p.url();
    assert.equal(await p.evaluate(()=>document.getElementById("release-notes").open), false);
    await v.click();
    await p.waitForFunction(()=>{const d=document.getElementById("release-notes"),h=document.querySelector("header");
      if(!d?.open) return false; const t=d.getBoundingClientRect().top; return t>=h.getBoundingClientRect().bottom-1 && t<innerHeight;});
    assert.equal(p.url(), before);
    assert.ok(await p.getByTestId("release-notes-latest").isVisible());
    assert.ok(await p.getByTestId("release-notes-patches").isVisible());
    assert.ok(await p.getByTestId("release-notes-3-1").isVisible());
    assert.deepEqual(errs, []);
    await ctx.close();
  }
  console.log("PASS version link opens release notes: en 1280, es 390, de 1280, fr 390");
} finally { await browser.close(); await server?.httpServer.close(); }
