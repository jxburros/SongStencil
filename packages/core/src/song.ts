// Helpers over the song JSON: bar lengths, shorthand expansion, carried meter/key/tempo (§5, §8, §9.8).
import { Frac } from "./fraction.js";
import { parseBar, expandedBarEvents, type Ev, type ParseOptions } from "./musicstring.js";

import type { Song } from "./model.js";
export type { Song } from "./model.js";

export function meterLength(meter: { sig: string }): Frac {
  const [b, u] = meter.sig.split("/").map((x) => BigInt(x));
  return new Frac(b, u);
}

export function clone<T>(x: T): T {
  return x === undefined ? x : JSON.parse(JSON.stringify(x));
}

export function sectionById(song: Song, id: string): any | undefined {
  return (song.sections ?? []).find((s: any) => s?.id === id);
}

export function partById(song: Song, id: string): any | undefined {
  return (song.parts ?? []).find((p: any) => p?.id === id);
}

/** One entry per section bar after shorthand expansion. */
export interface BarEntry {
  bar: number; // section bar, 1-based
  src: number; // index in the source `bars` array
  value: string | { events: Ev[] }; // the music string or expanded bar for this bar
  shorthand?: "R" | "%";
}

/** Expands `R*n`, `%` and `%*n` (§9.8). `%` copies the previous bar without tags. */
export function expandBarEntries(bars: any[]): { entries: BarEntry[]; problems: { src: number; code: string; message: string }[] } {
  const entries: BarEntry[] = [];
  const problems: { src: number; code: string; message: string }[] = [];
  bars.forEach((b, src) => {
    if (typeof b === "string") {
      let m: RegExpExecArray | null;
      if ((m = /^R\*([1-9][0-9]*)$/.exec(b))) {
        for (let i = 0; i < Number(m[1]); i++) entries.push({ bar: entries.length + 1, src, value: "R", shorthand: "R" });
        return;
      }
      if ((m = /^%(?:\*([1-9][0-9]*))?$/.exec(b))) {
        const n = m[1] ? Number(m[1]) : 1;
        if (entries.length === 0) {
          problems.push({ src, code: "E-REPEAT-START", message: "% cannot be the first bar of a section." });
          for (let i = 0; i < n; i++) entries.push({ bar: entries.length + 1, src, value: "R", shorthand: "%" });
          return;
        }
        const prev = entries[entries.length - 1].value;
        for (let i = 0; i < n; i++) entries.push({ bar: entries.length + 1, src, value: stripTags(prev), shorthand: "%" });
        return;
      }
    }
    entries.push({ bar: entries.length + 1, src, value: b });
  });
  return { entries, problems };
}

function stripTags(v: string | { events: Ev[] }): string | { events: Ev[] } {
  if (typeof v === "string") return v.replace(/#[a-z][a-z0-9_-]*/g, "");
  return { ...v, events: v.events.map((e) => {
    const c = { ...e };
    delete c.tag;
    return c;
  }) };
}

/** Parses one bar value (string or expanded object) into events. */
export function barEvents(value: any, kind: "part" | "chords", barLength: Frac, opts: ParseOptions = {}) {
  if (typeof value === "string") return parseBar(value, kind, barLength, opts);
  if (value && Array.isArray(value.events)) return { events: expandedBarEvents(value), problems: [] };
  return { events: [] as Ev[], problems: [{ code: "E-SYNTAX", message: "A bar must be a music string or an expanded bar." }] };
}

export interface CarryState {
  meter: any;
  key: any;
  tempo: any;
}

/** Meter in effect at each bar of a section (index 0 is the pickup), given the meter at its start. */
export function sectionBarLengths(section: any, startMeter: any): { lengths: Frac[]; meters: any[]; endMeter: any } {
  let meter = startMeter;
  const lengths: Frac[] = [];
  const meters: any[] = [];
  // A meter change off the barline is E-METER-OFFSET (§8.2); it does not change bar lengths.
  const events = (section.events ?? []).filter((e: any) => e?.meter && (e.at?.offset ?? "0") === "0");
  const pickupEvent = events.find((e: any) => e.at?.bar === 0);
  if (pickupEvent) meter = pickupEvent.meter;
  lengths.push(section.pickup ? Frac.parse(section.pickup) : Frac.ZERO);
  meters.push(meter);
  for (let b = 1; b <= (section.bars ?? 0); b++) {
    const ev = events.find((e: any) => e.at?.bar === b);
    if (ev) meter = ev.meter;
    lengths.push(meterLength(meter));
    meters.push(meter);
  }
  return { lengths, meters, endMeter: meter };
}

/**
 * Walks the arrangement and returns the meter/key/tempo in effect at the start of each instance,
 * carried across instance boundaries (§5.4, §8.1).
 */
export function carriedStarts(song: Song): Map<string, CarryState> {
  const out = new Map<string, CarryState>();
  let state: CarryState = { meter: song.global?.meter, key: song.global?.key, tempo: song.global?.tempo };
  for (const inst of song.arrangement ?? []) {
    const sec = sectionById(song, inst?.section);
    if (!sec) continue;
    const start: CarryState = {
      meter: inst.meter ?? sec.meter ?? state.meter,
      key: inst.key ?? sec.key ?? state.key,
      tempo: inst.tempo ?? sec.tempo ?? state.tempo,
    };
    out.set(inst.id, start);
    const end = { ...start };
    for (const e of sec.events ?? []) {
      if (e.meter) end.meter = e.meter;
      if (e.key) end.key = e.key;
      if (e.tempo) end.tempo = { unit: "1/4", ...e.tempo };
    }
    state = end;
  }
  return out;
}

/** Meter at the start of a section definition: its own, or that of its first instance, or the global one. */
export function sectionStartMeter(song: Song, section: any, starts?: Map<string, CarryState>): any {
  if (section.meter) return section.meter;
  const s = starts ?? carriedStarts(song);
  const first = (song.arrangement ?? []).find((i: any) => i?.section === section.id);
  if (first && s.get(first.id)) return s.get(first.id)!.meter;
  return song.global?.meter ?? { sig: "4/4" };
}

/** Custom modifier names declared in definitions (§20.2). */
export function customModNames(song: Song): Set<string> {
  const out = new Set<string>();
  for (const k of Object.keys(song?.definitions?.articulations ?? {})) out.add(k);
  for (const k of Object.keys(song?.definitions?.techniques ?? {})) out.add(k);
  return out;
}

/** Section part entry with pickup, defaults and bars, or "tacet". */
export function partEntry(section: any, partId: string): any {
  return section?.parts?.[partId];
}
