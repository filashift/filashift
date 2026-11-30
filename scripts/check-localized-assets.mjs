// Validate the emitted HTML as a crawler sees it, without running the inline base-tag script.
import assert from "node:assert/strict";
import {readdir,readFile,stat} from "node:fs/promises";
import path from "node:path";
const root=path.resolve("dist/public"), sample="/samples/filashift-nameplate.3mf";
async function* pages(dir){for(const e of await readdir(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())yield* pages(f);else if(f.endsWith(".html"))yield f;}}
let checked=0;
for(const l of ["","es","de","fr"]){
  const html=await readFile(path.join(root,l,"index.html"),"utf8");
  assert.ok(html.includes(`href="${sample}"`),`missing root sample download: /${l}`);
  if(!l)continue;
  for await(const file of pages(path.join(root,l))){
    const html=await readFile(file,"utf8");checked++;
    for(const m of html.matchAll(/\b(?:href|src)=["']([^"']+)["']/g)){
      assert.doesNotMatch(m[1],/^(?:\.\/|(?:\/(?:es|de|fr)\/)?(?:samples|profiles)\/)/,`${file}: misplaced asset ${m[1]}`);
      if(/^\/(?:samples|profiles)\//.test(m[1]))assert.ok((await stat(path.join(root,m[1]))).isFile(),`missing ${m[1]}`);
    }
  }
}
const bytes=await readFile(path.join(root,sample));assert.equal(bytes.readUInt32LE(),0x04034b50,"expected a 3MF ZIP, not a fallback HTML page");
console.log(`PASS: sample on four homepages; asset paths in ${checked} localized HTML files.`);
