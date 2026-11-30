// Printer data for the converter home page, shared by main.tsx (which waits for it before the first render on the
// home pages, so React does not replace the prerendered panel with a "loading" state) and the components.
// Each file is fetched once; the resolved value is also kept so components can start with it synchronously.
import type { PrinterIndexEntry, PrinterProfile } from "@/engine/types";
import type { TestedDoc } from "@/components/printer-picker";

let indexP: Promise<PrinterIndexEntry[]> | null = null;
let indexV: PrinterIndexEntry[] | undefined;
export function loadIndex(): Promise<PrinterIndexEntry[]> {
  return (indexP ??= fetch("./profiles/index.json")
    .then((r) => {
      if (!r.ok) throw new Error("index");
      return r.json();
    })
    .then((v) => (indexV = v)));
}
export const indexNow = () => indexV;

let testedP: Promise<TestedDoc | null> | null = null;
let testedV: TestedDoc | null | undefined;
export function loadTested(): Promise<TestedDoc | null> {
  return (testedP ??= fetch("./profiles/tested.json")
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((v) => (testedV = v)));
}
export const testedNow = () => testedV;

const profileP = new Map<string, Promise<PrinterProfile>>();
const profileV = new Map<string, PrinterProfile>();
export function loadProfile(id: string): Promise<PrinterProfile> {
  let p = profileP.get(id);
  if (!p) {
    p = fetch(`./profiles/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`Could not load the ${id} profile.`);
      return r.json();
    });
    p.then((v) => profileV.set(id, v), () => profileP.delete(id));
    profileP.set(id, p);
  }
  return p;
}
export const profileNow = (id: string) => profileV.get(id);

/** The files the home pages preload (index.html home-preload block). Resolves even on failure. */
export const DEFAULT_PRINTER = "flashforge-creator-5-pro";
export function warmHome(): Promise<unknown> {
  return Promise.allSettled([loadIndex(), loadTested(), loadProfile(DEFAULT_PRINTER)]);
}
