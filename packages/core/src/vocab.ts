// Closed vocabularies of v0.1: instruments (§7.2), drums (§9.7, §22.1), modifiers (§11), dynamics (§11.4, §16.2).

import { INSTRUMENTS, type InstrumentInfo } from "./instruments.js";
export { INSTRUMENTS, INSTRUMENT_IDS, GM_PROGRAMS, writtenOffset, type InstrumentInfo, type InstrumentFamily } from "./instruments.js";

const STD = ["E2", "A2", "D3", "G3", "B3", "E4"];

export const DRUMS: Record<string, number> = {
  kick: 36,
  "kick.2": 35,
  snare: 38,
  "snare.rim": 37,
  "snare.ghost": 38,
  stick: 37,
  clap: 39,
  "hh.closed": 42,
  "hh.pedal": 44,
  "hh.open": 46,
  "tom.high": 50,
  "tom.mid": 47,
  "tom.low": 45,
  "tom.floor": 41,
  crash: 49,
  "crash.2": 57,
  ride: 51,
  "ride.bell": 53,
  china: 52,
  splash: 55,
  tamb: 54,
  cowbell: 56,
  shaker: 70,
  // the rest of the General MIDI percussion map (added after v0.1's first list, so canonical order is kept)
  "snare.electric": 40,
  "tom.floor-high": 43,
  "tom.mid-high": 48,
  "ride.2": 59,
  vibraslap: 58,
  "bongo.high": 60,
  "bongo.low": 61,
  "conga.mute": 62,
  "conga.high": 63,
  "conga.low": 64,
  "timbale.high": 65,
  "timbale.low": 66,
  "agogo.high": 67,
  "agogo.low": 68,
  cabasa: 69,
  maracas: 70,
  "whistle.short": 71,
  "whistle.long": 72,
  "guiro.short": 73,
  "guiro.long": 74,
  claves: 75,
  "woodblock.high": 76,
  "woodblock.low": 77,
  "cuica.mute": 78,
  "cuica.open": 79,
  "triangle.mute": 80,
  "triangle.open": 81,
};
export const DRUM_ORDER = Object.keys(DRUMS);

export const ARTICULATIONS = ["stac", "stacc", "ten", "acc", "marc", "legato", "fermata", "ghost"];
export const TECHNIQUES = ["bend", "vib", "slide", "hammer", "pull", "tap", "pm", "dead", "harm", "letring", "trem", "arp"];
export const OTHER_MODS = ["tie", "dyn", "vel", "pattern", "voicing", "cue"];
/** Canonical modifier order (§19.2). */
export const MOD_ORDER = [...ARTICULATIONS, ...TECHNIQUES, ...OTHER_MODS];

export const DYNAMIC_LEVELS = ["pp", "p", "mp", "mf", "f", "ff", "fff"];
export const DYNAMIC_MARKS = [...DYNAMIC_LEVELS, "cresc", "dim", "sfz"];
export const DEFAULT_VELOCITY: Record<string, number> = { pp: 33, p: 49, mp: 64, mf: 80, f: 96, ff: 112, fff: 124 };

export const RENDER_KEYS = ["pattern", "voicing", "velocity", "gate", "grace", "fermata", "swing", "offset", "humanize", "keyswitch", "midi"];

/** Resolves a part's instrument, following a custom instrument's `base` (§20.2). */
export function instrumentInfo(song: any, id: string): InstrumentInfo & { id: string; base: string; custom?: any } {
  const custom = song?.definitions?.instruments?.[id];
  if (custom && INSTRUMENTS[custom.base]) {
    const base = INSTRUMENTS[custom.base];
    return {
      ...base,
      id,
      base: custom.base,
      custom,
      range: custom.range ?? base.range,
      program: custom.program ?? base.program,
      strings: custom.strings ? { tuning: custom.strings.tuning ?? base.strings?.tuning ?? STD, frets: custom.strings.frets ?? base.strings?.frets ?? 20 } : base.strings,
    };
  }
  const info = INSTRUMENTS[id] ?? INSTRUMENTS["piano"];
  return { ...info, id, base: id };
}

/** Strings of a part, applying its own `strings` over the instrument default (§7.3). */
export function partStrings(song: any, part: any): { tuning: string[]; capo: number; frets: number } | null {
  const info = instrumentInfo(song, part.instrument);
  const base = info.strings;
  if (!base && !part.strings) return null;
  return {
    tuning: part.strings?.tuning ?? base?.tuning ?? STD,
    capo: part.strings?.capo ?? 0,
    frets: part.strings?.frets ?? base?.frets ?? 20,
  };
}

export function isVocalPart(song: any, part: any): boolean {
  const custom = song?.definitions?.instruments?.[part.instrument];
  if (custom?.lyrics === true) return true;
  const base = custom ? custom.base : part.instrument;
  return typeof base === "string" && base.startsWith("voice.");
}
