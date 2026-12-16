// Input: build_profiles.py output from the pinned Orca tree WITHOUT a Bambu Studio override.
// Keep only differences from FilaShift's export presets. Intern repeated templates across nozzles.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const root = process.argv[2];
if (!root) throw Error("Pass the Orca-only profile output directory");
const read = path => JSON.parse(readFileSync(path, "utf8"));
const table = new Map(), profiles = {};
function delta(base, native) {
  const changes = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(native)])) {
    if (JSON.stringify(base[k]) === JSON.stringify(native[k])) continue;
    const value = JSON.stringify(native[k] ?? null);
    if (!table.has(value)) table.set(value, table.size);
    changes[k] = table.get(value);
  }
  return changes;
}
for (const file of readdirSync(root).sort()) {
  const exported = join("client/public/profiles", file);
  if (!file.startsWith("bambu-lab-") || !existsSync(exported)) continue;
  const base = read(exported), native = read(join(root, file));
  if (base.machine !== native.machine) continue;
  const presets = {};
  for (const group of ["processes", "filaments"]) {
    const available = Object.values(native[group]);
    for (const preset of Object.values(base[group])) {
      const match = available.find(p => p.name === preset.name);
      presets[preset.name] = match ? delta(preset.values, match.values) : null;
    }
  }
  profiles[base.machine] = { machine: delta(base.machineValues, native.machineValues), presets };
}
if (!table.size) throw Error("No native differences found. Check the input directory.");
// No matching Orca preset: use the exact exported Bambu Studio preset.
// Never silently replace its start code with a different machine's template.
for (const file of readdirSync("client/public/profiles").sort()) {
  if (!file.startsWith("bambu-lab-")) continue;
  const base = read(join("client/public/profiles", file));
  if (!profiles[base.machine])
    profiles[base.machine] = { machine: {}, presets: {}, exportId: base.id };
}
writeFileSync("wasm/orca-slice/system-presets.json", JSON.stringify({
  values: Array.from(table.keys(), v => JSON.parse(v)), profiles
}) + "\n");
console.log(Object.keys(profiles).length, "machines,", table.size, "unique overrides");
