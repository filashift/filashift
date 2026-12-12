// My spools live only in this browser's localStorage (key below); nothing is sent anywhere.
// Matching compares material and approximate color only. It says nothing about reel size, feeders or print quality.
import { useEffect, useState } from "react";

export const SPOOLS_KEY = "filashift.mySpools.v1";
const EVENT = "filashift-my-spools";
export const MAX_SPOOLS = 60;
export const SPOOL_MATERIALS = ["PLA", "PLA-CF", "PETG", "PETG-CF", "ABS", "ASA", "TPU", "PA", "PA-CF", "PC", "PCTG", "HIPS", "PVA", "PP"];

export interface Spool { id: string; type: string; color: string; name?: string }

const hex = (c: string) => {
  const m = /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec((c || "").trim());
  return m ? `#${m[1].toUpperCase()}` : null;
};
const typeKey = (t: string) => (t || "").trim().toUpperCase().replace(/\s+/g, " ");

export function loadSpools(): Spool[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SPOOLS_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((s) => {
      const color = hex(s?.color);
      const type = typeof s?.type === "string" ? typeKey(s.type).slice(0, 24) : "";
      if (!color || !type) return [];
      const name = typeof s.name === "string" ? s.name.slice(0, 40) : undefined;
      return [{ id: typeof s.id === "string" ? s.id : `${type}-${color}`, type, color, ...(name ? { name } : {}) }];
    }).slice(0, MAX_SPOOLS);
  } catch { return []; }
}

export function saveSpools(list: Spool[]) {
  try {
    if (list.length) localStorage.setItem(SPOOLS_KEY, JSON.stringify(list.slice(0, MAX_SPOOLS)));
    else localStorage.removeItem(SPOOLS_KEY);
  } catch {}
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

export function newSpool(type: string, color: string, name?: string): Spool | null {
  const c = hex(color), t = typeKey(type).slice(0, 24);
  if (!c || !t) return null;
  const n = (name || "").trim().slice(0, 40);
  return { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, type: t, color: c, ...(n ? { name: n } : {}) };
}

export function useMySpools(): Spool[] {
  const [list, setList] = useState<Spool[]>([]);
  useEffect(() => {
    const read = () => setList(loadSpools());
    read();
    const onStorage = (e: StorageEvent) => { if (e.key === SPOOLS_KEY || e.key === null) read(); };
    window.addEventListener(EVENT, read);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(EVENT, read); window.removeEventListener("storage", onStorage); };
  }, []);
  return list;
}

// CIE76 color difference in Lab space (D65). Below SIMILAR, two swatches read as the same color family.
const SIMILAR = 20;
function lab(h: string): [number, number, number] {
  const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92));
  const [r, g, b] = v;
  const xyz = [(r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, r * 0.2126 + g * 0.7152 + b * 0.0722, (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883];
  const f = xyz.map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
}
export function colorDistance(a: string, b: string): number {
  const x = hex(a), y = hex(b);
  if (!x || !y) return Infinity;
  const p = lab(x), q = lab(y);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** The closest saved spool with the same material and a similar color, or null. */
export function matchSpool(list: Spool[], type: string, color: string): Spool | null {
  const t = typeKey(type);
  let best: Spool | null = null, d = Infinity;
  for (const s of list) {
    if (s.type !== t) continue;
    const e = colorDistance(s.color, color);
    if (e < d) { d = e; best = s; }
  }
  return best && d <= SIMILAR ? best : null;
}
