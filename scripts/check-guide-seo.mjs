// Run against production or a path-routed local preview: BASE=https://filashift.com node scripts/check-guide-seo.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { assertX1AmsWarning } from "./assert-x1-ams-warning.mjs";
const base = process.env.BASE || "https://filashift.com";
const browser = await chromium.launch({executablePath: process.env.CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome`});
try {
  const ctx = await browser.newContext({serviceWorkers:"block"});
  if (["localhost","127.0.0.1"].includes(new URL(base).hostname)) {
    await ctx.addInitScript(() => { window.__PRERENDER = true; });
  }
  const page = await ctx.newPage();
  // Exercise the cleanup path even on Chromium versions where scrollTo returns void.
  await page.addInitScript(()=>{const scroll=window.scrollTo.bind(window);window.scrollTo=(...args)=>{scroll(...args);return Promise.resolve();};});
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const results = await (await ctx.request.get(`${base}/profiles/tested.json`)).json();
  const count = Object.values(results.printers).filter(r => r.ok).length;
  const sitemap = await (await ctx.request.get(`${base}/sitemap.xml`)).text();
  const X = {
    en: {width:1280, h1:/buying guide/, note:/import 3MF projects/, group:/between slicers and printers/, limit:"size limit", expand:/expand beyond/},
    es: {width:375, h1:/filamento/, note:/importar proyectos 3MF/, group:/entre laminadores e impresoras/, limit:"límite de tamaño", expand:/descomprimirse/},
    de: {width:320, h1:/Kaufberatung/, note:/3MF-Projekte importieren/, group:/zwischen Slicern und Druckern/, limit:"Größenbegrenzung", expand:/entpackt/},
    fr: {width:390, h1:/Guide d'achat/, note:/importer des projets 3MF/, group:/entre trancheurs et imprimantes/, limit:"limite de taille", expand:/décompressés/},
  };
  for (const lang of ["en", "es", "de", "fr"]) {
    // every language has its own URL prefix (/es/, /de/, /fr/), so links need no ?lang=
    const x = X[lang], P = lang==="en" ? "" : `/${lang}`;
    await page.setViewportSize({width:x.width,height:850});
    await page.goto(`${base}${P}/guides`);
    const groups = page.locator('[data-testid="list-guides"] section');
    // The prerendered tiles have no click handler until React hydrates, and hydration can briefly replace the
    // guide list; wait for hydration first so counts and early clicks are not lost.
    await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="topic-mesh"]');return !!el&&Object.keys(el).some(k=>k.startsWith("__reactProps"));});
    await page.waitForFunction(()=>document.querySelectorAll('[data-testid="list-guides"] section').length===3,null,{timeout:15000}).catch(()=>{});
    assert.equal(await groups.count(),3);
    assert.equal(await groups.nth(0).locator("li").count(),1);
    assert.equal(await groups.nth(1).locator("li").count(),10);
    for (const id of ["mesh","project","shop"]) {
      const tile=page.getByTestId(`topic-${id}`);
      const count=await page.locator(`#guides-${id} li a`).count();
      assert((await tile.innerText()).includes(String(count)));
      await tile.click();
      assert.equal(await page.evaluate(()=>document.activeElement.id),`guides-${id}`);
    }
    await groups.nth(2).locator("li a").click();
    const cards = page.locator("article section[id]");
    await cards.first().waitFor();
    assert.equal(await cards.count(),5);
    await assertX1AmsWarning(page.getByRole("region",{name:"Bambu Lab X1 Carbon",exact:true}),lang);
    assert.equal(await cards.first().locator("h2").innerText(),"Flashforge Creator 5 Pro");
    const jumps=page.locator("article nav button");
    assert.equal(await jumps.count(),5);
    await jumps.last().click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),"snapmaker-u1");
    assert.match(await page.locator("article h1").innerText(),x.h1);
    assert(sitemap.includes("/guides/filament-buying-guide-five-printers</loc>"));
    const note = page.getByTestId("guide-editorial-note");
    assert.match(await note.innerText(),/ElegooSlicer.*Anycubic Slicer Next/);
    assert.match(await note.innerText(),x.note);
    assert.equal(await note.locator("a").getAttribute("href"),`${P}/guides/flashforge-creality-to-bambu`);
    const buyingDate = await page.locator("article time").getAttribute("datetime");
    assert.equal(JSON.parse(await page.locator("#ld-guide").textContent())["@graph"][0].dateModified,buyingDate);
    assert(sitemap.includes(`/guides/filament-buying-guide-five-printers</loc><lastmod>${buyingDate}</lastmod>`));
    assert(await page.locator("article").evaluate(el=>el.scrollWidth<=el.clientWidth));
    for(const [i, material] of ["PLA","PLA","PETG","PETG","PLA"].entries()){
      const card=cards.nth(i);
      assert.match(await card.locator('a[href^="https:"]').first().getAttribute("href"),/^https:/);
      assert.equal(await card.locator(`a[href^="${P}/filament"]`).getAttribute("href"),`${P}/filament?pack=single&d=1.75&f=${material}&t=${material}${i===2?"&feeder=ams":i===4?"&feeder=u1":""}`);
    }
    for(const [i,material] of ["PLA","PLA","PETG","PETG","PLA"].entries()){
      await cards.nth(i).locator(`a[href^="${P}/filament"]`).click();
      await page.getByTestId("offer-1").waitFor();
      // Explicit results URLs must survive reload even with no stored preference.
      await page.evaluate(()=>localStorage.removeItem("filashift-lang"));
      await page.reload();
      await page.getByTestId("offer-1").waitFor();
      assert.equal(await page.locator("html").getAttribute("lang"),lang);
      assert.equal(await page.getByTestId("select-diameter").innerText(),"1.75 mm");
      assert.equal(await page.getByTestId("select-type").innerText(),material);
      assert.match(await page.getByTestId("select-pack").innerText(),/Single spool|Una bobina|Einzelspule|Bobine unique/);
      assert.match(await page.getByTestId("select-sort").innerText(),/Lowest total price|Menor precio total|Niedrigster Gesamtpreis|Prix total le plus bas/);
      await page.goBack();
    }
    await page.goto(`${base}${P}/guides`);
    assert.match(await groups.nth(1).locator("h2").innerText(),x.group);
    await page.goto(`${base}${P}/guides/3mf-to-stl`, {waitUntil:"networkidle"});
    const answer = await page.locator("dt").filter({hasText:x.limit}).locator("+ dd").innerText();
    assert.match(answer,/2 (GB|Go)\b/);
    assert.match(answer,x.expand);
    const date = await page.locator("article time").getAttribute("datetime");
    assert(sitemap.includes(`/guides/3mf-to-stl</loc><lastmod>${date}</lastmod>`));
    await page.goto(`${base}${P}/`, {waitUntil:"networkidle"});
    assert.equal(await page.locator('#ld-faq, [data-testid="faq-0"]').count(),0);
    assert.equal(await page.locator('main #guides, main [data-testid^="home-guide-"]').count(),0);
    assert(await page.getByTestId("nav-guides").isVisible());
    await page.getByTestId("nav-faq").click();
    await page.getByTestId("faq-0").waitFor();
    assert.equal(new URL(page.url()).pathname,`${P}/faq`);
    assert(sitemap.includes("/faq</loc>"));
    await page.waitForFunction(date=>document.querySelector("#ld-faq")?.textContent.includes(date),results.date);
    const faq = JSON.parse(await page.locator("#ld-faq").textContent()).mainEntity;
    assert(faq.some(x=>x.acceptedAnswer.text===answer));
    const record = faq.find(x=>x.acceptedAnswer.text.includes(results.date))?.acceptedAnswer.text;
    assert(record?.includes(String(count)) && Object.values(results.slicers).every(v=>record.includes(v)));
    await page.getByTestId("faq-7").click();
    assert((await page.locator('[data-state=open][role=region]').innerText()).includes(record));
    console.log(`${lang}: guide groups, matching size guidance, editorial date and profile-test evidence passed.`);
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
