// COMP-03 engine check: npx tsx scripts/check-color-plan.ts
// The color plan in the download summary counts used colors, the slots they print from and the pauses added.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyze, convert, defaultMapping, planPauses } from "../client/src/engine/engine";

const prof = (id: string) => JSON.parse(readFileSync(`client/public/profiles/${id}.json`, "utf8"));
const sample = analyze(new Uint8Array(readFileSync("client/public/samples/filashift-nameplate.3mf")), "filashift-nameplate.3mf");
const A1 = prof("bambu-lab-a1");
const L = analyze(convert(sample, A1, { map: defaultMapping(sample.analysis, A1.slots), keepSpeeds: false, recenter: true }).bytes, "nameplate.3mf");
// the nameplate's lettering overlaps its base in height, so planPauses() has no plan for it; one pause at 1.2 mm
// (as in the PLATE-01 fixture) stands in for a planned swap
const PAUSE = [{ plate: 1, slot: 1, fil: 2, z: 1.2, color: L.analysis.filaments[1].color }];
const run = (pid: string, pauses: boolean) => {
  const P = prof(pid);
  assert.equal(planPauses(L.analysis, P.slots), null);
  return convert(L, P, { map: pauses ? [1, 1] : defaultMapping(L.analysis, P.slots), keepSpeeds: false, recenter: true, ...(pauses ? { pauses: PAUSE } : {}) }).report.colorPlan;
};
assert.deepEqual(run("flashforge-creator-5-pro", false), { colors: 2, slots: 2, pauses: 0 }, "enough slots: no line");
assert.deepEqual(run("voron-0-1", false), { colors: 2, slots: 1, pauses: 0 }, "one slot, merged");
const p = run("voron-0-1", true)!;
assert.deepEqual(p, { colors: 2, slots: 1, pauses: 1 }, "one slot with a pause");
console.log(`PASS color plan: 2 colors on 2 slots (no line), 2 on 1 merged, 2 on 1 with ${p.pauses} pause(s)`);
