// Read-only catalog check: printer names shown to makers have no "_" joiners,
// while the slicer-facing printer_model and machine strings stay exactly as the vendor profile has them.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const index=JSON.parse(readFileSync("client/public/profiles/index.json","utf8"));
let joined=0;
for(const p of index){
  assert.ok(!p.model.includes("_"),`${p.id}: model "${p.model}"`);
  assert.ok(!p.short.includes("_"),`${p.id}: short "${p.short}"`);
  const full=JSON.parse(readFileSync(`client/public/profiles/${p.id}.json`,"utf8"));
  assert.equal(full.model,p.model,p.id);
  assert.equal(full.machine,p.machine,p.id);
  if(full.printer_model.includes("_")){joined++;assert.equal(full.printer_model.replace(/_/g," "),full.model,p.id);}
}
assert.ok(joined>0,"expected at least one vendor name with a _ joiner to exercise the rule");
console.log(`${index.length} catalog names checked; ${joined} keep a _ in printer_model only.`);
