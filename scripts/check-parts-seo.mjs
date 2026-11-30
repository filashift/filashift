// Inspect final prerendered HTML, not the DOM after the application has run.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const names={
  en:["Parts for your printer","Filament prices","Guides"],
  es:["Piezas para tu impresora","Precios de filamento","Guías"],
  de:["Ersatzteile für deinen Drucker","Filamentpreise","Anleitungen"],
  fr:["Pièces pour votre imprimante","Prix du filament","Guides"],
};
const titles=new Set(),descs=new Set(), allNotes=new Map();
for(const [lang,labels] of Object.entries(names)){
  const base=lang==="en"?"":`/${lang}`;
  for(const [i,route] of ["parts","filament","guides"].entries()){
    const html=readFileSync(`dist/public${base}/${route}/index.html`,"utf8");
    const title=html.match(/<title>(.*?)<\/title>/s)?.[1],description=html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    assert.ok(title&&description);assert.ok(!titles.has(title)&&!descs.has(description),`${lang}/${route}: repeated metadata`);titles.add(title);descs.add(description);
    const graphs=[...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)].flatMap(m=>{const v=JSON.parse(m[1]);return v["@graph"]||[v]});
    const trails=graphs.filter(v=>v["@type"]==="BreadcrumbList");assert.equal(trails.length,1);
    const home=`https://filashift.com${base}/`, page=home+route;
    assert.deepEqual(trails[0].itemListElement,[
      {"@type":"ListItem",position:1,name:"FilaShift",item:home},
      {"@type":"ListItem",position:2,name:labels[i],item:page},
    ]);
    assert.ok(html.includes(`rel="canonical" href="${page}"`));
    if(route==="parts"){
      const notes=new Map([...html.matchAll(/data-buying-note="([^"]+)"[^>]*>([^<]+)</g)].map(m=>[m[1],m[2]]));
      for(const key of ["nozzle","plate","tube","hotend","dryer","clean","adhesion","kit"]){
        assert.ok(notes.get(key)?.length>45,`missing buying note: ${lang}/${key}`);
        const seen=allNotes.get(key)||new Set();assert.ok(!seen.has(notes.get(key)));seen.add(notes.get(key));allNotes.set(key,seen);
      }
    }
  }
}
console.log("PASS: 12 unique title/description pairs, 12 localized breadcrumb lists with canonical destinations, distinct buying notes in all four languages.");
