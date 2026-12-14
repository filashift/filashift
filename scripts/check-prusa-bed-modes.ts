// PSPAUSE-02: PrusaSlicer slices each bed on its own and ignores colour changes when the bed's tool mode
// differs from the mode stored for it. Multi-tool PrusaSlicer output therefore writes a mode per bed:
// a bed printed with one tool is MultiAsSingle and its colour changes name that tool. Single-tool printers
// and single-bed projects keep the project-wide mode.
// npx tsx scripts/check-prusa-bed-modes.ts
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { analyze, convert, defaultMapping } from "../client/src/engine/engine";
import { selectPlates } from "../client/src/engine/plate-select";
import { readFileSync } from "node:fs";
import { loadPrusa } from "./prusa-data";
import { nameplateThreePlates, PAUSE_Z } from "./plate-fixture";

type Bed = { bed: number; mode: string; codes: { z: number; type: number; ext: number }[] };
const beds = (bytes: Uint8Array): Bed[] => {
  const z = unzipSync(bytes);
  const x = z["Metadata/Prusa_Slicer_custom_gcode_per_print_z.xml"];
  if (!x) return [];
  return [...strFromU8(x).matchAll(/<custom_gcodes_per_print_z bed_idx="(\d+)">([\s\S]*?)<\/custom_gcodes_per_print_z>/g)].map((m) => ({
    bed: +m[1],
    mode: /<mode value="([^"]+)"/.exec(m[2])![1],
    codes: [...m[2].matchAll(/<code print_z="([^"]+)" type="(\d+)" extruder="(\d+)"/g)].map((c) => ({ z: +c[1], type: +c[2], ext: +c[3] })),
  }));
};
// bed tools from the written objects: object extruder, else part extruders
const L = analyze(nameplateThreePlates(), "nameplate3.3mf");
assert.ok(!L.analysis.error, L.analysis.error);
const run = (id: string) => {
  const P = JSON.parse(readFileSync(`client/public/profiles/${id}.json`, "utf8"));
  const prusa = loadPrusa(id);
  assert.ok(prusa, `${id}: native PrusaSlicer data`);
  return convert(L, P, { map: defaultMapping(L.analysis, P.slots), keepSpeeds: false, recenter: true, output: "prusa", prusa });
};
let checks = 0;
// fixture: bed 1 = base (tool 1) + lettering (tool 2), bed 2 = base only, bed 3 = lettering only
for (const id of ["prusa-xl-5t", "prusa-xl-2t", "prusa-core-one-mmu3", "prusa-mk4s-mmu3"]) {
  const B = beds(run(id).bytes);
  assert.deepEqual(B.map((b) => b.bed), [0, 1, 2], `${id}: one pause block per bed`);
  assert.deepEqual(B.map((b) => b.mode), ["MultiExtruder", "MultiAsSingle", "MultiAsSingle"], `${id}: per-bed tool mode`);
  assert.deepEqual(B.map((b) => b.codes.map((c) => c.z)), PAUSE_Z.map((z) => [z]), `${id}: pause heights kept`);
  assert.equal(B[1].codes[0].ext, 1, `${id}: bed 2 colour change names the base tool`);
  assert.equal(B[2].codes[0].ext, 2, `${id}: bed 3 colour change names the lettering tool`);
  checks += 5;
}
for (const id of ["prusa-mk4s", "prusa-core-one"]) {
  const B = beds(run(id).bytes);
  assert.deepEqual(B.map((b) => b.mode), ["SingleExtruder", "SingleExtruder", "SingleExtruder"], `${id}: single-tool printer keeps SingleExtruder`);
  assert.ok(B.every((b) => b.codes.every((c) => c.ext === 1)), `${id}: colour changes on tool 1`);
  checks += 2;
}
// one bed (plate 3 only, printed with one tool): project-wide mode as before
{
  const one = selectPlates(L, [3]).loaded;
  const P = JSON.parse(readFileSync("client/public/profiles/prusa-xl-5t.json", "utf8"));
  const r = convert(one, P, { map: defaultMapping(one.analysis, P.slots), keepSpeeds: false, recenter: true, output: "prusa", prusa: loadPrusa("prusa-xl-5t") });
  const B = beds(r.bytes);
  assert.equal(B.length, 1, "single bed: one block");
  assert.notEqual(B[0].mode, "SingleExtruder", "single bed on XL: multi-tool mode");
  checks += 2;
}
console.log(`check-prusa-bed-modes: ${checks} checks passed`);
