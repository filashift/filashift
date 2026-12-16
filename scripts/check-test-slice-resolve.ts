import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { resolveTestSlice } from "../client/src/engine/test-slice-resolve";
import { analyze, convert, defaultMapping } from "../client/src/engine/engine";

const library = JSON.parse(readFileSync("wasm/orca-slice/system-presets.json", "utf8"));
const path = "Metadata/project_settings.config";
const profile = (id: string) => JSON.parse(readFileSync("client/public/profiles/" + id + ".json", "utf8"));
const p = profile("snapmaker-u1");
const c = {
  printer_settings_id: p.machine, print_settings_id: p.defaultProcess,
  filament_settings_id: [p.filaments.PLA.name, p.filaments.PETG.name],
  different_settings_to_system: ["layer_height", "filament_cost", "filament_flow_ratio", "machine_end_gcode"],
  layer_height: "0.19", wall_loops: "99", machine_start_gcode: "stale", machine_end_gcode: "keep",
  filament_cost: ["88", "77"], filament_flow_ratio: ["0.81", "0.84"], filament_colour: ["#112233", "#778899"]
};
const input = zipSync({[path]: strToU8(JSON.stringify(c)), "3D/3dmodel.model": strToU8("model")});
const original = input.slice(), savedProfile = JSON.stringify(p);
const z = unzipSync(resolveTestSlice(input, p, library));
const after = JSON.parse(strFromU8(z[path]));
assert.deepEqual(input, original);
assert.equal(JSON.stringify(p), savedProfile);
assert.equal(strFromU8(z["3D/3dmodel.model"]), "model");
assert.equal(after.layer_height, "0.19");
assert.equal(after.wall_loops, p.processes.find((x: any) => x.name === p.defaultProcess).values.wall_loops);
assert.equal(after.machine_start_gcode, p.machineValues.machine_start_gcode);
assert.equal(after.machine_end_gcode, "keep");
assert.deepEqual(after.filament_cost, ["88", p.filaments.PETG.values.filament_cost[0]]);
assert.deepEqual(after.filament_flow_ratio, [p.filaments.PLA.values.filament_flow_ratio[0], "0.84"]);
assert.deepEqual(after.filament_colour, c.filament_colour);
assert.throws(() => resolveTestSlice(input, profile("flashforge-ad5x"), library), /does not match/);

const L = analyze(new Uint8Array(readFileSync("client/public/samples/filashift-nameplate.3mf")), "sample.3mf");
for (const id of ["bambu-lab-h2d", "creality-k1c-cfs-c"]) {
  const P = profile(id);
  const {bytes} = convert(L, P, { map: defaultMapping(L.analysis, P.slots), keepSpeeds: false, recenter: true });
  const before = bytes.slice();
  const from = JSON.parse(strFromU8(unzipSync(bytes)[path]));
  const to = JSON.parse(strFromU8(unzipSync(resolveTestSlice(bytes, P, library))[path]));
  assert.deepEqual(bytes, before);
  if (id === "bambu-lab-h2d") {
    assert.match(from.machine_start_gcode, /initial_no_support_nozzle_id/);
    assert.doesNotMatch(to.machine_start_gcode, /initial_no_support_nozzle_id/);
  } else {
    assert.equal(Number(from.prime_tower_width), 60);
    assert.equal(to.prime_tower_width, from.prime_tower_width);
  }
}
for (const model of ["h3c","p3c"]) for (const suffix of ["","-n02","-n06","-n08"]) {
  const id = "bambu-lab-" + model + suffix;
  const P = profile(id);
  assert.equal(library.profiles[P.machine].exportId, id);
  const {bytes} = convert(L, P, {map:defaultMapping(L.analysis,P.slots),keepSpeeds:false,recenter:true});
  const before = bytes.slice();
  const test = JSON.parse(strFromU8(unzipSync(resolveTestSlice(bytes,P,library))[path]));
  assert.equal(test.printer_settings_id,P.machine);
  assert.equal(test.machine_start_gcode,P.machineValues.machine_start_gcode);
  assert.deepEqual(bytes,before);
  assert.throws(()=>resolveTestSlice(bytes,{...P,id:"mismatch"},library),/No matching/);
}
console.log("PASS test-copy isolation, preset refresh, per-slot overrides, Bambu template and adjusted tower");
