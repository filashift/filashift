import { strFromU8, strToU8 } from "fflate";
import { readArchive } from "./archive";
import { writeZip } from "./zip-out";
import type { Dict, PrinterProfile } from "./types";

type Delta = Record<string, number>;
export type SystemPresets = {
  values: unknown[];
  profiles: Record<string, { machine: Delta; presets: Record<string, Delta | null>; exportId?: string }>;
};

// Native Orca refreshes named presets on project load. Only touch the
// test copy, never the user's converted project or cached profile.
export function resolveTestSlice(bytes: Uint8Array, profile: PrinterProfile, library: SystemPresets): Uint8Array {
  const path = "Metadata/project_settings.config";
  const archive = readArchive(bytes);
  const c: Dict = JSON.parse(strFromU8(archive[path]));
  const ids: string[] = c.filament_settings_id;
  const diff: string[] = c.different_settings_to_system;
  if (!Array.isArray(ids) || !Array.isArray(diff) || diff.length !== ids.length + 2)
    throw new Error("Missing or inconsistent project preset changes");
  const changed = diff.map(s => new Set(s.split(";")));
  const native = library.profiles[profile.machine];
  if (profile.vendor === "Bambu Lab" && (!native || (native.exportId && native.exportId !== profile.id)))
    throw new Error("No matching OrcaSlicer system preset for " + profile.machine);
  const defaults = (base: Dict, delta?: Delta | null): Dict => {
    if (delta === null) return {}; // no named system preset: retain project settings
    if (!delta) return base;
    const result = { ...base };
    for (const [key, index] of Object.entries(delta)) {
      const value = library.values[index];
      if (value === null) delete result[key];
      else result[key] = value;
    }
    return result;
  };
  const apply = (values: Dict, index: number) => {
    for (const [key, value] of Object.entries(values))
      if (Object.hasOwn(c, key) && !changed[index].has(key)) c[key] = value;
  };
  if (profile.machine !== c.printer_settings_id) throw new Error("Printer preset does not match this project");
  apply(defaults(profile.machineValues, native?.machine), ids.length + 1);
  const process = profile.processes.find((p: {name: string}) => p.name === c.print_settings_id);
  if (process) apply(defaults(process.values, native?.presets[process.name]), 0);
  const presets = Object.values(profile.filaments);
  ids.forEach((id, i) => {
    const preset = presets.find(p => p.name === id);
    if (!preset) return;
    for (const [key, value] of Object.entries(defaults(preset.values, native?.presets[id]))) {
      if (changed[i + 1].has(key) || !Array.isArray(c[key]) || c[key].length !== ids.length) continue;
      // Converter output uses one value per filament, not per extruder variant.
      if (key === "filament_colour" || key === "filament_extruder_variant") continue;
      if (Array.isArray(value) && !value.length) continue;
      c[key][i] = Array.isArray(value) ? value[0] : value;
    }
  });
  // The exported machine defaults include an empty ID, not a native replacement.
  if (native?.exportId) c.printer_settings_id = profile.machine;
  archive[path] = strToU8(JSON.stringify(c));
  return writeZip(archive, 1);
}
