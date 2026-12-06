// Closed vocabularies of v0.1: instruments (§7.2), drums (§9.7, §22.1), modifiers (§11), dynamics (§11.4, §16.2).

export interface InstrumentInfo {
  range: [string, string];
  octaveUp: boolean; // written an octave above sounding (§7.2)
  program: number; // General MIDI program, 0-127 (§22.1)
  placeholderProgram?: boolean;
  strings?: { tuning: string[]; frets: number };
  drums?: boolean;
  clef: "treble" | "bass" | "percussion";
  family: "guitar" | "bass" | "keys" | "voice" | "strings" | "drums" | "other";
}

const STD = ["E2", "A2", "D3", "G3", "B3", "E4"];

export const INSTRUMENTS: Record<string, InstrumentInfo> = {
  "guitar.acoustic": { range: ["E2", "E6"], octaveUp: true, program: 25, strings: { tuning: STD, frets: 20 }, clef: "treble", family: "guitar" },
  "guitar.electric": { range: ["E2", "E6"], octaveUp: true, program: 27, strings: { tuning: STD, frets: 22 }, clef: "treble", family: "guitar" },
  "guitar.nylon": { range: ["E2", "E6"], octaveUp: true, program: 24, strings: { tuning: STD, frets: 20 }, clef: "treble", family: "guitar" },
  "guitar.12string": { range: ["E2", "E6"], octaveUp: true, program: 25, strings: { tuning: STD, frets: 20 }, clef: "treble", family: "guitar" },
  "bass.electric": { range: ["E1", "G4"], octaveUp: true, program: 33, strings: { tuning: ["E1", "A1", "D2", "G2"], frets: 20 }, clef: "bass", family: "bass" },
  "bass.acoustic": { range: ["E1", "G4"], octaveUp: true, program: 32, strings: { tuning: ["E1", "A1", "D2", "G2"], frets: 20 }, clef: "bass", family: "bass" },
  ukulele: { range: ["C4", "A5"], octaveUp: false, program: 24, strings: { tuning: ["G4", "C4", "E4", "A4"], frets: 18 }, clef: "treble", family: "guitar" },
  banjo: { range: ["C3", "A5"], octaveUp: false, program: 105, strings: { tuning: ["G4", "D3", "G3", "B3", "D4"], frets: 22 }, clef: "treble", family: "guitar" },
  piano: { range: ["A0", "C8"], octaveUp: false, program: 0, clef: "treble", family: "keys" },
  "keys.electric": { range: ["A0", "C8"], octaveUp: false, program: 4, clef: "treble", family: "keys" },
  organ: { range: ["A0", "C8"], octaveUp: false, program: 16, clef: "treble", family: "keys" },
  "synth.lead": { range: ["A0", "C8"], octaveUp: false, program: 80, clef: "treble", family: "keys" },
  "synth.pad": { range: ["A0", "C8"], octaveUp: false, program: 88, clef: "treble", family: "keys" },
  "synth.bass": { range: ["A0", "C8"], octaveUp: false, program: 38, clef: "bass", family: "keys" },
  "strings.violin": { range: ["G3", "A7"], octaveUp: false, program: 40, clef: "treble", family: "strings" },
  "strings.viola": { range: ["C3", "E6"], octaveUp: false, program: 41, clef: "treble", family: "strings" },
  "strings.cello": { range: ["C2", "C6"], octaveUp: false, program: 42, clef: "bass", family: "strings" },
  "voice.soprano": { range: ["C4", "C6"], octaveUp: false, program: 52, placeholderProgram: true, clef: "treble", family: "voice" },
  "voice.alto": { range: ["F3", "F5"], octaveUp: false, program: 52, placeholderProgram: true, clef: "treble", family: "voice" },
  "voice.tenor": { range: ["C3", "C5"], octaveUp: true, program: 52, placeholderProgram: true, clef: "treble", family: "voice" },
  "voice.baritone": { range: ["G2", "G4"], octaveUp: false, program: 52, placeholderProgram: true, clef: "bass", family: "voice" },
  "voice.bass": { range: ["E2", "E4"], octaveUp: false, program: 52, placeholderProgram: true, clef: "bass", family: "voice" },
  "voice.lead": { range: ["C3", "C6"], octaveUp: true, program: 52, placeholderProgram: true, clef: "treble", family: "voice" },
  "drums.kit": { range: ["A0", "C8"], octaveUp: false, program: 0, drums: true, clef: "percussion", family: "drums" },
  percussion: { range: ["A0", "C8"], octaveUp: false, program: 0, drums: true, clef: "percussion", family: "drums" },
};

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
