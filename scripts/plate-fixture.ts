// PLATE-01 fixture from the repo's own sample: the two-color nameplate converted to a Bambu project, then laid out on
// three plates with distinct objects (no object has copies on several plates):
//   plate 1 "Nameplate"  = base + lettering (as converted)
//   plate 2 "Base only"  = a second base object
//   plate 3 "Lettering"  = a second lettering object
// Each plate gets its own thumbnail marker, prime tower spot and layer-pause entry so the checks can follow them.
import { readFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { analyze, convert, defaultMapping } from "../client/src/engine/engine";
import { plateOrigin } from "../client/src/engine/plate-select";

// one pause per plate, inside the 2.0 mm nameplate parts so every slicer reaches it
export const PAUSE_Z = [1.2, 1.0, 1.6];

export function nameplateThreePlates(root = "."): Uint8Array {
  const L = analyze(new Uint8Array(readFileSync(`${root}/client/public/samples/filashift-nameplate.3mf`)), "filashift-nameplate.3mf");
  const P = JSON.parse(readFileSync(`${root}/client/public/profiles/bambu-lab-a1.json`, "utf8"));
  const base = convert(L, P, { map: defaultMapping(L.analysis, P.slots), keepSpeeds: false, recenter: true }).bytes;
  const z = unzipSync(base);
  const S = JSON.parse(strFromU8(z["Metadata/project_settings.config"]));
  const xs = S.printable_area.map((p: string) => +p.split("x")[0]), ys = S.printable_area.map((p: string) => +p.split("x")[1]);
  const W = Math.max(...xs) - Math.min(...xs), H = Math.max(...ys) - Math.min(...ys);
  let model = strFromU8(z["3D/3dmodel.model"]);
  let ms = strFromU8(z["Metadata/model_settings.config"]);
  const copies: [string, string, number, string][] = [["2", "6", 1, "Base only"], ["4", "8", 2, "Lettering"]];
  const plates = [`  <plate>\n    <metadata key="plater_id" value="1"/>\n    <metadata key="plater_name" value="Nameplate"/>\n    <metadata key="locked" value="false"/>\n    <metadata key="thumbnail_file" value="Metadata/plate_1.png"/>\n${inst("2", 1)}${inst("4", 2)}  </plate>`];
  for (const [from, to, idx, name] of copies) {
    const obj = new RegExp(`  <object id="${from}"[\\s\\S]*?</object>\\n`).exec(model)![0];
    const comp = /objectid="(\d+)"/.exec(obj.slice(obj.indexOf("<component")))![1];
    const path = /p:path="\/([^"]+)"/.exec(obj)![1];
    const newComp = String(+to - 1), newPath = `3D/Objects/object_${to}.model`;
    // own mesh file per copy, as Bambu Studio writes it
    z[newPath] = strToU8(strFromU8(z[path]).replace(`<object id="${comp}"`, `<object id="${newComp}"`).replace(/p:UUID="0000000\d-/, `p:UUID="0000000${newComp}-`));
    z["3D/_rels/3dmodel.model.rels"] = strToU8(strFromU8(z["3D/_rels/3dmodel.model.rels"]).replace("</Relationships>", ` <Relationship Target="/${newPath}" Id="rel-${to}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n</Relationships>`));
    model = model.replace("</resources>", obj.replace(`id="${from}"`, `id="${to}"`).replace(`objectid="${comp}"`, `objectid="${newComp}"`).replace(`/${path}`, `/${newPath}`).replace(/p:UUID="0000000\d-/g, (m) => m.replace(/\d-$/, `${to}-`)).trimStart().replace(/^/, "  ") + " </resources>");
    const item = new RegExp(`<item objectid="${from}"[^>]*/>`).exec(model)![0];
    const [ox, oy] = plateOrigin(idx, 3, W, H);
    const moved = item.replace(`objectid="${from}"`, `objectid="${to}"`).replace(/p:UUID="[^"]*"/, `p:UUID="0000000${to}-0003-4c03-9d28-80fed5dfa1dc"`)
      .replace(/transform="([^"]*)"/, (_m, t) => { const v = t.split(" ").map(Number); v[9] += ox; v[10] += oy; return `transform="${v.join(" ")}"`; });
    model = model.replace("</build>", `  ${moved}\n </build>`);
    const o = new RegExp(`  <object id="${from}">[\\s\\S]*?</object>\\n`).exec(ms)![0];
    ms = ms.replace("  <plate>", o.replace(`id="${from}"`, `id="${to}"`).replace(/<part id="\d+"/, `<part id="${newComp}"`) + "  <plate>");
    plates.push(`  <plate>\n    <metadata key="plater_id" value="${idx + 1}"/>\n    <metadata key="plater_name" value="${name}"/>\n    <metadata key="locked" value="false"/>\n    <metadata key="thumbnail_file" value="Metadata/plate_${idx + 1}.png"/>\n${inst(to, 3 + idx)}  </plate>`);
  }
  ms = ms.replace(/  <plate>[\s\S]*<\/plate>\n?/, plates.join("\n") + "\n");
  z["3D/3dmodel.model"] = strToU8(model);
  z["Metadata/model_settings.config"] = strToU8(ms);
  S.wipe_tower_x = ["170", "150", "130"]; S.wipe_tower_y = ["200", "190", "180"];
  z["Metadata/project_settings.config"] = strToU8(JSON.stringify(S, null, 4));
  z["Metadata/custom_gcode_per_layer.xml"] = strToU8(`<?xml version="1.0" encoding="utf-8"?>\n<custom_gcodes_per_layer>\n${[1, 2, 3].map((p) => `<plate>\n<plate_info id="${p}"/>\n<layer top_z="${PAUSE_Z[p - 1]}" type="0" extruder="1" color="#FF0000" extra="" gcode="M600"/>\n<mode value="SingleExtruder"/>\n</plate>`).join("\n")}\n</custom_gcodes_per_layer>\n`);
  for (const p of [1, 2, 3]) z[`Metadata/plate_${p}.png`] = platePng(p);
  return zipSync(z);
}
const inst = (oid: string, id: number) => `    <model_instance>\n      <metadata key="object_id" value="${oid}"/>\n      <metadata key="instance_id" value="0"/>\n      <metadata key="identify_id" value="${1000 + id}"/>\n    </model_instance>\n`;

/** A valid 8x8 PNG whose color encodes the plate number, so a thumbnail can be traced to its plate. */
export function platePng(n: number): Uint8Array {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(8, 0); ihdr.writeUInt32BE(8, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array(8).fill([n * 40, 255 - n * 40, 128]).flat())]);
  const raw = Buffer.concat(Array(8).fill(row));
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}
