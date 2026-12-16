// COMP-01 engine check: npx tsx scripts/check-ready-checks.ts
// The ready-to-slice checks in the download summary must agree with the conversion report:
// a "check" always has a warning behind it, every warning sets at least one check, and the
// converted file itself is not affected. Fixtures come from the repo's own nameplate sample.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { analyze, convert, defaultMapping } from "../client/src/engine/engine";
import type { CheckId, ConvertReport } from "../client/src/engine/types";
import { loadPrusa } from "./prusa-data";

const IDS: CheckId[] = ["bed", "slots", "nozzle", "limits", "temps", "plate"];
const prof = (id: string) => JSON.parse(readFileSync(`client/public/profiles/${id}.json`, "utf8"));

// the sample as a Bambu Studio project (two colors, PLA)
const sample = analyze(new Uint8Array(readFileSync("client/public/samples/filashift-nameplate.3mf")), "filashift-nameplate.3mf");
const A1 = prof("bambu-lab-a1");
const base = convert(sample, A1, { map: defaultMapping(sample.analysis, A1.slots), keepSpeeds: false, recenter: true }).bytes;

function variant(edit: (S: any, z: Record<string, Uint8Array>) => void): Uint8Array {
  const z = unzipSync(base);
  const S = JSON.parse(strFromU8(z["Metadata/project_settings.config"]));
  edit(S, z);
  z["Metadata/project_settings.config"] = strToU8(JSON.stringify(S, null, 4));
  return zipSync(z);
}
// 8× larger model: too big for the Voron 0.1 and Prusa MINI beds
const big = variant((_S, z) => {
  z["3D/3dmodel.model"] = strToU8(strFromU8(z["3D/3dmodel.model"]).replace(/(<item\b[^>]*transform=")([^"]*)"/g, (_m, a, t) => {
    const v = t.split(" ").map(Number); for (const i of [0, 4, 8]) v[i] *= 8; return `${a}${v.join(" ")}"`;
  }));
});
// slot 2 becomes PETG at 250 °C next to PLA at 220 °C on one nozzle
const mixed = variant((S) => {
  S.filament_type = ["PLA", "PETG"];
  S.nozzle_temperature = ["220", "250"];
  S.nozzle_temperature_initial_layer = ["220", "250"];
  S.filament_settings_id = [S.filament_settings_id[0], "Generic PETG @BBL A1"];
});

type Case = [string, Uint8Array, string, Partial<Record<CheckId, string>>];
const cases: Case[] = [
  // Shared PLA accepts the sample temperature and supplies the bed temperature.
  ["sample", base, "flashforge-creator-5-pro", {}],
  ["sample", base, "snapmaker-u1", {}],
  ["over limit", variant(s => { s.nozzle_temperature = ["250", "250"]; }), "flashforge-creator-5-pro", { limits: "adjusted" }],
  ["unknown bed", variant(s => { s.curr_bed_type = "Unknown Plate"; }), "snapmaker-u1", { plate: "check" }],
  ["sample", base, "bambu-lab-a1-n06", { nozzle: "adjusted" }],
  ["sample", base, "voron-0-1", { slots: "adjusted" }],
  ["sample", base, "anycubic-kobra-s1-max-n025", { nozzle: "adjusted" }],
  // the MK4S has one slot, so the two colors merge (PrusaSlicer output)
  ["sample", base, "prusa-mk4s+prusa", { slots: "adjusted" }],
  ["big", big, "voron-0-1", { bed: "check", slots: "adjusted" }],
  ["big", big, "prusa-mini+prusa", { bed: "check", slots: "adjusted" }],
  ["mixed", mixed, "anycubic-kobra-s1-max", { temps: "check" }],
  // PrusaSlicer has no single-nozzle temperature check, so native PrusaSlicer output never flags it
  // (one slot: PLA and PETG now share it, which is its own check)
  ["mixed", mixed, "prusa-mk4s+prusa", { temps: "pass", slots: "check" }],
];
let n = 0;
for (const [label, bytes, pid0, expect] of cases) {
  const pid = pid0.replace(/\+prusa$/, ""), prusa = pid0.endsWith("+prusa") ? loadPrusa(pid) : undefined;
  const L = analyze(bytes, `${label}.3mf`);
  assert.ok(!L.analysis.error, L.analysis.error);
  const P = prof(pid);
  const r = convert(L, P, { map: defaultMapping(L.analysis, P.slots), keepSpeeds: false, recenter: true, ...(prusa ? { output: "prusa" as const, prusa } : {}) });
  const c = r.report.checks as NonNullable<ConvertReport["checks"]>;
  assert.deepEqual(Object.keys(c).sort(), [...IDS].sort(), `${label} ${pid0}: all six checks`);
  const warns = r.report.lines.filter((l) => l.level === "warn");
  const vals = Object.values(c);
  if (vals.includes("check")) assert.ok(warns.length, `${label} ${pid0}: a "check" has a warning behind it`);
  if (warns.length) assert.ok(vals.some((v) => v !== "pass"), `${label} ${pid0}: warnings set a check (${warns[0].text})`);
  console.log(`   ${label} → ${pid0}: ${IDS.map((id) => `${id}=${c[id]}`).join(" ")}`);
  if (!process.env.EXPLORE) for (const id of IDS) assert.equal(c[id], expect[id] ?? "pass", `${label} ${pid0}: ${id} is ${c[id]}`);
  n++;
}
console.log(`ready-to-slice checks: ${n}/${cases.length} cases`);
