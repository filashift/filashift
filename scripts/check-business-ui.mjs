// Run against a local build and a disposable private inbox, never a live host.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {readFileSync,readdirSync} from "node:fs";
import {preview} from "vite";
import {chromium} from "playwright-core";
const server=await preview({configFile:false,build:{outDir:process.argv[2]||"dist/public"},preview:{host:"127.0.0.1",port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROME||process.env.HOME+"/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome"});
const base="http://127.0.0.1:"+server.httpServer.address().port;
try {
  for(const [lang,width] of [["en",1280],["es",390],["de",320],["fr",768]]) {
    const api=spawn("python3",["scripts/test-business-inquiry.py","--browser"],{stdio:["pipe","pipe","inherit"]});
    const p=await browser.newPage({viewport:{width,height:900},serviceWorkers:"block"});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(8000);
    try {
      const {port,folder}=JSON.parse(String((await once(api.stdout,"data"))[0]));
      const files=()=>readdirSync(folder).filter(f=>f.endsWith(".json"));
      let calls=0;
      await p.route("**/api/business-inquiry",async route=>{
        const r=route.request();
        calls++;
        const response=await p.request.post("http://127.0.0.1:"+port+"/api/business-inquiry",
          {data:r.postDataJSON(),headers:{Origin:"https://filashift.com"}});
        assert.equal(response.status(),200);
        // Simulate lost response AFTER the server has accepted the first request.
        if(calls===1) return route.abort();
        await route.fulfill({response});
      });
      await p.addInitScript(()=>{window.__PRERENDER=true});
      const prefix=lang==="en"?"":"/"+lang;
      await p.goto(base+prefix+"/business");
      await p.getByTestId("quote-migration").waitFor();
      const dict=lang==="en"?{}:JSON.parse(readFileSync("client/src/lib/"+lang+".json","utf8"));
      const tr=k=>dict[k]||k;
      assert.equal(await p.locator("h1").innerText(),tr("3MF migration & compatibility testing"));
      const content=await p.locator("main").innerText();
      assert(content.includes("149")&&content.includes("750")&&!content.includes("1499"));
      assert.equal(await p.getByTestId("nav-business").getAttribute("href"),prefix+"/business");
      if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+"/"+lang+".jpg"});
      await p.getByTestId("sample-business-report").click();
      assert((await p.getByRole("dialog").innerText()).includes("94 / 100"));
      await p.keyboard.press("Escape");
      for(const service of ["migration","testing"]) {
        await p.getByTestId("quote-"+service).click();
        const form=p.getByTestId("business-inquiry");
        const field=k=>form.locator('[name="'+k+'"]');
        const submit=form.locator("button[type=submit]");
        assert.equal(await field("service").inputValue(),service);
        assert.equal(await form.locator('input[type=file]').count(),0);
        assert.equal(await form.locator('a[href$="/privacy"]').getAttribute("href"),prefix+"/privacy");
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await submit.click();
        assert.equal(await p.evaluate(()=>document.activeElement.name),"name");
        await field("name").fill("Example Team");
        await field("email").fill("bad");
        await submit.click();
        assert.equal(await p.evaluate(()=>document.activeElement.name),"email");
        await field("email").fill("fiction@example.org");
        await field("message").fill("A sample library");
        if(service==="migration") {
          await field("service").selectOption("testing");
          await field("service").selectOption("migration");
          await field("projects").fill("0");
          await submit.click();
          assert.equal(await p.evaluate(()=>document.activeElement.name),"projects");
          await field("projects").fill("");
          if(process.env.SHOTS) await p.screenshot({path:process.env.SHOTS+"/"+lang+"-form.jpg"});
          await submit.evaluate(el=>{el.click();el.click()});
          await form.locator('a[href^="mailto:"]').waitFor();
          assert.equal(calls,1);
          assert.equal(await field("message").inputValue(),"A sample library");
          assert.equal(files().length,1);
        } else await field("projects").fill("42");
        await submit.focus();
        await p.keyboard.press("Enter");
        const receipt=await p.getByTestId("business-receipt").innerText();
        const saved=files().map(f=>JSON.parse(readFileSync(folder+"/"+f,"utf8"))).find(x=>x.inquiry.service===service);
        assert(saved && receipt.includes(saved.id) && saved.inquiry.language===lang);
        assert.equal(saved.inquiry.projects,service==="testing"?"42":undefined);
      }
      assert.equal(files().length,2);
      assert.equal(calls,3);
      await p.goto(base+prefix+"/contact");
      await p.getByTestId("link-contact-business").click();
      await p.getByTestId("quote-testing").waitFor();
      assert.equal(new URL(p.url()).pathname,prefix+"/business");
      await p.goto(base+prefix+"/privacy");
      await p.getByText(tr("Business inquiries"),{exact:true}).first().waitFor();
      const retention="We delete the original inquiry from the private queue six months after receipt. This period does not apply to invoices or accounting records.";
      if(lang!=="en") assert.notEqual(tr(retention),retention);
      await p.getByText(tr(retention),{exact:true}).first().waitFor();
      assert.deepEqual(errors,[]);
      console.log("PASS",lang,width,"both services, validation, retry, keyboard, reference and private storage");
    } finally {api.stdin.end();await p.close()}
  }
} finally {await browser.close();server.httpServer.close()}
