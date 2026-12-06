// Spelled pitches, pitch classes and keys (§6.1, §6.2).

export const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
export type Letter = (typeof LETTERS)[number];
const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACC_VALUE: Record<string, number> = { "": 0, n: 0, "#": 1, "##": 2, b: -1, bb: -2 };
const LETTER_FIFTHS: Record<string, number> = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 };

export interface Pitch {
  letter: Letter;
  acc: string; // "", "#", "##", "b", "bb", "n"
  octave: number;
}

const PITCH_RE = /^([A-G])(##|#|bb|b|n)?(-1|[0-9])$/;
const PC_RE = /^([A-G])(##|#|bb|b)?$/;

export function parsePitch(text: string): Pitch | null {
  const m = PITCH_RE.exec(text);
  if (!m) return null;
  return { letter: m[1] as Letter, acc: m[2] ?? "", octave: Number(m[3]) };
}

export function isPitch(text: string): boolean {
  return PITCH_RE.test(text);
}

export function pitchToString(p: Pitch): string {
  return `${p.letter}${p.acc}${p.octave}`;
}

export function midiOf(p: Pitch | string): number {
  const q = typeof p === "string" ? parsePitch(p) : p;
  if (!q) throw new Error(`not a pitch: ${p}`);
  return 12 * (q.octave + 1) + LETTER_PC[q.letter] + ACC_VALUE[q.acc];
}

export interface PitchClass {
  letter: Letter;
  acc: string;
}

export function parsePitchClass(text: string): PitchClass | null {
  const m = PC_RE.exec(text);
  if (!m) return null;
  return { letter: m[1] as Letter, acc: m[2] ?? "" };
}

export function pcValue(pc: PitchClass | string): number {
  const q = typeof pc === "string" ? parsePitchClass(pc) : pc;
  if (!q) throw new Error(`not a pitch class: ${pc}`);
  return (((LETTER_PC[q.letter] + ACC_VALUE[q.acc]) % 12) + 12) % 12;
}

// ---- Keys ----

const MODE_DEGREE: Record<string, number> = {
  major: 0,
  ionian: 0,
  dorian: 1,
  phrygian: 2,
  lydian: 3,
  mixolydian: 4,
  minor: 5,
  aeolian: 5,
  "harmonic-minor": 5,
  "melodic-minor": 5,
  locrian: 6,
};
const MODE_SEMIS: Record<string, number> = {
  major: 0,
  ionian: 0,
  dorian: 2,
  phrygian: 4,
  lydian: 5,
  mixolydian: 7,
  minor: 9,
  aeolian: 9,
  "harmonic-minor": 9,
  "melodic-minor": 9,
  locrian: 11,
};
export const MINOR_FLAG_MODES = new Set(["minor", "aeolian", "harmonic-minor", "melodic-minor"]);

export interface Key {
  tonic: string | null;
  mode: string;
}

/** Number of sharps (positive) or flats (negative) of the key's signature. */
export function keyFifths(key: Key): number {
  if (!key.tonic || key.mode === "none") return 0;
  const pc = parsePitchClass(key.tonic);
  if (!pc) return 0;
  const degree = MODE_DEGREE[key.mode] ?? 0;
  const li = LETTERS.indexOf(pc.letter);
  const relLetter = LETTERS[(li - degree + 7) % 7];
  const relPc = (pcValue(pc) - (MODE_SEMIS[key.mode] ?? 0) + 12) % 12;
  let accNum = relPc - LETTER_PC[relLetter];
  if (accNum > 6) accNum -= 12;
  if (accNum < -6) accNum += 12;
  return LETTER_FIFTHS[relLetter] + 7 * accNum;
}

export function keyName(key: Key): string {
  if (!key.tonic || key.mode === "none") return "no key";
  const tonic = key.tonic.replace("#", "♯").replace(/b$/, "♭");
  return `${tonic} ${key.mode}`;
}

/** Letters altered by a signature of the given fifths, with their accidental value. */
export function signatureAlterations(fifths: number): Record<string, number> {
  const sharps = ["F", "C", "G", "D", "A", "E", "B"];
  const flats = ["B", "E", "A", "D", "G", "C", "F"];
  const out: Record<string, number> = {};
  if (fifths > 0) for (let i = 0; i < Math.min(fifths, 7); i++) out[sharps[i]] = 1;
  if (fifths < 0) for (let i = 0; i < Math.min(-fifths, 7); i++) out[flats[i]] = -1;
  return out;
}

// ---- Spelling ----

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

/** Spells a MIDI note number. `style` is "sharps", "flats" or a key signature in fifths. */
export function spellMidi(midi: number, style: "sharps" | "flats" | number): Pitch {
  const pc = ((midi % 12) + 12) % 12;
  let name: string;
  if (typeof style === "number") {
    const alt = signatureAlterations(style);
    // Prefer the spelling the key signature already implies.
    const candidates = [SHARP_NAMES[pc], FLAT_NAMES[pc]];
    name =
      candidates.find((c) => {
        const l = c[0];
        const a = c.length > 1 ? (c[1] === "#" ? 1 : -1) : 0;
        return (alt[l] ?? 0) === a;
      }) ?? (style >= 0 ? SHARP_NAMES[pc] : FLAT_NAMES[pc]);
  } else {
    name = style === "sharps" ? SHARP_NAMES[pc] : FLAT_NAMES[pc];
  }
  const letter = name[0] as Letter;
  const acc = name.slice(1);
  const octave = Math.floor((midi - LETTER_PC[letter] - ACC_VALUE[acc]) / 12) - 1;
  return { letter, acc, octave };
}

/** Moves a pitch by semitones; "keep" moves the letter by the same interval size it had (octaves only). */
export function transposePitch(p: Pitch, by: number, spelling: "key" | "sharps" | "flats" | "keep", fifths: number): Pitch {
  if (spelling === "keep" && by % 12 === 0) return { ...p, octave: p.octave + by / 12 };
  const midi = midiOf(p) + by;
  if (spelling === "keep") return spellMidi(midi, p.acc.startsWith("b") ? "flats" : "sharps");
  return spellMidi(midi, spelling === "key" ? fifths : spelling);
}

/**
 * Moves a spelled pitch by an interval given as letter steps and semitones (a B♭ clarinet's written
 * part is the sounding part moved by 1 step, 2 semitones). Returns null when the result would need
 * more than a double sharp or double flat.
 */
export function transposeSpelled(p: Pitch, chromatic: number, diatonic: number): Pitch | null {
  const li = LETTERS.indexOf(p.letter) + diatonic;
  const letter = LETTERS[((li % 7) + 7) % 7];
  const octave = p.octave + Math.floor(li / 7);
  const target = midiOf(p) + chromatic;
  const natural = 12 * (octave + 1) + LETTER_PC[letter];
  const acc = { "-2": "bb", "-1": "b", "0": "", "1": "#", "2": "##" }[String(target - natural)];
  if (acc === undefined) return null;
  return { letter, acc, octave };
}

/** Key-signature change (in fifths) produced by transposing by an interval of letter steps and semitones. */
export function intervalFifths(chromatic: number, diatonic: number): number {
  const d = ((diatonic % 7) + 7) % 7;
  const octaves = Math.floor(diatonic / 7);
  const BASE_FIFTHS = [0, 2, 4, -1, 1, 3, 5];
  const BASE_SEMIS = [0, 2, 4, 5, 7, 9, 11];
  return BASE_FIFTHS[d] + 7 * (chromatic - 12 * octaves - BASE_SEMIS[d]);
}
