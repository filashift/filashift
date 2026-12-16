import type { Analysis, ConvertReport } from "./types";

/** Print time and filament from the source slicer's last slice, for the exported plates; null unless every one has them. */
export function sourceEstimate(report: Pick<ConvertReport, "plates">, source?: Analysis): { seconds: number; grams: number } | null {
  const est = source?.sourceEstimate;
  if (!est || !source) return null;
  const ids = report.plates?.included ?? source.plates.map(p => p.id);
  if (!ids.length || !ids.every(id => est[id])) return null;
  return ids.reduce((t, id) => ({ seconds: t.seconds + est[id].seconds, grams: t.grams + est[id].grams }), { seconds: 0, grams: 0 });
}
