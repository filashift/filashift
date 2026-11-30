type Extent = readonly [number, number];

/** Rectangle comparison only; excludes toolhead, brim, and other clearances. */
export function quarterTurnFit(size?: Extent, bed?: Extent) {
  if (!size || !bed || ![...size, ...bed].every(n => Number.isFinite(n) && n > 0)) return "unknown";
  if (size[0] <= bed[0] && size[1] <= bed[1]) return "within";
  return size[1] <= bed[0] && size[0] <= bed[1] ? "quarter-turn" : "neither";
}
