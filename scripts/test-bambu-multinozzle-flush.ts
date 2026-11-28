// npx tsx scripts/test-bambu-multinozzle-flush.ts [source.3mf]
// Bambu Studio multi-nozzle printers need one flush matrix and one flush multiplier per nozzle.
import { readFileSync, readdirSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { analyze, convert, defaultMapping, targetFamily } from "../client/src/engine/engine";
const src = process.argv[2] || "/tmp/x1c_painted_pla.3mf";
const bytes = new Uint8Array(readFileSync(src));
let multi = 0, single = 0;
const fail: string[] = [];
for (const f of readdirSync("client/public/profiles").filter((x) => x.endsWith(".json"))) {
  const P = JSON.parse(readFileSync(`client/public/profiles/${f}`, "utf8"));
  if (!P?.machine || !P.slots || targetFamily(P) !== "bambu") continue;
  const L = analyze(bytes, "src.3mf");
  const r = convert(L, P, { map: defaultMapping(L.analysis, P.slots), keepSpeeds: false, recenter: true });
  const c = JSON.parse(strFromU8(unzipSync(r.bytes)["Metadata/project_settings.config"]));
  const n = c.filament_colour.length, m = c.flush_volumes_matrix.length;
  if (P.extruders > 1) {
    multi++;
    if (m !== P.extruders * n * n || c.flush_multiplier?.length !== P.extruders) fail.push(`${f}: matrix ${m}, multiplier ${JSON.stringify(c.flush_multiplier)}, want ${P.extruders}x${n}x${n}`);
  } else {
    single++;
    if (m !== n * n) fail.push(`${f}: single-nozzle matrix ${m}, want ${n * n}`);
  }
}
if (fail.length || !multi) { console.log("FAIL Bambu multi-nozzle flush:\n" + fail.join("\n")); process.exit(1); }
console.log(`PASS Bambu multi-nozzle flush: ${multi} multi-nozzle profiles carry one matrix and multiplier per nozzle; ${single} single-nozzle profiles unchanged.`);
