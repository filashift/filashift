// Run against a local build: node scripts/check-bed-fit-preview.mjs x1c_paint.3mf
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {preview} from "vite";
import {fixture} from "./quarter-turn-fixture.mjs";
import {readFileSync} from "node:fs";
const file=process.argv[2]; assert.ok(file);
const server=await preview({configFile:false,build:{outDir:"dist/public"},preview:{host:"127.0.0.1",port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome`});
try {
  for(const [printer,over] of [["voron-0-1",true],["wondermaker-zr",false]]) {
    const page=await browser.newPage({serviceWorkers:"block"});
    await page.addInitScript(()=>{window.__PRERENDER=true;});
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?printer=${printer}`);
    await page.getByTestId("input-file").setInputFiles(file);
    const panel=page.getByTestId("preflight");
    await panel.getByText(over?/Exceeds the bed/:/Within the bed rectangle/).first().waitFor();
    assert.equal(await panel.getByTestId("bed-fit-next-step").count(), over?1:0);
    if(over) assert.match(await panel.getByTestId("bed-fit-next-step").innerText(),/Arrange or move some to another plate/);
    await page.close();
  }
  console.log("Preflight: same project offers full-size recovery on Voron; no bed warning on ZR.");
  const yes="A 90° turn puts this footprint inside the bed rectangle. Rotate the layout in your slicer and check clearances.";
  const no="A 90° turn alone is not enough. For separate parts, try Arrange or move some to another plate.";
  const unknown="Footprint not verified; check fit in your slicer.";
  for(const lang of ["en","es","de","fr"]){
    const dict=lang==="en"?{}:JSON.parse(readFileSync(`client/src/lib/${lang}.json`,"utf8"));
    const t=k=>lang==="en"?k:dict[k];
    for(const width of [390,1280]){
      const page=await browser.newPage({viewport:{width,height:844},serviceWorkers:"block"});
      await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?lang=${lang}&printer=anycubic-4max-pro`);
      const upload=(plates,unit)=>page.getByTestId("input-file").setInputFiles({name:"plates.3mf",mimeType:"application/octet-stream",buffer:Buffer.from(fixture(plates,unit))});
      await upload([[180,240],[260,280],[205,270],[205.01,270],[240,180]]);
      const panel=page.getByTestId("preflight").first();
      const rows=panel.locator("li");
      await rows.nth(4).waitFor();
      for(const [i,hint] of [yes,no,yes,no,null].entries()){
        const next=rows.nth(i).getByTestId("bed-fit-next-step");
        if(hint) assert.equal(await next.innerText(),t(hint)); else assert.equal(await next.count(),0);
      }
      // Existing summary remains keyboard operable; no extra control to read the hint.
      const summary=panel.locator("summary"); await summary.focus(); await page.keyboard.press("Enter");
      assert.equal(await panel.evaluate(d=>d.open),false); await page.keyboard.press("Enter");
      assert.equal(await panel.evaluate(d=>d.open),true);
      await page.getByTestId("button-printer-picker").click();
      await page.getByTestId("input-printer-search").fill("Voron 0.1");
      await page.getByTestId("option-printer-voron-0-1").first().click();
      await rows.first().getByText(t(no),{exact:true}).waitFor();
      // Without verified millimeter geometry and no saved footprint, keep unknown.
      await upload([[18,24]],"centimeter");
      const unverified=page.getByTestId("preflight").filter({hasText:t(unknown)});
      await unverified.waitFor(); assert.equal(await unverified.getByTestId("bed-fit-next-step").count(),0);
      await page.close();
    }
    console.log(`${lang}: normal, turn, exact, just over, neither, unknown, multi-plate, target change and keyboard passed at both widths.`);
  }
} finally {await browser.close(); await server.close();}
