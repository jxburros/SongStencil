// Generated voicings (§17.5, §16.5): chord shapes for any fretted instrument and tuning the default
// table does not cover, and in-range voicings for instruments without strings.
import { chordIntervals, type ChordSymbol } from "./chord.js";
import type { Position } from "./musicstring.js";
import type { Strings } from "./fingering.js";
import { midiOf, parsePitch, pcValue, pitchToString, spellMidi } from "./pitch.js";
import type { InstrumentInfo } from "./instruments.js";

/** A voicing id written with letters, digits and hyphens only, so a `voicing=` modifier can name it. */
export function voicingIdBase(chord: ChordSymbol): string {
  return chord.text.replace(/#/g, "sharp").replace(/\//g, "-over-").replace(/[^A-Za-z0-9-]/g, "");
}

function pcs(chord: ChordSymbol): { required: Set<number>; optional: Set<number>; bass: number; root: number } {
  const root = pcValue(chord.root!);
  const ivs = chordIntervals(chord);
  const optional = new Set<number>();
  const required = new Set<number>();
  for (const iv of ivs) required.add((root + iv) % 12);
  // §17.5: the perfect fifth may be left out of a chord of four or more tones
  if (ivs.length >= 4 && ivs.includes(7)) {
    required.delete((root + 7) % 12);
    optional.add((root + 7) % 12);
  }
  const bass = chord.bass ? pcValue(chord.bass) : root;
  required.add(bass);
  return { required, optional, bass, root };
}

interface Shape {
  positions: Position[];
  low: number; // lowest fretted fret, 0 when every string is open
  score: number[];
}

function better(a: number[], b: number[]): boolean {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/**
 * Chord shapes for a fretted part, one per hand position, best first within each position.
 * Rules: the strings used are adjacent; every chord tone sounds (the fifth may be left out of a chord
 * of four or more tones; ninths and elevenths of thirteenth chords may be left out when the
 * instrument has too few strings); no other pitch class sounds; fretted notes lie within four frets,
 * and at most three of them lie above the lowest fretted fret (the rest are barred). On an instrument
 * with six or more strings the lowest note is the root or the slash bass; on smaller, often re-entrant
 * instruments (ukulele, mandolin, banjo) any inversion is allowed. A bass instrument plays the root
 * (or the slash bass) alone.
 */
export function fretVoicings(chord: ChordSymbol, strings: Strings, family: InstrumentInfo["family"]): { id: string; positions: Position[] }[] {
  const n = strings.tuning.length;
  const open = (s: number) => strings.tuning[n - s] + strings.capo; // string 1 is the highest
  const maxFret = strings.frets - strings.capo;
  const base = voicingIdBase(chord);
  const { required, optional, bass } = pcs(chord);

  if (family === "bass") {
    // the bass note in the lowest octave the instrument has, on every string that reaches it
    const lowest = Math.min(...strings.tuning) + strings.capo;
    let target = lowest;
    while (((target % 12) + 12) % 12 !== bass) target++;
    const out: { id: string; positions: Position[] }[] = [];
    for (const pitch of [target, target + 12]) {
      for (let s = n; s >= 1; s--) {
        const f = pitch - open(s);
        if (f >= 0 && f <= maxFret) out.push({ id: `${base}-root-s${s}f${f}`, positions: [{ string: s, fret: f }] });
      }
    }
    return out;
  }

  // drop tones a small instrument cannot hold: ninth and eleventh of extended chords
  const root = pcValue(chord.root!);
  const req = new Set(required);
  for (const iv of [17, 14]) {
    if (req.size <= n) break;
    const pc = (root + iv) % 12;
    if (req.has(pc) && pc !== bass) {
      req.delete(pc);
      optional.add(pc);
    }
  }
  if (req.size > n) return [];
  const allowed = new Set([...req, ...optional]);
  const mustBass = n >= 6 || chord.bass !== undefined;
  const minStrings = n <= 4 ? n : n === 5 ? 4 : Math.max(3, req.size);

  const best = new Map<number, Shape>();
  let bestOpen: Shape | null = null;
  for (let low = 1; low <= maxFret; low++) {
    const options: (number | null)[][] = [];
    for (let s = 1; s <= n; s++) {
      const o: (number | null)[] = [null];
      for (const f of [0, low, low + 1, low + 2, low + 3]) {
        if (f > maxFret) continue;
        if (allowed.has((open(s) + f) % 12) && !o.includes(f)) o.push(f);
      }
      options.push(o);
    }
    const pick: (number | null)[] = new Array(n).fill(null);
    const visit = (s: number) => {
      if (s > n) {
        consider(pick, low);
        return;
      }
      for (const f of options[s - 1]) {
        pick[s - 1] = f;
        visit(s + 1);
      }
      pick[s - 1] = null;
    };
    visit(1);
  }

  function consider(pick: (number | null)[], window: number) {
    const used = pick.map((f, i) => (f === null ? -1 : i)).filter((i) => i >= 0);
    if (used.length < minStrings) return;
    if (used[used.length - 1] - used[0] !== used.length - 1) return; // adjacent strings only
    const fretted = used.map((i) => pick[i]!).filter((f) => f > 0);
    const low = fretted.length ? Math.min(...fretted) : 0;
    if (fretted.length && low !== window) return; // counted once, under its own hand position
    if (!fretted.length && window !== 1) return;
    if (fretted.length && Math.max(...fretted) - low > 3) return;
    if (fretted.filter((f) => f > low).length > 3) return;
    const sounding = used.map((i) => ({ s: i + 1, f: pick[i]!, midi: open(i + 1) + pick[i]! }));
    const classes = new Set(sounding.map((x) => x.midi % 12));
    for (const pc of req) if (!classes.has(pc)) return;
    const lowest = sounding.reduce((a, x) => (x.midi < a.midi ? x : a));
    if (mustBass && lowest.midi % 12 !== bass) return;
    const score = [
      used.length, // fuller first
      lowest.midi % 12 === bass ? 1 : 0, // root (or slash bass) at the bottom
      [...optional].filter((pc) => classes.has(pc)).length, // optional tones present
      -fretted.length, // fewer fingers
      -fretted.reduce((a, f) => a + f, 0),
    ];
    const positions = sounding.map((x) => ({ string: x.s, fret: x.f })).sort((a, b) => b.string - a.string);
    const cur = best.get(low);
    if (!cur || better(score, cur.score)) best.set(low, { positions, low, score });
    if (sounding.some((x) => x.f === 0) && sounding.every((x) => x.f <= 4) && (!bestOpen || better(score, bestOpen.score))) bestOpen = { positions, low, score };
  }

  // like a chord book: a chord that has an open-position shape (open strings, nothing above fret 4)
  // is offered in that shape only; otherwise every hand position's movable shape is a candidate
  if (bestOpen) return [{ id: `${base}-open`, positions: (bestOpen as Shape).positions }];
  const shapes = [...best.values()].sort((a, b) => a.low - b.low);
  return shapes.map((sh) => ({ id: `${base}-g${sh.low}`, positions: sh.positions }));
}

/**
 * A voicing in pitches for a part without strings. Keyboards and synths keep the block voicing of
 * §16.5 (root in octave 3, chord tones above, slash bass below). Other instruments get the chord
 * moved into their range and thinned to what they can sound at once: a single-line instrument (wind,
 * brass, voice) plays the root, or the slash bass.
 */
export function pitchVoicing(chord: ChordSymbol, fifths: number, info: InstrumentInfo): { id: string; pitches: string[] } {
  const rootPitch = parsePitch(chord.root! + "3")!;
  const r = midiOf(rootPitch);
  if (info.family === "keys" || info.family === "synth" || info.polyphony === undefined) {
    const out = chordIntervals(chord).map((i) => (i === 0 ? pitchToString(rootPitch) : pitchToString(spellMidi(r + i, fifths))));
    if (chord.bass) out.unshift(pitchToString(spellMidi(midiOf(parsePitch(chord.bass + "2")!), fifths)));
    return { id: "block", pitches: out };
  }
  const lo = midiOf(info.range[0]);
  const hi = midiOf(info.range[1]);
  const target = lo + Math.round((hi - lo) / 3);
  // the pitch with this pitch class nearest the target that fits the range
  const place = (pc: number): number => {
    let best = -1;
    for (let m = lo; m <= hi; m++) if (((m % 12) + 12) % 12 === pc && (best < 0 || Math.abs(m - target) < Math.abs(best - target))) best = m;
    return best < 0 ? target : best;
  };
  const spell = (m: number, letterOf?: string) => {
    if (letterOf) {
      const want = parsePitch(letterOf + "4")!;
      const octave = Math.floor((m - (midiOf(want) - 60)) / 12) - 1;
      const p = { ...want, octave };
      if (midiOf(p) === m) return pitchToString(p);
    }
    return pitchToString(spellMidi(m, fifths));
  };
  const rootPc = pcValue(chord.root!);
  if ((info.polyphony ?? 1) <= 1) {
    const pc = chord.bass ? pcValue(chord.bass) : rootPc;
    return { id: "root", pitches: [spell(place(pc), chord.bass ?? chord.root)] };
  }
  // keep the root, then the most defining tones, up to the polyphony
  let ivs = chordIntervals(chord);
  const priority = (iv: number) => (iv === 0 ? 0 : iv === 3 || iv === 4 ? 1 : iv === 10 || iv === 11 || iv === 9 ? 2 : iv === 7 ? 5 : 3);
  ivs = [...ivs].sort((a, b) => priority(a) - priority(b) || a - b).slice(0, info.polyphony).sort((a, b) => a - b);
  let base = place(rootPc);
  while (base + ivs[ivs.length - 1] > hi && base - 12 >= lo) base -= 12;
  const pitches = ivs.map((iv) => (iv === 0 ? spell(base, chord.root) : spell(base + iv)));
  return { id: `block${ivs.length}`, pitches };
}
