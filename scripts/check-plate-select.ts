// PLATE-01 engine check: npx tsx scripts/check-plate-select.ts [source.3mf ...]
// Builds a 4-plate fixture from the 2-plate test badge project (one object on two plates), then for several
// plate choices and destinations compares the reduced conversion with the full one, plate by plate:
// the same objects, transforms relative to their plate, extruders, plate settings and prime tower spot, and
// nothing from unchosen plates. Choosing every plate must return the original project untouched.
// FIXTURE_OUT=dir also writes the fixture and converted files there for destination-slicer runs.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { analyze, convert, defaultMapping } from "../client/src/engine/engine";
import { selectPlates, selectPauses, plateOrigin } from "../client/src/engine/plate-select";
import { loadPrusa } from "./prusa-data";
import { nameplateThreePlates, platePng } from "./plate-fixture";
// PSPAUSE-02: PrusaSlicer tool mode and pause tool per bed (runs first, fails the gate on its own)
import "./check-prusa-bed-modes";

const BADGE = process.env.BADGE || "/tmp/badge_2plates.3mf";
const outDir = process.env.FIXTURE_OUT;
if (outDir) mkdirSync(outDir, { recursive: true });

/** 2 plates -> 4: plate 3 gets the vertical badge (moved off plate 1), plate 4 a second instance of the horizontal badge. */
function fourPlates(src: Uint8Array): Uint8Array {
  const z = unzipSync(src);
  const S = JSON.parse(strFromU8(z["Metadata/project_settings.config"]));
  const xs = S.printable_area.map((p: string) => +p.split("x")[0]), ys = S.printable_area.map((p: string) => +p.split("x")[1]);
  const W = Math.max(...xs) - Math.min(...xs), H = Math.max(...ys) - Math.min(...ys);
  const o = (i: number) => plateOrigin(i, 4, W, H);
  let root = strFromU8(z["3D/3dmodel.model"]);
  const shift = (item: string, dx: number, dy: number) => item.replace(/transform="([^"]*)"/, (_m, t) => { const v = t.split(" ").map(Number); v[9] += dx; v[10] += dy; return `transform="${v.join(" ")}"`; });
  root = root.replace(/<item objectid="36"[^>]*\/>/, (it) => shift(it, o(2)[0], o(2)[1]));
  const h = /<item objectid="18"[^>]*\/>/.exec(root)![0];
  root = root.replace(h, h + "\n  " + shift(h, o(3)[0], o(3)[1]).replace(/p:UUID="[^"]*"/, 'p:UUID="00000099-b1ec-4553-aec9-835e5b724bb4"'));
  z["3D/3dmodel.model"] = strToU8(root);
  let ms = strFromU8(z["Metadata/model_settings.config"]);
  const plates = [...ms.matchAll(/<plate>[\s\S]*?<\/plate>/g)].map((m) => m[0]);
  const inst = (oid: string, iid: string) => `<model_instance>\n      <metadata key="object_id" value="${oid}"/>\n      <metadata key="instance_id" value="${iid}"/>\n      <metadata key="identify_id" value="9${oid}${iid}"/>\n    </model_instance>`;
  const head = (id: number, name: string) => plates[0].replace(/<model_instance>[\s\S]*<\/model_instance>/, "@@").replace(/value="1"(\/>\s*<metadata key="plater_name" value=")"/, `value="${id}"$1${name}"`);
  const p1 = head(1, "Horizontal").replace("@@", inst("18", "0"));
  const p2 = plates[1].replace(/plater_name" value=""/, 'plater_name" value="Logo"');
  const p3 = head(3, "Vertical").replace("@@", inst("36", "0"));
  const p4 = head(4, "Second horizontal").replace("@@", inst("18", "1"));
  ms = ms.replace(plates[0], p1).replace(plates[1], [p2, p3, p4].join("\n  "));
  ms = ms.replace(/(<assemble_item object_id="18" instance_id="0"[^>]*\/>)/, '$1\n   <assemble_item object_id="18" instance_id="1" transform="1 0 0 0 1 0 0 0 1 180 172.7 0.8" offset="0 0 0" />');
  z["Metadata/model_settings.config"] = strToU8(ms);
  S.wipe_tower_x = ["165", "160", "150", "140"]; S.wipe_tower_y = ["216", "210", "200", "190"];
  z["Metadata/project_settings.config"] = strToU8(JSON.stringify(S, null, 4));
  z["Metadata/custom_gcode_per_layer.xml"] = strToU8(`<?xml version="1.0" encoding="utf-8"?>\n<custom_gcodes_per_layer>\n${[1, 2, 3, 4].map((p) => `<plate>\n<plate_info id="${p}"/>\n<layer top_z="${p}.2" type="0" extruder="1" color="#FF0000" extra="" gcode="M600"/>\n<mode value="SingleExtruder"/>\n</plate>`).join("\n")}\n</custom_gcodes_per_layer>\n`);
  for (const p of [1, 2, 3, 4]) z[`Metadata/plate_${p}.png`] = platePng(p);
  return zipSync(z);
}

interface Placed { oid: string; rel: string; plate: number; }
/** Per output plate: its objects (with instance), transform relative to the plate origin, plate metadata and tower spot. */
function describe(bytes: Uint8Array) {
  const z = unzipSync(bytes);
  const msName = Object.keys(z).find((k) => /model_settings\.config$/i.test(k));
  if (!msName) return null; // PrusaSlicer output has no plates; checked separately
  const ms = strFromU8(z[msName]), root = strFromU8(z["3D/3dmodel.model"]);
  const S = JSON.parse(strFromU8(z["Metadata/project_settings.config"]));
  const xs = S.printable_area.map((p: string) => +p.split("x")[0]), ys = S.printable_area.map((p: string) => +p.split("x")[1]);
  const W = Math.max(...xs) - Math.min(...xs), H = Math.max(...ys) - Math.min(...ys);
  const plates = [...ms.matchAll(/<plate>([\s\S]*?)<\/plate>/g)].map((m) => m[1]);
  const n = plates.length;
  const ids = plates.map((b) => +/plater_id" value="(\d+)"/.exec(b)![1]);
  const where = new Map<string, number>();
  plates.forEach((b, i) => { for (const mi of b.matchAll(/object_id" value="(\d+)"\/>\s*<metadata key="instance_id" value="(\d+)"/g)) where.set(`${mi[1]}:${mi[2]}`, i); });
  const seen = new Map<string, number>(), placed: Placed[] = [];
  for (const m of root.matchAll(/<item objectid="(\d+)"[^>]*transform="([^"]*)"/g)) {
    const idx = seen.get(m[1]) ?? 0; seen.set(m[1], idx + 1);
    const i = where.get(`${m[1]}:${idx}`) ?? 0;
    const v = m[2].split(" ").map(Number); const [ox, oy] = plateOrigin(i, n, W, H);
    placed.push({ oid: m[1], plate: i, rel: [...v.slice(0, 9), v[9] - ox, v[10] - oy, v[11]].map((x) => x.toFixed(3)).join(" ") });
  }
  const objExt = Object.fromEntries([...ms.matchAll(/<object id="(\d+)">([\s\S]*?)<\/object>/g)].map((m) => [m[1], [...m[2].matchAll(/key="extruder" value="(\d+)"/g)].map((x) => x[1]).join(",")]));
  const plateMeta = plates.map((b) => b.replace(/<model_instance>[\s\S]*?<\/model_instance>/g, "").replace(/plater_id" value="\d+"/, "").replace(/_\d+(\.png|\.json)/g, "_N$1").replace(/\s+/g, " "));
  const tower = (i: number) => [S.wipe_tower_x?.[i] ?? S.wipe_tower_x?.[0], S.wipe_tower_y?.[i] ?? S.wipe_tower_y?.[0]].join(",");
  const cg = z["Metadata/custom_gcode_per_layer.xml"] ? strFromU8(z["Metadata/custom_gcode_per_layer.xml"]) : "";
  const cgOf = (id: number) => (new RegExp(`<plate_info id="${id}"/>([\\s\\S]*?)</plate>`).exec(cg)?.[1] || "").trim();
  const thumbs = Object.keys(z).filter((k) => /^Metadata\/plate_\d+\.png$/.test(k)).sort();
  return { n, ids, placed, objExt, plateMeta, tower, cgOf, thumbs, z, root };
}

const targets = (process.env.TARGETS || "bambu-lab-a1,bambu-lab-a1-mini,snapmaker-u1,creality-ender-3-v3-se,flashforge-ad5x,prusa-core-one-mmu3,prusa-core-one-mmu3+prusa").split(",");
// The repo's nameplate on three plates always runs; the larger badge project (not in the repo) runs when present.
const sources: [string, Uint8Array][] = [["nameplate3", nameplateThreePlates()]];
if (existsSync(BADGE)) { const b = new Uint8Array(readFileSync(BADGE)); sources.push(["badge2", b], ["badge4", fourPlates(b)]); }
else console.log(`SKIP badge projects: ${BADGE} not found`);
if (outDir) for (const [l, b] of sources) writeFileSync(`${outDir}/${l}.3mf`, b);
let checks = 0, layoutChecks = 0;
for (const [label, bytes] of sources) {
  const L = analyze(bytes, `${label}.3mf`);
  assert.ok(!L.analysis.error, L.analysis.error);
  const all = L.analysis.plates.map((p) => p.id);
  assert.equal(selectPlates(L, all).loaded, L, "every plate selected returns the original project");
  const choices = all.length === 4 ? [[1], [2], [3], [4], [2, 4], [1, 3, 4], [3, 4]] : all.length === 3 ? [[1], [2], [3], [1, 3], [2, 3]] : [[1], [2]];
  for (const pid0 of targets) {
    const pid = pid0.replace(/\+prusa$/, ""), prusa = pid0.endsWith("+prusa") ? loadPrusa(pid) : undefined;
    if (pid0.endsWith("+prusa") && !prusa) continue;
    const P = JSON.parse(readFileSync(`client/public/profiles/${pid}.json`, "utf8"));
    const opts = { map: defaultMapping(L.analysis, P.slots), keepSpeeds: false, recenter: true, ...(prusa ? { output: "prusa" as const, prusa } : {}) };
    const full = convert(L, P, opts);
    const F = describe(full.bytes);
    // every build item stays on its own plate, and each plate keeps its layout (items only move together),
    // including objects with copies on several plates
    const Src = describe(bytes);
    if (F && Src) {
      assert.deepEqual(F.placed.map((p) => `${p.oid}@${p.plate}`), Src.placed.map((p) => `${p.oid}@${p.plate}`), `${label} ${pid0}: build items keep their plates`);
      for (let i = 0; i < Src.n; i++) {
        const xy = (D: NonNullable<typeof F>) => D.placed.filter((p) => p.plate === i).map((p) => p.rel.split(" ").map(Number));
        const s0 = xy(Src), o0 = xy(F);
        if (s0.length < 2) continue;
        s0.forEach((s, k) => {
          const o = o0[k];
          assert.deepEqual(o.slice(0, 9), s.slice(0, 9), `${label} ${pid0}: plate ${i + 1} item ${k} rotation`);
          for (const c of [9, 10]) assert.ok(Math.abs((o[c] - o0[0][c]) - (s[c] - s0[0][c])) < 0.01, `${label} ${pid0}: plate ${i + 1} item ${k} keeps its place next to the others (axis ${c - 9}: ${(o[c] - o0[0][c]).toFixed(3)} vs ${(s[c] - s0[0][c]).toFixed(3)})`);
        });
        layoutChecks++;
      }
    }
    if (outDir) writeFileSync(`${outDir}/${label}__${pid0.replace("+", "_")}__all.3mf`, full.bytes), writeFileSync(`${outDir}/${label}__${pid0.replace("+", "_")}__all.json`, JSON.stringify({ slicer: prusa ? "PrusaSlicer" : P.slicer }));
    for (const keep of choices) {
      const sel = selectPlates(L, keep);
      const r = convert(sel.loaded, P, selectPauses(opts, sel.ids));
      const tag = `${label} ${pid0} plates ${keep.join("+")}`;
      if (outDir) writeFileSync(`${outDir}/${label}__${pid0.replace("+", "_")}__p${keep.join("-")}.3mf`, r.bytes), writeFileSync(`${outDir}/${label}__${pid0.replace("+", "_")}__p${keep.join("-")}.json`, JSON.stringify({ slicer: prusa ? "PrusaSlicer" : P.slicer }));
      assert.deepEqual(r.report.filaments.map((f) => [f.slot, f.color, f.type]), full.report.filaments.map((f) => [f.slot, f.color, f.type]), `${tag}: slots unchanged`);
      const R = describe(r.bytes);
      if (!F || !R) {
        // PrusaSlicer project: one bed per plate; compare object instances per bed count only
        const cnt = (b: Uint8Array) => (strFromU8(unzipSync(b)["3D/3dmodel.model"]).match(/<item\b/g) || []).length;
        const expect = keep.reduce((a, id) => a + F_items(L, id), 0);
        assert.equal(cnt(r.bytes), expect, `${tag}: Prusa item count`); checks++; continue;
      }
      assert.deepEqual(R.ids, keep.map((_, j) => j + 1), `${tag}: plates renumbered 1..k`);
      // every copy of an object counts on its own plate, so positions and towers match for all objects
      const pos = (p: Placed) => `${p.oid} ${p.rel}`;
      keep.forEach((orig, j) => {
        const i = all.indexOf(orig);
        const a = F.placed.filter((p) => p.plate === i).map(pos).sort();
        const b = R.placed.filter((p) => p.plate === j).map(pos).sort();
        assert.deepEqual(b, a, `${tag}: plate ${orig} objects and positions relative to their plate`);
        assert.equal(R.plateMeta[j], F.plateMeta[i], `${tag}: plate ${orig} settings`);
        assert.equal(R.tower(j), F.tower(i), `${tag}: plate ${orig} prime tower`);
        assert.equal(R.cgOf(j + 1), F.cgOf(orig), `${tag}: plate ${orig} layer pauses`);
        for (const p of R.placed.filter((p) => p.plate === j)) assert.equal(R.objExt[p.oid], F.objExt[p.oid], `${tag}: object ${p.oid} extruders`);
      });
      const keptObjs = new Set(R.placed.map((p) => p.oid));
      assert.deepEqual(Object.keys(R.objExt).sort(), [...keptObjs].sort(), `${tag}: no settings left for removed objects`);
      assert.equal(R.placed.length, F.placed.filter((p) => keep.includes(all[p.plate])).length, `${tag}: no items from unchosen plates`);
      if (label !== "badge2") assert.deepEqual(R.thumbs.map((t) => R.z[t]), keep.map((k) => platePng(k)), `${tag}: thumbnails follow their plate`);
      for (const f of Object.keys(R.z).filter((k) => /^3D\/Objects\//.test(k))) assert.ok(R.root.includes(f), `${tag}: ${f} is still used`);
      for (const f of Object.keys(R.z).filter((k) => /^3D\/Objects\//.test(k))) assert.deepEqual(R.z[f], F.z[f], `${tag}: ${f} mesh and paint unchanged`);
      checks++;
    }
  }
  console.log(`PASS ${label}: ${all.length} plates, ${targets.length} destinations`);
}
function F_items(L: ReturnType<typeof analyze>, id: number) { return L.analysis.plates.find((p) => p.id === id)!.objectIds.length; }
console.log(`PASS plate layouts: ${layoutChecks} converted plates keep every item, copies included, on its own plate and in place`);
console.log(`PASS plate selection: ${checks} reduced conversions match the full conversion plate by plate`);
