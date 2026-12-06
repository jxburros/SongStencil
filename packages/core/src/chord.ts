// Chord symbols (§6.3) and Roman numerals (§6.5).
import { parsePitchClass, pcValue, LETTERS, type Key } from "./pitch.js";

export interface ChordSymbol {
  text: string;
  nc: boolean;
  root?: string;
  quality?: string;
  extensions?: string[];
  alterations?: string[];
  bass?: string;
}

// Quality → intervals in semitones above the root.
export const QUALITIES: Record<string, number[]> = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  "5": [0, 7],
  "6": [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  "7": [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  mMaj7: [0, 3, 7, 11],
  m7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
  "9": [0, 4, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  m9: [0, 3, 7, 10, 14],
  "11": [0, 4, 7, 10, 14, 17],
  m11: [0, 3, 7, 10, 14, 17],
  "13": [0, 4, 7, 10, 14, 17, 21],
  maj13: [0, 4, 7, 11, 14, 17, 21],
  m13: [0, 3, 7, 10, 14, 17, 21],
  add9: [0, 4, 7, 14],
  add11: [0, 4, 7, 17],
  add13: [0, 4, 7, 21],
};
const EXTENSIONS: Record<string, number> = { sus2: 2, sus4: 5, add9: 14, add11: 17, add13: 21 };
const ALTERATIONS = ["b5", "#5", "b9", "#9", "#11", "b13"];
const QUALITY_TOKENS = Object.keys(QUALITIES)
  .filter((q) => q !== "")
  .sort((a, b) => b.length - a.length);

export function parseChordSymbol(text: string): ChordSymbol | null {
  if (text === "N.C.") return { text, nc: true };
  const slash = text.indexOf("/");
  const main = slash >= 0 ? text.slice(0, slash) : text;
  const bass = slash >= 0 ? text.slice(slash + 1) : undefined;
  if (bass !== undefined && !/^[A-G](#|b)?$/.test(bass)) return null;
  const m = /^([A-G](?:#|b)?)(.*)$/.exec(main);
  if (!m) return null;
  const root = m[1];
  let rest = m[2];
  let quality = "";
  for (const q of QUALITY_TOKENS) {
    if (rest.startsWith(q)) {
      // "m7b5" must not be read as "m7" + alteration "b5"; longest match handles it.
      quality = q;
      rest = rest.slice(q.length);
      break;
    }
  }
  const extensions: string[] = [];
  let progressed = true;
  while (progressed && rest) {
    progressed = false;
    for (const e of Object.keys(EXTENSIONS)) {
      if (rest.startsWith(e)) {
        extensions.push(e);
        rest = rest.slice(e.length);
        progressed = true;
        break;
      }
    }
  }
  const alterations: string[] = [];
  let lastIdx = -1;
  while (rest) {
    const a = ALTERATIONS.find((x) => rest.startsWith(x));
    if (!a) return null;
    const idx = ALTERATIONS.indexOf(a);
    if (idx <= lastIdx) return null; // §6.3: alterations in the listed order
    lastIdx = idx;
    alterations.push(a);
    rest = rest.slice(a.length);
  }
  return { text, nc: false, root, quality, extensions, alterations, bass };
}

/** Semitone intervals above the root, before the bass is added. */
export function chordIntervals(c: ChordSymbol): number[] {
  if (c.nc) return [];
  const set = new Set(QUALITIES[c.quality ?? ""].map((i) => i % 12));
  for (const e of c.extensions ?? []) {
    if (e === "sus2" || e === "sus4") {
      set.delete(3);
      set.delete(4);
    }
    set.add(EXTENSIONS[e] % 12);
  }
  for (const a of c.alterations ?? []) {
    if (a === "b5") {
      set.delete(7);
      set.add(6);
    } else if (a === "#5") {
      set.delete(7);
      set.add(8);
    } else if (a === "b9") {
      set.delete(2);
      set.add(1);
    } else if (a === "#9") {
      set.delete(2);
      set.add(3);
    } else if (a === "#11") {
      set.delete(5);
      set.add(6);
    } else if (a === "b13") {
      set.delete(9);
      set.add(8);
    }
  }
  return [...set].sort((a, b) => a - b);
}

/** Sounding pitch classes: chord tones plus the bass of a slash chord (§17.5). */
export function chordPitchClasses(c: ChordSymbol): Set<number> {
  const out = new Set<number>();
  if (c.nc || !c.root) return out;
  const r = pcValue(c.root);
  for (const i of chordIntervals(c)) out.add((r + i) % 12);
  if (c.bass) out.add(pcValue(c.bass));
  return out;
}

/** Same root, quality and bass by pitch class (§17.5). */
export function chordsMatch(a: ChordSymbol, b: ChordSymbol, transposeA = 0): boolean {
  if (a.nc || b.nc) return a.nc === b.nc;
  const ra = (pcValue(a.root!) + transposeA + 120) % 12;
  if (ra !== pcValue(b.root!)) return false;
  const qa = chordIntervals(a).join(",");
  const qb = chordIntervals(b).join(",");
  if (qa !== qb) return false;
  const ba = a.bass ? (pcValue(a.bass) + transposeA + 120) % 12 : ra;
  const bb = b.bass ? pcValue(b.bass) : pcValue(b.root!);
  return ba === bb;
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
const MODE_STEPS: Record<string, number[]> = {
  major: MAJOR_STEPS,
  ionian: MAJOR_STEPS,
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  "harmonic-minor": [0, 2, 3, 5, 7, 8, 11],
  "melodic-minor": [0, 2, 3, 5, 7, 9, 11],
  locrian: [0, 1, 3, 5, 6, 8, 10],
};

/** Roman numeral of a chord in a key (§6.5). Computed for display, never stored. */
export function romanNumeral(c: ChordSymbol, key: Key): string | null {
  if (c.nc || !key.tonic || key.mode === "none" || !c.root) return null;
  const tonic = parsePitchClass(key.tonic)!;
  const root = parsePitchClass(c.root)!;
  const degree = (LETTERS.indexOf(root.letter) - LETTERS.indexOf(tonic.letter) + 7) % 7;
  const steps = MODE_STEPS[key.mode] ?? MAJOR_STEPS;
  const actual = (pcValue(root) - pcValue(tonic) + 12) % 12;
  let diff = actual - steps[degree];
  if (diff > 6) diff -= 12;
  if (diff < -6) diff += 12;
  const prefix = diff < 0 ? "b".repeat(-diff) : "#".repeat(diff);
  const iv = chordIntervals(c);
  const minor = iv.includes(3) && !iv.includes(4);
  const dim = minor && iv.includes(6) && !iv.includes(7);
  const aug = iv.includes(4) && iv.includes(8) && !iv.includes(7);
  let numeral = ROMAN[degree];
  if (minor) numeral = numeral.toLowerCase();
  let suffix = "";
  if (dim) suffix = iv.includes(10) ? "ø" : "°";
  else if (aug) suffix = "+";
  const q = c.quality ?? "";
  if (/7|9|11|13/.test(q) && !dim) suffix += q.includes("maj") || q === "mMaj7" ? "maj7" : "7";
  else if (dim && (q === "dim7" || q === "m7b5")) suffix += "7";
  let bass = "";
  if (c.bass) {
    const b = (pcValue(c.bass) - pcValue(root) + 12) % 12;
    const third = minor ? 3 : 4;
    bass = b === third ? "/3" : b === 7 ? "/5" : b === 10 || b === 11 ? "/7" : `/${c.bass}`;
  }
  return `${prefix}${numeral}${suffix}${bass}`;
}
