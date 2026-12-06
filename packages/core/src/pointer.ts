// Mapping between source array indexes and section bars when shorthands are used (§9.8).

/** The section bar number at which source entry `index` of a `bars` array starts. */
export function sourceIndexToBar(bars: any[], index: number): number {
  let bar = 1;
  for (let i = 0; i < index && i < bars.length; i++) {
    const b = bars[i];
    const m = typeof b === "string" ? /^(?:R|%)\*([1-9][0-9]*)$/.exec(b) : null;
    bar += m ? Number(m[1]) : 1;
  }
  return bar;
}

/** Number of section bars a `bars` array covers, counting shorthands. */
export function countBars(bars: any[]): number {
  return sourceIndexToBar(bars, bars.length) - 1;
}
