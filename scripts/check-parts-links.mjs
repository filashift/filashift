// Read-only ops check. No affiliate clicks: validate tags locally and probe only
// bare, untagged /dp/ URLs. A blocked Amazon probe is unknown, not a dead ASIN.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const base=process.env.BASE, timeout={signal:AbortSignal.timeout(15000)};
async function get(url){const r=await fetch(url,{signal:AbortSignal.timeout(15000)});assert.ok(r.ok,`${url}: ${r.status}`);return r.json()}
const cfg=base?await get(`${base}/data/config.json`):{amazonTag:"test-20"};
const catalog=base?await get(`${base}/${cfg.partsCatalogExternal?"data/printer-parts.json":"parts-guide.json"}`):JSON.parse(await readFile("client/public/parts-guide.json"));
const printers=base?await get(`${base}/profiles/index.json`):JSON.parse(await readFile("client/public/profiles/index.json"));
const ids=new Set(printers.map(p=>p.id));
for(const alt of [cfg.amazonPartsReportTag,cfg.amazonPartsPageTag])assert.match(alt||cfg.amazonTag||"",/^[A-Za-z0-9-]+-\d+$/,"missing/invalid placement tag");
const keys=Object.keys(catalog.categories), asins=new Set();
assert.equal(catalog.version,1);assert.ok(keys.length>=8&&keys.length<=10);
for(const key of catalog.common)assert.ok(keys.includes(key)&&catalog.categories[key]?.trim(),"invalid category");
for(const [family,rules] of Object.entries(catalog.families)){
  assert.ok([...ids].some(id=>id===family||id.startsWith(family+"-")),`unmatched family ${family}`);
  for(const [key,q] of Object.entries(rules))assert.ok(keys.includes(key)&&q.trim(),`invalid ${family}/${key}`);
}
for(const [id,parts] of Object.entries(catalog.models)){
  assert.ok(ids.has(id),`unmatched printer ${id}`);
  for(const [key,p] of Object.entries(parts)){
    assert.ok(keys.includes(key));assert.match(p.asin,/^[A-Z0-9]{10}$/);assert.match(p.source,/^https:\/\/[^/]+\/\S+/);asins.add(p.asin);
  }
}
for(const asin of asins){
  const url=`https://www.amazon.com/dp/${asin}`;
  try{
    const r=await fetch(url,{method:"HEAD",redirect:"manual",signal:timeout.signal});
    if([404,410].includes(r.status)){console.error(`DEAD ${asin}: ${r.status}`);process.exitCode=1}
    else if(r.status!==200)console.warn(`VERIFY manually ${asin}: ${r.status} (not proof of unavailability)`);
  }catch{console.warn(`VERIFY manually ${asin}: no response`)}
}
console.log(`${keys.length} categories, ${ids.size} printers, ${asins.size} distinct ASINs; placement tags checked.`);
