import { defaultFilter } from "cmdk";

const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Printer picker score: whole-word matches first, then word-prefix matches, then the picker's
 * usual loose letter matching. One rule for every printer; the set of matching printers is unchanged.
 */
export function rankPrinter(value: string, search: string, keywords?: string[]): number {
  const loose = defaultFilter(value, search, keywords);
  if (!loose) return 0;
  const words = fold(search).split(" ").filter(Boolean);
  if (!words.length) return loose;
  const hay = ` ${fold([value, ...(keywords || [])].join(" "))} `;
  if (words.every((w) => hay.includes(` ${w} `))) return 2 + loose;
  if (words.every((w) => hay.includes(` ${w}`))) return 1 + loose;
  return loose;
}
