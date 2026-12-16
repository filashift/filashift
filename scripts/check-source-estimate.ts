// COMP-02 engine check: npx tsx scripts/check-source-estimate.ts
// The original slice estimate (print time and filament per plate from Metadata/slice_info.config) is read
// only when the file has it, adds up only the exported plates, and is hidden when any exported plate lacks it.
import assert from "node:assert/strict";
import { unzipSync, zipSync, strToU8 } from "fflate";
import { analyze } from "../client/src/engine/engine";
import { sourceEstimate } from "../client/src/engine/estimate";
import { nameplateThreePlates } from "./plate-fixture";

const three = nameplateThreePlates();
const withInfo = (plates: [number, number, number][]) => {
  const z = unzipSync(three);
  z["Metadata/slice_info.config"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n<config>\n${plates.map(([id, s, g]) =>
    `  <plate>\n    <metadata key="index" value="${id}"/>\n    <metadata key="prediction" value="${s}"/>\n    <metadata key="weight" value="${g}"/>\n  </plate>`).join("\n")}\n</config>\n`);
  return analyze(zipSync(z), "three.3mf").analysis;
};

// no slice data: nothing shown
const none = analyze(three, "three.3mf").analysis;
assert.equal(none.sourceEstimate, undefined);
assert.equal(sourceEstimate({}, none), null);

// all three plates: sums every plate
const all = withInfo([[1, 3600, 10.5], [2, 1800, 4.25], [3, 600, 1]]);
assert.deepEqual(sourceEstimate({}, all), { seconds: 6000, grams: 15.75 });
// partial export: only the chosen plates
assert.deepEqual(sourceEstimate({ plates: { included: [1, 3], total: 3 } }, all), { seconds: 4200, grams: 11.5 });

// one plate never sliced: no total for the whole project, but plates that have it still add up
const part = withInfo([[1, 3600, 10.5], [3, 600, 1]]);
assert.equal(sourceEstimate({}, part), null);
assert.deepEqual(sourceEstimate({ plates: { included: [3], total: 3 } }, part), { seconds: 600, grams: 1 });

// bad or unknown values are ignored
const bad = withInfo([[1, 0, 10], [2, 1800, -1], [9, 100, 1]]);
assert.equal(bad.sourceEstimate, undefined);
console.log("PASS original slice estimate: absent, whole project, partial export, missing plate, bad values");
// FIXTURE_OUT=file writes the three-plate project with slice data for the browser check
if (process.env.FIXTURE_OUT) (await import("node:fs")).writeFileSync(process.env.FIXTURE_OUT, (() => { const z = unzipSync(three); z["Metadata/slice_info.config"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n<config>\n  <plate>\n    <metadata key="index" value="1"/>\n    <metadata key="prediction" value="8160"/>\n    <metadata key="weight" value="29.57"/>\n  </plate>\n  <plate>\n    <metadata key="index" value="2"/>\n    <metadata key="prediction" value="1200"/>\n    <metadata key="weight" value="5"/>\n  </plate>\n  <plate>\n    <metadata key="index" value="3"/>\n    <metadata key="prediction" value="600"/>\n    <metadata key="weight" value="2"/>\n  </plate>\n</config>\n`); return zipSync(z); })());
