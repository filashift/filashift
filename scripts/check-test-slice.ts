// COMP-05 engine gate: the in-browser test-slice engine (OrcaSlicer 2.5.4 -> WebAssembly) must agree with
// native OrcaSlicer 2.5.4 on the same converted files.
//
//   npx tsx scripts/check-test-slice.ts
//
// For every project x destination (Orca-format output only), the converted 3MF is sliced twice:
//   - native:  $ORCA254_CLI --allow-newer-file --slice 0 --outputdir <dir> <file>   (default /tmp/slicers/orca; see wasm/orca-slice/README.md)
//   - engine:  wasm/orca-slice/run.mjs in this process            ($TEST_SLICE_ENGINE_DIR, default wasm/orca-slice/.build/out)
// Both sides are read from the same G-code summary lines. Per plate: pass/fail must match, layers exactly,
// print time and grams within TOL (default 2%, with a 30 s / 0.05 g floor for tiny prints).
// A missing engine or missing native CLI FAILS the gate (it never skips). Evidence: $OUT/test-slice.json.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { analyze, convert, defaultMapping } from "../client/src/engine/engine";
import { nameplateThreePlates } from "./plate-fixture";
import { resolveTestSlice } from "../client/src/engine/test-slice-resolve";
// @ts-ignore plain ESM helper shared with the CI smoke test
import { loadEngine, slice3mf } from "../wasm/orca-slice/run.mjs";

const ROOT = resolve(".");
const library = JSON.parse(readFileSync("wasm/orca-slice/system-presets.json", "utf8"));
const CLI = process.env.ORCA254_CLI || "/tmp/slicers/orca";
const ENGINE = resolve(process.env.TEST_SLICE_ENGINE_DIR || "wasm/orca-slice/.build/out");
const OUT = resolve(process.env.OUT || "/tmp/check-test-slice");
const TOL = Number(process.env.TOL || "0.02");
const DESTS = (process.env.DESTS ||
  "flashforge-ad5x,flashforge-creator-5-pro,snapmaker-u1,creality-k1c-cfs-c,creality-ender-3-v3-se,elegoo-centauri-carbon,voron-0-1,prusa-core-one-mmu3,bambu-lab-a1,bambu-lab-x1-carbon,bambu-lab-h2d,bambu-lab-h3c,bambu-lab-p3c").split(",").filter(Boolean);

const fail = (msg: string): never => { console.error(`FAIL ${msg}`); process.exit(1); };
if (!existsSync(CLI) || !statSync(CLI).isFile()) fail(`native OrcaSlicer 2.5.4 CLI not found at ${CLI} (set ORCA254_CLI)`);
if (!existsSync(join(ENGINE, "fs-orca-slice.mjs")) || !existsSync(join(ENGINE, "fs-orca-slice.wasm")))
  fail(`test-slice engine not found in ${ENGINE} (set TEST_SLICE_ENGINE_DIR or run scripts/fetch-test-slice-engine.sh)`);
const cliVersion = (() => { try { return execFileSync(CLI, ["--help"], { encoding: "utf8", timeout: 120000 }).match(/OrcaSlicer[- ](\d+\.\d+\.\d+)/i)?.[1] ?? "?"; } catch (e: any) { return String(e.stdout || "").match(/OrcaSlicer[- ](\d+\.\d+\.\d+)/i)?.[1] ?? "?"; } })();
if (cliVersion !== "2.5.4") fail(`native CLI at ${CLI} reports OrcaSlicer ${cliVersion}, expected 2.5.4`);

type Plate = { plate: number; ok: boolean; layers?: number; time_s?: number; grams?: number; error?: string };
const seconds = (t?: string) => {
  if (!t) return undefined;
  let s = 0;
  for (const [, n, u] of t.matchAll(/(\d+)\s*([dhms])/g)) s += Number(n) * ({ d: 86400, h: 3600, m: 60, s: 1 } as any)[u];
  return s;
};
function summary(gcode: string) {
  const t = readFileSync(gcode, "utf8");
  const last = (re: RegExp) => { let v: string | undefined; for (const m of t.matchAll(re)) v = m[1]; return v; };
  return {
    layers: Number(last(/^; total layer number: (\d+)/gm) ?? -1),
    time_s: seconds(last(/^; estimated printing time \(normal mode\) = (.*)$/gm) ??
      last(/^; model printing time: .*; total estimated time: (.*)$/gm)),
    grams: Number(last(/^; total filament used \[g\] = ([\d.]+)/gm) ??
      last(/^; filament used \[g\] = ([\d., ]+)$/gm)?.split(",").reduce((sum, n) => sum + Number(n), 0) ?? NaN),
  };
}
function native(file: string, dir: string): { rc: number; error?: string; plates: Plate[] } {
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  try { execFileSync(CLI, ["--allow-newer-file", "--slice", "0", "--outputdir", dir, file], { cwd: dir, stdio: "ignore", timeout: 400000 }); } catch {}
  let r: any = {};
  try { r = JSON.parse(readFileSync(join(dir, "result.json"), "utf8")); } catch { fail(`no valid native result for ${file}`); }
  if (!Number.isInteger(r.return_code)) fail(`missing native return code for ${file}`);
  const plates: Plate[] = readdirSync(dir).filter((f) => /^plate_\d+\.gcode$/.test(f))
    .map((f) => ({ plate: Number(f.match(/\d+/)![0]), ok: true, ...summary(join(dir, f)) }))
    .sort((a, b) => a.plate - b.plate);
  if (!r.return_code && !plates.length) fail(`native success without G-code: ${file}`);
  return { rc: r.return_code, error: r.return_code ? r.error_string : undefined, plates };
}
const near = (a?: number, b?: number, floor = 0) =>
  a !== undefined && b !== undefined && Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(floor, TOL * Math.max(Math.abs(a), Math.abs(b)));

const projects: [string, Uint8Array][] = [
  ["filashift-nameplate", new Uint8Array(readFileSync("client/public/samples/filashift-nameplate.3mf"))],
  ["nameplate-3-plates", nameplateThreePlates(ROOT)],
];
for (const extra of (process.env.EXTRA || "").split(",").filter(Boolean))
  projects.push([extra.split("/").pop()!.replace(/\.3mf$/i, ""), new Uint8Array(readFileSync(extra))]);

mkdirSync(OUT, { recursive: true });
const M = await loadEngine(ENGINE);
const engineVersion = JSON.parse(M.UTF8ToString(M._fs_version())).version;
if (!String(engineVersion).startsWith("2.5.4")) fail(`engine reports OrcaSlicer ${engineVersion}, expected 2.5.4`);

if (!process.env.DESTS) {
  for (const model of ["h3c", "p3c"])
    for (const nozzle of ["02","06","08"]) DESTS.push(`bambu-lab-${model}-n${nozzle}`);
}
const rows: any[] = [];
let bad = 0;
for (const [name, bytes] of projects) {
  const L = analyze(bytes, `${name}.3mf`);
  if (L.analysis.error) fail(`${name}: ${L.analysis.error}`);
  for (const id of DESTS) {
    const pf = `client/public/profiles/${id}.json`;
    if (!existsSync(pf)) fail(`profile ${id} missing`);
    const P = JSON.parse(readFileSync(pf, "utf8"));
    const conv = convert(L, P, { map: defaultMapping(L.analysis, P.slots), keepSpeeds: false, recenter: true } as any);
    const file = join(OUT, `${name}__${id}.3mf`);
    writeFileSync(file, conv.bytes);
    const n = native(file, join(OUT, `native_${name}__${id}`));
    const t0 = Date.now();
    const w = slice3mf(M, resolveTestSlice(conv.bytes, P, library), 0);
    const ms = Date.now() - t0;
    const wp: Plate[] = (w.plates || []).map((p: any) => ({ plate: p.plate, ok: !!p.ok, error: p.error, layers: p.gcode?.layers ?? p.layers, time_s: seconds(p.gcode?.time) ?? p.time_s, grams: p.gcode?.grams ?? p.grams }));
    const problems: string[] = [];
    const nativeOk = n.rc === 0 && n.plates.length > 0;
    if (library.profiles[P.machine]?.exportId && ["filashift-nameplate","nameplate-3-plates"].includes(name) &&
        (n.rc !== -100 || !wp.some(p => p.error?.includes("machine_start_gcode Parsing error"))))
      problems.push("Expected native slicing rejection and unsupported start template");
    if (name === "filashift-nameplate" && !library.profiles[P.machine]?.exportId && !nativeOk)
      problems.push("Expected a successful sample slice");
    if (nativeOk !== !!w.ok) problems.push(`pass/fail differs: native ${nativeOk ? "pass" : `fail (${n.error})`}, engine ${w.ok ? "pass" : `fail (${w.error || wp.find((p) => !p.ok)?.error})`}`);
    if (nativeOk && w.ok) {
      if (n.plates.length !== wp.length) problems.push(`plates: native ${n.plates.length}, engine ${wp.length}`);
      for (const np of n.plates) {
        const ep = wp.find((p) => p.plate === np.plate);
        if (!ep) { problems.push(`plate ${np.plate} missing from engine`); continue; }
        if (!ep.ok || !np.layers || np.layers < 1 || np.layers !== ep.layers) problems.push(`plate ${np.plate} layers ${np.layers} vs ${ep.layers}`);
        if (!near(np.time_s, ep.time_s, 30)) problems.push(`plate ${np.plate} time ${np.time_s}s vs ${ep.time_s}s`);
        if (!near(np.grams, ep.grams, 0.05)) problems.push(`plate ${np.plate} grams ${np.grams} vs ${ep.grams}`);
      }
    }
    if (problems.length) bad++;
    rows.push({ project: name, dest: id, native: n, engine: { ok: w.ok, error: w.error, plates: wp, ms }, problems });
    console.log(`${problems.length ? "FAIL" : "ok  "} ${name.padEnd(22)} ${id.padEnd(26)} native ${nativeOk ? n.plates.map((p) => `${p.layers}L/${p.time_s}s/${p.grams}g`).join(" ") : "fail"} | engine ${w.ok ? wp.map((p) => `${p.layers}L/${p.time_s}s/${p.grams}g`).join(" ") : "fail"} (${ms} ms)${problems.length ? "  <- " + problems.join("; ") : ""}`);
  }
}
writeFileSync(join(OUT, "test-slice.json"), JSON.stringify({ engine: engineVersion, native: cliVersion, tol: TOL, rows }, null, 1));
console.log(`${rows.length - bad}/${rows.length} match (tolerance ${TOL * 100}%, layers exact). Evidence: ${join(OUT, "test-slice.json")}`);
if (bad) process.exit(1);
console.log("PASS check-test-slice");
