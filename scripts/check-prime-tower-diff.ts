// Gate: a process setting the converter adjusts after copying the designer's settings (today: the prime
// tower narrowed to fit beside the model) must be listed in different_settings_to_system, or OrcaSlicer
// replaces it with the printer's system value when it opens the project.
// npx tsx scripts/check-prime-tower-diff.ts
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { analyze, convert, defaultMapping } from "../client/src/engine/engine";

const fail = (m: string) => { console.error(`FAIL ${m}`); process.exit(1); };
const L = analyze(new Uint8Array(readFileSync("client/public/samples/filashift-nameplate.3mf")), "filashift-nameplate.3mf");
const settings = (id: string) => {
  const P = JSON.parse(readFileSync(`client/public/profiles/${id}.json`, "utf8"));
  const c = convert(L, P, { map: defaultMapping(L.analysis, P.slots), keepSpeeds: false, recenter: true } as any);
  return { P, S: JSON.parse(strFromU8(unzipSync(c.bytes)["Metadata/project_settings.config"])), lines: c.report.lines.map((l: any) => l.text) };
};
const listed = (S: any) => String(S.different_settings_to_system?.[0] ?? "").split(";");
const first = (v: any) => (Array.isArray(v) ? v[0] : v);

// narrowed: Creality K1C CFS-C (180 mm vendor tower) on the sample
{
  const { P, S, lines } = settings("creality-k1c-cfs-c");
  const vendor = Number(first(P.processes.find((p: any) => p.name === S.print_settings_id)?.values.prime_tower_width));
  const out = Number(first(S.prime_tower_width));
  if (!(out < vendor)) fail(`K1C tower not narrowed (${out} vs ${vendor}); the fixture no longer covers this path`);
  if (!lines.some((t: string) => /prime tower did not fit beside the model, so it was narrowed/.test(t))) fail("K1C narrowing note missing");
  if (!listed(S).includes("prime_tower_width")) fail("K1C: narrowed prime_tower_width is not listed in different_settings_to_system");
  console.log(`ok   creality-k1c-cfs-c: tower ${vendor} -> ${out} mm, listed as changed`);
}
// not narrowed: the tower keeps the printer's own width and is not listed
for (const id of ["flashforge-ad5x", "bambu-lab-x1-carbon", "prusa-core-one-mmu3"]) {
  const { S } = settings(id);
  if (listed(S).includes("prime_tower_width")) fail(`${id}: prime_tower_width listed although the converter kept the printer default`);
  console.log(`ok   ${id}: printer's tower width, not listed`);
}
console.log("PASS check-prime-tower-diff");
