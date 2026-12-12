/**
 * PLATE-01: keep only the chosen plates of a Bambu / Orca project before conversion.
 *
 * Builds a reduced copy of the loaded project; the normal conversion then runs on it unchanged.
 * - Build items, objects and model settings of the chosen plates are kept as they are, except that each
 *   kept plate is moved from its old spot on the slicer's plate grid to its new one (plates are renumbered 1..k).
 * - Objects with no instance left are removed, with mesh files nothing else uses.
 * - Per-plate files and values (thumbnails, plate JSON, slice info, layer pauses, prime tower position) follow
 *   their plate. The project's filament list is not touched, so slot mapping is unchanged.
 * Selecting every plate returns the original Loaded object itself.
 */
import { strFromU8, strToU8 } from "fflate";
import type { Loaded } from "./engine";
import type { ConvertOptions } from "./types";

type Dict = Record<string, any>;
const MS = "Metadata/model_settings.config";
const ROOT = "3D/3dmodel.model";
const ROOT_RELS = "3D/_rels/3dmodel.model.rels";
const PER_PLATE_KEYS = ["wipe_tower_x", "wipe_tower_y"];

const find = (e: Record<string, Uint8Array>, name: string) => {
  if (name in e) return name;
  const low = name.toLowerCase();
  return Object.keys(e).find((k) => k.toLowerCase() === low);
};
const dec = (b: Uint8Array) => strFromU8(b);

/** Same grid rule as the engine: cols = ceil(sqrt(n)), pitch = bed × 1.2, rows go to -Y. */
export function plateOrigin(idx: number, n: number, w: number, h: number, gap = 0.2): [number, number] {
  const cols = Math.max(1, Math.ceil(Math.sqrt(n) - 1e-9));
  return [(idx % cols) * w * (1 + gap), -Math.floor(idx / cols) * h * (1 + gap)];
}

function bedSize(S: Dict | null): [number, number] | null {
  const raw = S?.printable_area;
  const pts = (Array.isArray(raw) ? raw : String(raw ?? "").split(",")).map((p: string) => String(p).trim().split("x").map(Number));
  if (pts.length < 3 || pts.some((p: number[]) => p.length !== 2 || !p.every(Number.isFinite))) return null;
  const xs = pts.map((p: number[]) => p[0]), ys = pts.map((p: number[]) => p[1]);
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}

const meta = (block: string, key: string) => new RegExp(`<metadata\\s+key="${key}"\\s+value="([^"]*)"`).exec(block)?.[1];

export interface PlateSelection {
  loaded: Loaded;
  /** original plate id -> new plate id (1..k) */
  ids: Map<number, number>;
  total: number;
}

/** Plate ids of a project in file order, as the engine reads them (one implicit plate when none are listed). */
export function plateIds(loaded: Loaded): number[] {
  const p = loaded.analysis.plates;
  return p.length ? p.map((x) => x.id) : [1];
}

export function selectPlates(loaded: Loaded, keep: number[]): PlateSelection {
  const all = plateIds(loaded);
  const want = all.filter((id) => keep.includes(id));
  if (!want.length) throw new Error("Select at least one plate.");
  const ids = new Map(want.map((id, j) => [id, j + 1]));
  if (want.length === all.length) return { loaded, ids, total: all.length };
  const e = loaded.entries;
  const msKey = find(e, MS), rootKey = find(e, ROOT);
  if (!msKey || !rootKey) throw new Error("This project has no plate list, so plates cannot be chosen.");
  const n = all.length, k = want.length;
  const bed = bedSize(loaded.S);
  if (!bed) throw new Error("The project does not state its bed size, so plates cannot be moved safely.");

  // ---- model_settings: plates, instances ----
  let ms = dec(e[msKey]);
  const blocks = [...ms.matchAll(/<plate>[\s\S]*?<\/plate>/g)];
  const plateOfInst = new Map<string, number>(); // "oid:iid" -> original plate id
  blocks.forEach((b, i) => {
    const pid = parseInt(meta(b[0], "plater_id") || String(i + 1)) || i + 1;
    for (const mi of b[0].matchAll(/<model_instance>([\s\S]*?)<\/model_instance>/g)) {
      const oid = meta(mi[1], "object_id"), iid = meta(mi[1], "instance_id") ?? "0";
      if (oid) plateOfInst.set(`${oid}:${iid}`, pid);
    }
  });

  // ---- root model: build items ----
  let root = dec(e[rootKey]);
  const seen = new Map<string, number>(); // object id -> instances seen
  const keptInst = new Map<string, number[]>(); // object id -> kept old instance indexes
  const delta = (pid: number): [number, number] => {
    const i = all.indexOf(pid), j = ids.get(pid)! - 1;
    const [ox, oy] = plateOrigin(i, n, bed[0], bed[1]), [nx, ny] = plateOrigin(j, k, bed[0], bed[1]);
    return [nx - ox, ny - oy];
  };
  root = root.replace(/<build\b[^>]*>([\s\S]*?)<\/build>/, (whole, body: string) => whole.replace(body, body.replace(/\s*<item\b[^>]*?\/>/g, (item) => {
    const oid = /\bobjectid="(\d+)"/.exec(item)?.[1];
    if (!oid) return item;
    const idx = seen.get(oid) ?? 0; seen.set(oid, idx + 1);
    // items the plate list does not mention belong to the first plate, as in the engine
    const pid = plateOfInst.get(`${oid}:${idx}`) ?? all[0];
    if (!ids.has(pid)) return "";
    keptInst.set(oid, [...(keptInst.get(oid) || []), idx]);
    const [dx, dy] = delta(pid);
    if (!dx && !dy) return item;
    return item.replace(/\btransform="([^"]*)"/, (_m, t: string) => {
      const v = t.trim().split(/\s+/);
      if (v.length !== 12) return _m;
      v[9] = String(+(+v[9] + dx).toFixed(6)); v[10] = String(+(+v[10] + dy).toFixed(6));
      return `transform="${v.join(" ")}"`;
    });
  })));
  const gone = new Set([...seen.keys()].filter((oid) => !keptInst.has(oid)));

  // root <object> resources nothing references any more (top-level objects only; components stay)
  const usedInRoot = new Set([...root.matchAll(/<component\b(?![^>]*\bp:path=)[^>]*\bobjectid="(\d+)"/g)].map((m) => m[1]));
  const objRe = /\s*<object\b[^>]*\bid="(\d+)"[^>]*>[\s\S]*?<\/object>/g;
  root = root.replace(objRe, (block, id: string) => (gone.has(id) && !usedInRoot.has(id) ? "" : block));
  const paths = (xml: string) => new Set([...xml.matchAll(/\bp:path="\/?([^"]+)"/g)].map((m) => m[1]));
  const stillUsed = paths(root);

  // ---- model_settings rewrite ----
  const newIdx = (oid: string, iid: string) => {
    const list = keptInst.get(oid);
    const i = list ? list.indexOf(parseInt(iid) || 0) : -1;
    return i < 0 ? null : String(i);
  };
  ms = ms.replace(/\s*<object\b[^>]*\bid="(\d+)"[^>]*>[\s\S]*?<\/object>/g, (block, id: string) => (gone.has(id) ? "" : block));
  ms = ms.replace(/\s*<plate>[\s\S]*?<\/plate>/g, (block) => {
    const pid = parseInt(meta(block, "plater_id") || "0");
    const to = ids.get(pid);
    if (!to) return "";
    return renamePlateRefs(block, ids)
      .replace(/(<metadata\s+key="plater_id"\s+value=")\d+(")/, `$1${to}$2`)
      .replace(/<model_instance>([\s\S]*?)<\/model_instance>/g, (mi, inner: string) => {
        const oid = meta(inner, "object_id"), iid = meta(inner, "instance_id") ?? "0";
        const ni = oid ? newIdx(oid, iid) : null;
        return ni === null ? mi : mi.replace(/(<metadata\s+key="instance_id"\s+value=")\d+(")/, `$1${ni}$2`);
      });
  });
  ms = ms.replace(/\s*<assemble_item\b[^>]*\/>/g, (it) => {
    const oid = /\bobject_id="(\d+)"/.exec(it)?.[1], iid = /\binstance_id="(\d+)"/.exec(it)?.[1] ?? "0";
    if (!oid) return it;
    const ni = newIdx(oid, iid);
    return ni === null ? "" : it.replace(/\binstance_id="\d+"/, `instance_id="${ni}"`);
  });

  // ---- files ----
  const out: Record<string, Uint8Array> = {};
  const plateFile = /^Metadata\/(plate|plate_no_light|top|pick)_(\d+)((?:_small)?\.(?:png|json|gcode|gcode\.md5))$/i;
  for (const [name, data] of Object.entries(e)) {
    if (name === msKey) { out[name] = strToU8(ms); continue; }
    if (name === rootKey) { out[name] = strToU8(root); continue; }
    const pf = plateFile.exec(name);
    if (pf) { const to = ids.get(+pf[2]); if (to) out[`Metadata/${pf[1]}_${to}${pf[3]}`] = data; continue; }
    if (/^3D\/Objects\/.+\.model$/i.test(name) && !stillUsed.has(name)) continue;
    if (/^Metadata\/filament_sequence\.json$/i.test(name)) continue;
    if (name === find(e, ROOT_RELS)) {
      out[name] = strToU8(dec(data).replace(/\s*<Relationship\b[^>]*\bTarget="\/?([^"]+)"[^>]*\/>/g, (r, t: string) => (/^3D\/Objects\//i.test(t) && !stillUsed.has(t) ? "" : r)));
      continue;
    }
    if (/^Metadata\/slice_info\.config$/i.test(name)) {
      out[name] = strToU8(dec(data).replace(/\s*<plate>[\s\S]*?<\/plate>/g, (b) => {
        const to = ids.get(parseInt(meta(b, "index") || "0"));
        return to ? renamePlateRefs(b, ids).replace(/(<metadata\s+key="index"\s+value=")\d+(")/, `$1${to}$2`) : "";
      }));
      continue;
    }
    if (/^Metadata\/custom_gcode_per_layer\.xml$/i.test(name)) {
      out[name] = strToU8(dec(data).replace(/\s*<plate>[\s\S]*?<\/plate>/g, (b) => {
        const to = ids.get(parseInt(/<plate_info\s+id="(\d+)"/.exec(b)?.[1] || "0"));
        return to ? b.replace(/(<plate_info\s+id=")\d+(")/, `$1${to}$2`) : "";
      }));
      continue;
    }
    out[name] = data;
  }

  // ---- per-plate settings (prime tower position), in kept-plate order ----
  let S = loaded.S;
  if (S) {
    S = { ...S };
    for (const key of PER_PLATE_KEYS) {
      const v = S[key];
      if (Array.isArray(v) && v.length === n) S[key] = want.map((id) => v[all.indexOf(id)]);
    }
    // the engine writes project settings from S, so the settings file itself needs no edit
  }

  const analysis = {
    ...loaded.analysis,
    plates: loaded.analysis.plates.filter((p) => ids.has(p.id)).map((p) => ({ ...p, id: ids.get(p.id)!, thumbnail: p.thumbnail && renamePlateRefs(p.thumbnail, ids) })),
    stacks: loaded.analysis.stacks?.filter((s) => ids.has(s.plate)).map((s) => ({ ...s, plate: ids.get(s.plate)! })),
    objectCount: [...keptInst.values()].reduce((a, l) => a + l.length, 0),
  };
  return { loaded: { entries: out, S, analysis }, ids, total: n };
}

/** Metadata/plate_3.png -> Metadata/plate_1.png etc. inside a text block. */
function renamePlateRefs(text: string, ids: Map<number, number>): string {
  return text.replace(/(Metadata\/(?:plate|plate_no_light|top|pick)_)(\d+)((?:_small)?\.(?:png|json|gcode))/gi, (m, a, d, b) => {
    const to = ids.get(+d);
    return to ? `${a}${to}${b}` : m;
  });
}

/** Pauses are planned per original plate; keep those on chosen plates, with new plate numbers. */
export function selectPauses(opts: ConvertOptions, ids: Map<number, number>): ConvertOptions {
  if (!opts.pauses) return opts;
  return { ...opts, pauses: opts.pauses.filter((p) => ids.has(p.plate)).map((p) => ({ ...p, plate: ids.get(p.plate)! })) };
}

