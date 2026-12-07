// MusicXML import (§22.3, docs/musicxml-import.md): a partwise or timewise MusicXML score becomes a
// Song Stencil song, or a draft listing what is missing, plus a conversion report.
import { Frac } from "./fraction.js";
import { parseXml, child, children, textOf, numberOf, type XmlElement } from "./xml.js";
import { type Ev, type Position, printBar, sungOnsets } from "./musicstring.js";
import { LETTERS, midiOf, pitchToString, transposeSpelled, intervalFifths, spellMidi, type Pitch, type Letter } from "./pitch.js";
import { parseChordSymbol, chordIntervals, QUALITIES } from "./chord.js";
import { INSTRUMENTS, GM_PROGRAMS, type InstrumentInfo } from "./instruments.js";
import { DRUMS, DYNAMIC_LEVELS } from "./vocab.js";
import { format, songHash } from "./canonical.js";
import { validate } from "./validate.js";
import { groupReport, type ReportEntry } from "./render.js";
import type { ConversionReport } from "./export.js";
import { type Diagnostic, hasErrors } from "./diagnostics.js";
import { VERSION } from "./version.js";

export interface ImportOptions {
  /** File name of the source, for the report. */
  source?: string;
}

export interface ImportResult {
  ok: boolean;
  /** The imported song (absent only when the file is not a MusicXML score). */
  song?: any;
  /** The song in canonical form (§19). */
  text?: string;
  diagnostics: Diagnostic[];
  report?: ConversionReport & { summary: ImportSummary };
}

export interface ImportSummary {
  parts: number;
  sections: number;
  instances: number;
  bars: number;
  notes: number;
  positionsSupplied: number;
  positionsPreserved: number;
  techniques: Record<string, number>;
}

export class ImportError extends Error {}

const AUTHOR = "import:musicxml";

// ------------------------------------------------------------------------------------------------
// Reading the score

interface XNote {
  staff: number;
  voice: string;
  start: Frac;
  dur: Frac;
  grace: boolean;
  chord: boolean;
  rest: boolean;
  measureRest: boolean;
  pitch?: Pitch; // written
  microtone?: boolean;
  unpitched?: { display?: number; instrument?: string };
  tieStart: boolean;
  tieStop: boolean;
  string?: number;
  fret?: number;
  mods: Record<string, any>;
  legatoStart?: "hammer" | "pull";
  legatoStop?: "hammer" | "pull";
  slurStart: string[];
  slurStop: string[];
  slideStart: boolean;
  lyrics: { number: string; syllabic: string; text: string; extend: boolean }[];
  dynamics: string[];
  cue: boolean;
}

interface XDirection {
  start: Frac;
  staff: number;
  voice?: string;
  dynamics: string[];
  wedge?: "crescendo" | "diminuendo" | "stop";
  tempo?: { bpm: number | string; unit: string; exact: boolean; raw?: string };
  rehearsal?: string;
  words: string[];
  span?: { kind: "pm" | "letring"; stop: boolean };
  ramp?: boolean;
}

interface XMeasure {
  number: string;
  implicit: boolean;
  length: Frac; // furthest position reached
  notes: XNote[];
  directions: XDirection[];
  harmonies: { start: Frac; symbol: string }[];
  forwardRepeat: boolean;
  backwardRepeat?: number;
  endingStart?: number[];
  endingStop: boolean;
  segno: boolean;
  coda: boolean;
  dacapo: boolean;
  dalsegno: boolean;
  tocoda: boolean;
  fine: boolean;
  doubleBar: boolean;
  // state in effect at the start, and changes inside the measure
  time: { beats: number; beatType: number };
  key: { fifths: number; mode?: string };
  keyChanges: { at: Frac; key: { fifths: number; mode?: string } }[];
  tabStaves: Set<number>;
}

interface XPart {
  xid: string;
  name: string;
  abbreviation?: string;
  instruments: Map<string, { name?: string; sound?: string; program?: number; unpitched?: number }>;
  measures: XMeasure[];
  transpose: { chromatic: number; diatonic: number } | null;
  tuning: string[] | null;
  capo: number;
  percussionClef: boolean;
  clef?: string;
  staves: number;
}

class Reporter {
  entries: ReportEntry[] = [];
  omitted = new Map<string, number>();
  provenance: { target: string; author: string; note: string }[] = [];
  add(path: string, category: ReportEntry["category"], explanation: string) {
    this.entries.push({ path, category, explanation });
  }
  omit(what: string, n = 1) {
    this.omitted.set(what, (this.omitted.get(what) ?? 0) + n);
  }
  prov(target: string, note: string) {
    if (!this.provenance.some((p) => p.target === target && p.note === note)) this.provenance.push({ target, author: AUTHOR, note });
  }
}

/** A decimal string as an exact fraction. */
function decFrac(text: string | undefined): Frac | null {
  if (!text) return null;
  const m = /^\s*(-?)([0-9]*)(?:\.([0-9]+))?\s*$/.exec(text);
  if (!m || (m[2] === "" && !m[3])) return null;
  const frac = m[3] ?? "";
  const n = BigInt((m[2] || "0") + frac);
  const d = 10n ** BigInt(frac.length);
  return new Frac(m[1] ? -n : n, d);
}

const DYN_MAP: Record<string, [string, boolean]> = {
  pppppp: ["pp", true], ppppp: ["pp", true], pppp: ["pp", true], ppp: ["pp", true], pp: ["pp", false], p: ["p", false],
  mp: ["mp", false], mf: ["mf", false], f: ["f", false], ff: ["ff", false], fff: ["fff", false],
  ffff: ["fff", true], fffff: ["fff", true], ffffff: ["fff", true],
  sf: ["sfz", false], sfz: ["sfz", false], sffz: ["sfz", false], fz: ["sfz", false], rfz: ["sfz", true], rf: ["sfz", true],
  sfp: ["sfz", true], sfpp: ["sfz", true], fp: ["f", true], pf: ["f", true], sfzp: ["sfz", true], n: ["pp", true],
};

function toPartwise(root: XmlElement): XmlElement {
  if (root.name === "score-partwise") return root;
  if (root.name !== "score-timewise") throw new ImportError(`<${root.name}> is not a MusicXML score (expected <score-partwise> or <score-timewise>)`);
  const parts = new Map<string, XmlElement>();
  const order: string[] = [];
  for (const m of children(root, "measure")) {
    for (const p of children(m, "part")) {
      const id = p.attrs.id;
      if (!parts.has(id)) {
        parts.set(id, { name: "part", attrs: { id }, children: [], text: "" });
        order.push(id);
      }
      parts.get(id)!.children.push({ name: "measure", attrs: m.attrs, children: p.children, text: "" });
    }
  }
  return { ...root, name: "score-partwise", children: [...root.children.filter((c) => c.name !== "measure"), ...order.map((id) => parts.get(id)!)] };
}

function readPartList(score: XmlElement): Map<string, Omit<XPart, "measures" | "transpose" | "tuning" | "capo" | "percussionClef" | "staves">> {
  const out = new Map<string, any>();
  for (const sp of children(child(score, "part-list"), "score-part")) {
    const instruments = new Map<string, any>();
    for (const si of children(sp, "score-instrument")) {
      instruments.set(si.attrs.id, { name: textOf(si, "instrument-name"), sound: textOf(si, "instrument-sound") });
    }
    for (const mi of children(sp, "midi-instrument")) {
      const cur = instruments.get(mi.attrs.id) ?? {};
      const program = numberOf(mi, "midi-program");
      const unp = numberOf(mi, "midi-unpitched");
      instruments.set(mi.attrs.id, { ...cur, program: program !== undefined ? program - 1 : undefined, unpitched: unp !== undefined ? unp - 1 : undefined });
    }
    const name = (textOf(sp, "part-name") ?? "").replace(/\s+/g, " ").trim();
    out.set(sp.attrs.id, { xid: sp.attrs.id, name, abbreviation: textOf(sp, "part-abbreviation"), instruments });
  }
  return out;
}

const KNOWN_LAYOUT = new Set(["print", "sound", "listening", "figured-bass", "bookmark", "link", "grouping"]);

function readPart(el: XmlElement, info: any, rep: Reporter): XPart {
  let divisions = 1;
  let time = { beats: 4, beatType: 4 };
  let key: { fifths: number; mode?: string } = { fifths: 0, mode: undefined };
  let transpose: XPart["transpose"] = null;
  let tuning: string[] | null = null;
  let capo = 0;
  let percussionClef = false;
  let clef: string | undefined;
  let staves = 1;
  const tabStaves = new Set<number>();
  const measures: XMeasure[] = [];
  let firstKey = true;
  for (const m of children(el, "measure")) {
    const xm: XMeasure = {
      number: m.attrs.number ?? String(measures.length + 1),
      implicit: m.attrs.implicit === "yes",
      length: Frac.ZERO,
      notes: [],
      directions: [],
      harmonies: [],
      forwardRepeat: false,
      endingStop: false,
      segno: false,
      coda: false,
      dacapo: false,
      dalsegno: false,
      tocoda: false,
      fine: false,
      doubleBar: false,
      time,
      key,
      keyChanges: [],
      tabStaves: new Set(tabStaves),
    };
    let cursor = Frac.ZERO;
    let lastStart = Frac.ZERO;
    const dur = (e: XmlElement): Frac => {
      const d = decFrac(textOf(e, "duration"));
      return d && !d.isNegative() ? d.div(4 * divisions) : Frac.ZERO;
    };
    const soundOf = (s: XmlElement | undefined, target: { tempo?: XDirection["tempo"] } | null) => {
      if (!s) return;
      if (s.attrs.dacapo === "yes") xm.dacapo = true;
      if (s.attrs.dalsegno) xm.dalsegno = true;
      if (s.attrs.tocoda) xm.tocoda = true;
      if (s.attrs.fine) xm.fine = true;
      if (s.attrs.segno) xm.segno = true;
      if (s.attrs.coda) xm.coda = true;
      if (s.attrs.tempo && target && !target.tempo) {
        const q = decFrac(s.attrs.tempo);
        if (q && !q.isNegative() && !q.isZero()) {
          const rounded = Math.round(q.toNumber());
          const near = Math.abs(q.toNumber() - rounded) < 0.01;
          target.tempo = { bpm: near ? rounded : Number(q.toNumber().toFixed(2)), unit: "1/4", exact: near && q.eq(Frac.of(rounded)), raw: s.attrs.tempo };
        }
      }
    };
    for (const c of m.children) {
      switch (c.name) {
        case "attributes": {
          const dv = numberOf(c, "divisions");
          if (dv && dv > 0) divisions = dv;
          const k = child(c, "key");
          if (k && child(k, "fifths")) {
            const nk = { fifths: numberOf(k, "fifths") ?? 0, mode: textOf(k, "mode") };
            if (cursor.isZero() || measures.length === 0) {
              key = nk;
              xm.key = nk;
            } else {
              xm.keyChanges.push({ at: cursor, key: nk });
              key = nk;
            }
            if (firstKey) firstKey = false;
          }
          const t = child(c, "time");
          if (t) {
            const beatsText = textOf(t, "beats") ?? "4";
            const beats = beatsText.split("+").reduce((a, x) => a + (Number(x) || 0), 0);
            const beatType = numberOf(t, "beat-type") ?? 4;
            if (beatsText.includes("+")) rep.add(`measure ${xm.number}`, "approximated", `The compound time signature ${beatsText}/${beatType} is written as ${beats}/${beatType}.`);
            if (child(t, "senza-misura")) rep.omit("senza-misura time");
            else if (beats > 0) {
              time = { beats, beatType };
              xm.time = time;
            }
          }
          const st = numberOf(c, "staves");
          if (st) staves = st;
          for (const cl of children(c, "clef")) {
            const n = Number(cl.attrs.number ?? "1");
            const sign = textOf(cl, "sign");
            if (sign === "TAB") {
              tabStaves.add(n);
              xm.tabStaves.add(n);
            } else if (sign === "percussion") percussionClef = true;
            else if (n === 1 && !clef) clef = sign === "F" ? "bass" : sign === "C" ? (textOf(cl, "line") === "4" ? "tenor" : "alto") : "treble";
          }
          for (const sd of children(c, "staff-details")) {
            const st2 = children(sd, "staff-tuning");
            if (st2.length) {
              const lines = st2
                .map((x) => ({ line: Number(x.attrs.line), step: textOf(x, "tuning-step") ?? "C", alter: numberOf(x, "tuning-alter") ?? 0, octave: numberOf(x, "tuning-octave") ?? 4 }))
                .sort((a, b) => a.line - b.line);
              tuning = lines.map((l) => pitchToString(spellMidi(midiOf({ letter: l.step as Letter, acc: "", octave: l.octave }) + Math.round(l.alter), l.alter < 0 ? "flats" : "sharps")));
            }
            const cp = numberOf(sd, "capo");
            if (cp !== undefined) capo = cp;
          }
          const tr = child(c, "transpose");
          if (tr) {
            const oct = numberOf(tr, "octave-change") ?? 0;
            const chromatic = (numberOf(tr, "chromatic") ?? 0) + 12 * oct + (child(tr, "double") ? -12 : 0);
            const diaRaw = numberOf(tr, "diatonic");
            const diatonic = (diaRaw ?? Math.round(((numberOf(tr, "chromatic") ?? 0) * 7) / 12)) + 7 * oct + (child(tr, "double") ? -7 : 0);
            transpose = chromatic || diatonic ? { chromatic, diatonic } : null;
          }
          break;
        }
        case "note": {
          const isChord = !!child(c, "chord");
          const grace = !!child(c, "grace");
          const d = grace ? Frac.ZERO : dur(c);
          const start = isChord ? lastStart : cursor;
          const xn = readNote(c, start, d, grace, isChord, rep);
          xm.notes.push(xn);
          if (!isChord) {
            lastStart = cursor;
            if (!grace) cursor = cursor.add(d);
          }
          if (!grace && start.add(d).gt(xm.length)) xm.length = start.add(d);
          break;
        }
        case "backup":
          cursor = cursor.sub(dur(c));
          if (cursor.isNegative()) cursor = Frac.ZERO;
          break;
        case "forward":
          cursor = cursor.add(dur(c));
          if (cursor.gt(xm.length)) xm.length = cursor;
          break;
        case "direction": {
          const off = decFrac(textOf(c, "offset"));
          const start = off ? cursor.add(off.div(4 * divisions)) : cursor;
          const xd: XDirection = { start: start.isNegative() ? Frac.ZERO : start, staff: numberOf(c, "staff") ?? 1, voice: textOf(c, "voice"), dynamics: [], words: [] };
          for (const dt of children(c, "direction-type")) {
            for (const x of dt.children) {
              switch (x.name) {
                case "dynamics":
                  for (const y of x.children) {
                    const d = y.name === "other-dynamics" ? y.text.trim() : y.name;
                    if (d) xd.dynamics.push(d);
                  }
                  break;
                case "wedge":
                  if (x.attrs.type === "crescendo" || x.attrs.type === "diminuendo" || x.attrs.type === "stop") xd.wedge = x.attrs.type;
                  break;
                case "metronome": {
                  const bu = textOf(x, "beat-unit");
                  const pm = textOf(x, "per-minute");
                  const units: Record<string, string> = { whole: "1", half: "1/2", quarter: "1/4", eighth: "1/8", "16th": "1/16", "32nd": "1/32", breve: "2" };
                  const q = decFrac(pm ?? "");
                  if (bu && units[bu] && q && !q.isZero() && !q.isNegative()) {
                    let unit = Frac.parse(units[bu]);
                    const dots = children(x, "beat-unit-dot").length;
                    let add = unit;
                    for (let k = 0; k < dots; k++) {
                      add = add.div(2);
                      unit = unit.add(add);
                    }
                    const n = q.toNumber();
                    xd.tempo = { bpm: Number.isInteger(n) ? n : q.d <= 100n ? q.toString() : Number(n.toFixed(2)), unit: unit.toString(), exact: true };
                  } else rep.omit("metronome marks that are not a beat and a number");
                  break;
                }
                case "rehearsal":
                  xd.rehearsal = x.text.trim();
                  break;
                case "words": {
                  const w = x.text.trim();
                  if (w) xd.words.push(w);
                  break;
                }
                case "segno":
                  xm.segno = true;
                  break;
                case "coda":
                  xm.coda = true;
                  break;
                case "dashes":
                case "bracket":
                  if (x.attrs.type === "stop") xd.span = { kind: "pm", stop: true };
                  break;
                case "octave-shift":
                  break; // pitch values already sound where they are written (MusicXML)
                case "pedal":
                  rep.omit("piano pedal markings");
                  break;
                default:
                  rep.omit(`<${x.name}> directions`);
              }
            }
          }
          for (const w of xd.words) {
            if (/^p\.?\s?m\.?(\s*-+)?$/i.test(w) || /^palm mute/i.test(w)) xd.span = { kind: "pm", stop: false };
            else if (/^let\s*ring/i.test(w)) xd.span = { kind: "letring", stop: false };
            else if (/^(rit|ritard|ritardando|rall|rallentando|accel|accelerando)\.?$/i.test(w)) xd.ramp = true;
            else if (/^d\.?\s?c\.?(\s|$)|da capo/i.test(w)) xm.dacapo = true;
            else if (/^d\.?\s?s\.?(\s|$)|dal segno/i.test(w)) xm.dalsegno = true;
            else if (/^fine$/i.test(w)) xm.fine = true;
            else if (/^to coda/i.test(w)) xm.tocoda = true;
          }
          soundOf(child(c, "sound"), xd);
          xm.directions.push(xd);
          break;
        }
        case "harmony": {
          const off = decFrac(textOf(c, "offset"));
          const start = off ? cursor.add(off.div(4 * divisions)) : cursor;
          const sym = harmonySymbol(c, rep, xm.number);
          if (sym) xm.harmonies.push({ start: start.isNegative() ? Frac.ZERO : start, symbol: sym });
          break;
        }
        case "barline": {
          const rp = child(c, "repeat");
          if (rp?.attrs.direction === "forward") xm.forwardRepeat = true;
          if (rp?.attrs.direction === "backward") xm.backwardRepeat = Number(rp.attrs.times ?? "2") || 2;
          const en = child(c, "ending");
          if (en) {
            const nums = (en.attrs.number ?? "").split(/[,\s]+/).map(Number).filter((x) => x > 0);
            if (en.attrs.type === "start") xm.endingStart = nums.length ? nums : [1];
            else xm.endingStop = true;
          }
          const style = textOf(c, "bar-style");
          if (style && /light-light|light-heavy|heavy-light|heavy-heavy/.test(style) && (c.attrs.location ?? "right") === "right") xm.doubleBar = true;
          if (child(c, "segno")) xm.segno = true;
          if (child(c, "coda")) xm.coda = true;
          break;
        }
        case "sound":
          soundOf(c, { tempo: undefined } as any);
          {
            const holder: any = {};
            soundOf(c, holder);
            if (holder.tempo) xm.directions.push({ start: cursor, staff: 1, dynamics: [], words: [], tempo: holder.tempo });
          }
          break;
        default:
          if (!KNOWN_LAYOUT.has(c.name)) rep.omit(`<${c.name}> in measures`);
      }
    }
    measures.push(xm);
  }
  return { ...info, measures, transpose, tuning, capo, percussionClef, clef, staves };
}

function readNote(c: XmlElement, start: Frac, d: Frac, grace: boolean, isChord: boolean, rep: Reporter): XNote {
  const xn: XNote = {
    staff: numberOf(c, "staff") ?? 1,
    voice: textOf(c, "voice") ?? "1",
    start,
    dur: d,
    grace,
    chord: isChord,
    rest: !!child(c, "rest"),
    measureRest: child(c, "rest")?.attrs.measure === "yes",
    tieStart: children(c, "tie").some((t) => t.attrs.type === "start"),
    tieStop: children(c, "tie").some((t) => t.attrs.type === "stop"),
    mods: {},
    slurStart: [],
    slurStop: [],
    slideStart: false,
    lyrics: [],
    dynamics: [],
    cue: !!child(c, "cue"),
  };
  const p = child(c, "pitch");
  if (p) {
    const step = (textOf(p, "step") ?? "C") as Letter;
    const alterRaw = numberOf(p, "alter") ?? 0;
    const alter = Math.round(alterRaw);
    if (alter !== alterRaw) xn.microtone = true;
    const acc = { "-2": "bb", "-1": "b", "0": "", "1": "#", "2": "##" }[String(alter)] ?? "";
    xn.pitch = { letter: LETTERS.includes(step) ? step : "C", acc, octave: numberOf(p, "octave") ?? 4 };
    if (acc === "" && textOf(c, "accidental") === "natural") xn.pitch.acc = "n";
  }
  const up = child(c, "unpitched");
  if (up) {
    const step = (textOf(up, "display-step") ?? "C") as Letter;
    const oct = numberOf(up, "display-octave");
    xn.unpitched = { display: oct !== undefined ? midiOf({ letter: step, acc: "", octave: oct }) : undefined, instrument: child(c, "instrument")?.attrs.id };
  }
  const nh = textOf(c, "notehead");
  if (nh === "x" || nh === "cross") xn.mods.dead = true;
  if (child(c, "notehead")?.attrs.parentheses === "yes") xn.mods.ghost = true;
  for (const n of children(c, "notations")) {
    for (const x of n.children) {
      switch (x.name) {
        case "tied":
          if (x.attrs.type === "start") xn.tieStart = true;
          if (x.attrs.type === "stop") xn.tieStop = true;
          break;
        case "slur":
          if (x.attrs.type === "start") xn.slurStart.push(x.attrs.number ?? "1");
          if (x.attrs.type === "stop") xn.slurStop.push(x.attrs.number ?? "1");
          break;
        case "slide":
        case "glissando":
          if (x.attrs.type === "start") xn.slideStart = true;
          break;
        case "fermata":
          xn.mods.fermata = true;
          break;
        case "arpeggiate":
          xn.mods.arp = x.attrs.direction === "down" ? "down" : "up";
          break;
        case "dynamics":
          for (const y of x.children) xn.dynamics.push(y.name);
          break;
        case "articulations":
          for (const a of x.children) {
            const map: Record<string, string> = { staccato: "stac", staccatissimo: "stacc", tenuto: "ten", accent: "acc", "strong-accent": "marc" };
            if (map[a.name]) xn.mods[map[a.name]] = true;
            else if (a.name === "detached-legato") {
              xn.mods.ten = true;
              xn.mods.stac = true;
            } else if (a.name === "spiccato") {
              xn.mods.stacc = true;
              rep.omit("spiccato marks (written as staccatissimo)");
            } else rep.omit(`<${a.name}> articulations`);
          }
          break;
        case "technical":
          readTechnical(x, xn, rep);
          break;
        case "ornaments":
          for (const o of x.children) {
            if (o.name === "tremolo" && (o.attrs.type ?? "single") === "single") {
              const marks = Number(o.text.trim() || "3");
              xn.mods.trem = `1/${2 ** (2 + Math.max(1, Math.min(4, marks)))}`;
            } else if (o.name === "wavy-line" && o.attrs.type === "start") xn.mods.vib = true;
            else if (o.name === "vibrato" || (o.name === "other-ornament" && /vib/i.test(o.text))) xn.mods.vib = true;
            else if (o.name !== "accidental-mark" && o.name !== "wavy-line") rep.omit(`<${o.name}> ornaments`);
          }
          break;
        case "non-arpeggiate":
        case "accidental-mark":
        case "other-notation":
        case "tuplet":
          if (x.name !== "tuplet") rep.omit(`<${x.name}> notations`);
          break;
        default:
          rep.omit(`<${x.name}> notations`);
      }
    }
  }
  for (const l of children(c, "lyric")) {
    const texts = children(l, "text").map((t) => t.text);
    if (!texts.length) {
      if (child(l, "extend")) xn.lyrics.push({ number: l.attrs.number ?? "1", syllabic: "single", text: "", extend: true });
      else if (child(l, "humming") || child(l, "laughing")) rep.omit("hummed or laughed lyrics");
      continue;
    }
    xn.lyrics.push({ number: l.attrs.number ?? "1", syllabic: textOf(l, "syllabic") ?? "single", text: texts.join("‿").trim(), extend: !!child(l, "extend") });
  }
  if (child(c, "play")) rep.omit("<play> instructions");
  return xn;
}

function readTechnical(x: XmlElement, xn: XNote, rep: Reporter) {
  const bends: XmlElement[] = [];
  for (const t of x.children) {
    switch (t.name) {
      case "string":
        xn.string = Number(t.text.trim());
        break;
      case "fret":
        xn.fret = Number(t.text.trim());
        break;
      case "bend":
        bends.push(t);
        break;
      case "hammer-on":
        if (t.attrs.type === "start") xn.legatoStart = "hammer";
        else xn.legatoStop = "hammer";
        break;
      case "pull-off":
        if (t.attrs.type === "start") xn.legatoStart = "pull";
        else xn.legatoStop = "pull";
        break;
      case "tap":
        xn.mods.tap = true;
        break;
      case "harmonic":
        xn.mods.harm = child(t, "artificial") ? "artificial" : "natural";
        break;
      case "other-technical": {
        const w = t.text.trim();
        if (/^p\.?\s?m\.?$/i.test(w)) xn.mods.pm = true;
        else if (/^vib/i.test(w)) xn.mods.vib = true;
        else if (/let\s*ring/i.test(w)) xn.mods.letring = true;
        else rep.omit(`"${w}" technical marks`);
        break;
      }
      case "fingering":
      case "pluck":
        rep.omit("fingering numbers");
        break;
      default:
        rep.omit(`<${t.name}> technical marks`);
    }
  }
  if (bends.length) {
    let points: number[] = [];
    let cur = 0;
    let approx = false;
    bends.forEach((b, i) => {
      const raw = numberOf(b, "bend-alter") ?? 0;
      const a = Math.round(raw);
      if (a !== raw) approx = true;
      if (child(b, "pre-bend")) {
        cur = Math.abs(a);
        points.push(cur);
        if (a < 0) {
          cur = 0;
          points.push(0);
        }
      } else {
        if (i === 0) points.push(0);
        cur = child(b, "release") ? (a < 0 ? Math.max(0, cur + a) : a === 0 ? 0 : Math.max(0, cur - a)) : cur + a;
        points.push(cur);
      }
    });
    if (points.length > 8) {
      points = points.slice(0, 8);
      approx = true;
    }
    xn.mods.bend = points.length === 1 ? points[0] : points;
    if (approx) xn.mods["x-approx-bend"] = true;
  }
}

// MusicXML chord kinds as semitones above the root (degree numbers follow the dominant chord: 7 is a minor seventh)
const KIND_INTERVALS: Record<string, number[]> = {
  major: [0, 4, 7], minor: [0, 3, 7], augmented: [0, 4, 8], diminished: [0, 3, 6], dominant: [0, 4, 7, 10],
  "major-seventh": [0, 4, 7, 11], "minor-seventh": [0, 3, 7, 10], "diminished-seventh": [0, 3, 6, 9],
  "augmented-seventh": [0, 4, 8, 10], "half-diminished": [0, 3, 6, 10], "major-minor": [0, 3, 7, 11],
  "major-sixth": [0, 4, 7, 9], "minor-sixth": [0, 3, 7, 9], "dominant-ninth": [0, 4, 7, 10, 14],
  "major-ninth": [0, 4, 7, 11, 14], "minor-ninth": [0, 3, 7, 10, 14], "dominant-11th": [0, 4, 7, 10, 14, 17],
  "major-11th": [0, 4, 7, 11, 14, 17], "minor-11th": [0, 3, 7, 10, 14, 17], "dominant-13th": [0, 4, 7, 10, 14, 17, 21],
  "major-13th": [0, 4, 7, 11, 14, 17, 21], "minor-13th": [0, 3, 7, 10, 14, 17, 21], "suspended-second": [0, 2, 7],
  "suspended-fourth": [0, 5, 7], power: [0, 7], pedal: [0], neapolitan: [1, 5, 8], italian: [0, 4, 10], french: [0, 4, 6, 10],
  german: [0, 4, 7, 10], tristan: [0, 3, 6, 10],
};
const DEGREE: Record<number, number> = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 10, 8: 12, 9: 14, 10: 16, 11: 17, 12: 19, 13: 21 };

let SUFFIXES: Map<string, string> | null = null;
/** Every Song Stencil chord suffix by its pitch-class set, the shortest spelling of each set. */
function suffixTable(): Map<string, string> {
  if (SUFFIXES) return SUFFIXES;
  const table = new Map<string, string>();
  const exts = ["", "sus2", "sus4", "add9", "add11", "add13", "sus2add9", "sus4add9", "sus4add13", "add9add11", "add9add13"];
  const alts = ["b5", "#5", "b9", "#9", "#11", "b13"];
  for (const q of Object.keys(QUALITIES)) {
    for (const e of exts) {
      for (let mask = 0; mask < 64; mask++) {
        if ((mask & 3) === 3 || (mask & 12) === 12) continue;
        const suffix = q + e + alts.filter((_, i) => mask & (1 << i)).join("");
        const c = parseChordSymbol("C" + suffix);
        if (!c) continue;
        const key = chordIntervals(c).join(",");
        const old = table.get(key);
        if (old === undefined || suffix.length < old.length || (suffix.length === old.length && suffix < old)) table.set(key, suffix);
      }
    }
  }
  SUFFIXES = table;
  return table;
}

/** A chord symbol (§6.3) for a MusicXML <harmony>: the spelling with the same chord tones, or the nearest. */
function harmonySymbol(h: XmlElement, rep: Reporter, measure: string): string | null {
  const kindEl = child(h, "kind");
  const kind = kindEl?.text.trim() || "major";
  if (kind === "none") return "N.C.";
  const r = child(h, "root");
  if (!r) {
    rep.omit("chord symbols without a root (functions, Roman numerals)");
    return null;
  }
  const acc = (alter: number | undefined) => (alter === 1 ? "#" : alter === -1 ? "b" : "");
  const root = (textOf(r, "root-step") ?? "C") + acc(numberOf(r, "root-alter"));
  const b = child(h, "bass");
  const bass = b ? "/" + (textOf(b, "bass-step") ?? "C") + acc(numberOf(b, "bass-alter")) : "";
  const shown = kindEl?.attrs.text !== undefined ? `"${root}${kindEl.attrs.text}"` : `${root} ${kind}`;
  let set = new Set((KIND_INTERVALS[kind] ?? [0, 4, 7]).map((x) => x % 12));
  let approx = KIND_INTERVALS[kind] === undefined;
  for (const dg of children(h, "degree")) {
    const v = numberOf(dg, "degree-value") ?? 0;
    const at = ((DEGREE[v] ?? 0) + (numberOf(dg, "degree-alter") ?? 0) + 120) % 12;
    const type = textOf(dg, "degree-type") ?? "add";
    if (DEGREE[v] === undefined) approx = true;
    else if (type === "subtract") set.delete(at);
    else if (type === "alter") {
      set.delete(DEGREE[v] % 12);
      set.add(at);
    } else set.add(at);
  }
  const key = [...set].sort((x, y) => x - y).join(",");
  const table = suffixTable();
  let suffix = table.get(key);
  if (suffix === undefined) {
    // the nearest spelling: fewest tones added or lost, then the shortest
    let best: [number, string] | null = null;
    for (const [k, sfx] of table) {
      const other = new Set(k.split(",").map(Number));
      const diff = [...set].filter((x) => !other.has(x)).length + [...other].filter((x) => !set.has(x)).length;
      if (!best || diff < best[0] || (diff === best[0] && sfx.length < best[1].length)) best = [diff, sfx];
    }
    suffix = best![1];
    approx = true;
  }
  const out = root + suffix + bass;
  if (!parseChordSymbol(out)) {
    rep.omit("chord symbols with no Song Stencil spelling");
    return null;
  }
  if (approx) rep.add(`measure ${measure}`, "approximated", `The ${shown} chord symbol is written as ${out}, the nearest Song Stencil chord.`);
  return out;
}

// ------------------------------------------------------------------------------------------------
// Unrolling repeats and jumps (§22.3)

interface Visit {
  mi: number;
  pass: number; // pass through the innermost repeat, for lyric verse numbers
  jumped: boolean;
}

function unroll(ms: XMeasure[], rep: Reporter): Visit[] {
  const out: Visit[] = [];
  // ending numbers per measure, and the regions that forward repeats start
  const ending: (number[] | null)[] = [];
  const region: number[] = [];
  let open: number[] | null = null;
  let r = 0;
  ms.forEach((m, i) => {
    if (m.forwardRepeat && i > 0) r++;
    region.push(r);
    if (m.endingStart) open = m.endingStart;
    ending.push(open);
    if (m.endingStop) open = null;
  });
  const lastEnding = new Map<number, number>();
  ending.forEach((e, i) => {
    if (e) lastEnding.set(region[i], Math.max(lastEnding.get(region[i]) ?? 0, ...e));
  });
  const segnoAt = ms.findIndex((m) => m.segno);
  const codaAt = ms.findIndex((m, i) => m.coda && ms.slice(0, i).some((x) => x.tocoda));
  let i = 0;
  let repeatStart = 0;
  let pass = 1;
  let jumped = false;
  let guard = 0;
  while (i < ms.length && guard++ < 20000) {
    const m = ms[i];
    if (m.forwardRepeat && repeatStart !== i) {
      repeatStart = i;
      pass = 1;
    }
    const en = ending[i];
    // after a D.C. or D.S. repeats are not taken: only the last ending plays
    if (en && !en.includes(jumped ? lastEnding.get(region[i])! : pass)) {
      i++;
      continue;
    }
    out.push({ mi: i, pass, jumped });
    if (jumped && m.fine) break;
    if (jumped && m.tocoda && codaAt > i) {
      i = codaAt;
      continue;
    }
    if (m.backwardRepeat !== undefined && !jumped) {
      const again = en ? pass < lastEnding.get(region[i])! : pass < m.backwardRepeat;
      if (again) {
        pass++;
        i = repeatStart;
        continue;
      }
      pass = 1;
      repeatStart = i + 1;
    } else if (en && m.endingStop && en.includes(lastEnding.get(region[i])!)) pass = 1;
    if (!jumped && (m.dacapo || m.dalsegno)) {
      jumped = true;
      pass = 1;
      i = m.dalsegno && segnoAt >= 0 ? segnoAt : 0;
      repeatStart = i;
      continue;
    }
    i++;
  }
  if (guard >= 20000) rep.add("song", "approximated", "The repeat structure did not terminate; playback order was cut off.");
  return out;
}

// ------------------------------------------------------------------------------------------------
// Instruments (§7.2)

const INSTRUMENT_IDS = Object.keys(INSTRUMENTS);

function nameMatch(text: string, restrict?: (id: string) => boolean): { id: string; alias: string } | null {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9♭#\-. ]+/g, " ").replace(/\s+/g, " ").trim()} `;
  let best: { id: string; alias: string } | null = null;
  for (const id of INSTRUMENT_IDS) {
    if (restrict && !restrict(id)) continue;
    for (const a of INSTRUMENTS[id].aliases ?? []) {
      if (t.includes(` ${a} `) && (!best || a.length > best.alias.length)) best = { id, alias: a };
    }
  }
  return best;
}

function chooseInstrument(xp: XPart, hasLyrics: boolean, drums: boolean, rep: Reporter): { id: string; why: string } {
  const names = [...new Set([xp.name, xp.abbreviation, ...[...xp.instruments.values()].map((i) => i.name)].filter(Boolean))].join(" / ");
  const sounds = [...xp.instruments.values()].map((i) => i.sound).filter(Boolean) as string[];
  const program = [...xp.instruments.values()].map((i) => i.program).find((p) => p !== undefined);
  const restrict = hasLyrics ? (id: string) => INSTRUMENTS[id].family === "voice" : drums ? (id: string) => !!INSTRUMENTS[id].drums : xp.tuning ? (id: string) => !!INSTRUMENTS[id].strings : undefined;
  void rep;
  // 1. the MusicXML sound id
  for (const s of sounds) {
    const exact = INSTRUMENT_IDS.find((id) => INSTRUMENTS[id].sound === s && (!restrict || restrict(id)));
    if (exact) return { id: exact, why: `sound ${s}` };
  }
  // 2. the part or instrument name
  const nm = nameMatch(names, restrict) ?? (hasLyrics ? voiceByRange(names) : null);
  if (nm) return { id: nm.id, why: `name "${names}"` };
  // 3. a sound id prefix (pluck.guitar.* → a guitar)
  for (const s of sounds) {
    const prefix = INSTRUMENT_IDS.find((id) => INSTRUMENTS[id].sound && s.startsWith(INSTRUMENTS[id].sound!.split(".").slice(0, 2).join(".")) && (!restrict || restrict(id)));
    if (prefix) return { id: prefix, why: `sound ${s}` };
  }
  // 4. fretted parts by their strings
  if (xp.tuning) {
    const n = xp.tuning.length;
    const low = midiOf(xp.tuning[0]);
    const same = INSTRUMENT_IDS.find((id) => JSON.stringify(INSTRUMENTS[id].strings?.tuning) === JSON.stringify(xp.tuning));
    if (same) return { id: same, why: `tuning ${xp.tuning.join(" ")}` };
    if (/guitar/i.test(names) || (program !== undefined && program >= 24 && program <= 31)) return { id: guitarByProgram(program, n), why: `name "${names}"${program !== undefined ? `, program ${program}` : ""}` };
    if (low < midiOf("C2")) return { id: n >= 6 ? "bass.6string" : n === 5 ? "bass.5string" : "bass.electric", why: `${n} strings tuned from ${xp.tuning[0]}` };
    if (n >= 6) return { id: guitarByProgram(program, n), why: `${n} strings` };
    if (n === 5) return { id: "banjo", why: "5 strings" };
    return { id: low >= midiOf("C4") ? "ukulele" : "mandolin", why: `${n} strings tuned from ${xp.tuning[0]}` };
  }
  // 5. the General MIDI program
  if (program !== undefined && !drums) {
    if (/guitar/i.test(names)) return { id: guitarByProgram(program, 6), why: `name "${names}", program ${program}` };
    const byProgram = INSTRUMENT_IDS.find((id) => INSTRUMENTS[id].program === program && !INSTRUMENTS[id].drums && !INSTRUMENTS[id].placeholderProgram && (!restrict || restrict(id)));
    if (byProgram) return { id: byProgram, why: `program ${program} (${GM_PROGRAMS[program]})` };
  }
  if (drums) return { id: /perc/i.test(names) ? "percussion" : "drums.kit", why: "percussion clef or unpitched notes" };
  if (hasLyrics) return { id: "voice.lead", why: "the part has lyrics" };
  if (/guitar/i.test(names)) return { id: "guitar.acoustic", why: `name "${names}"` };
  return { id: "piano", why: "nothing in the file names the instrument" };
}

function guitarByProgram(program: number | undefined, strings: number): string {
  if (strings === 7) return "guitar.7string";
  if (strings === 8) return "guitar.8string";
  if (program === 24) return "guitar.nylon";
  if (program === 26) return "guitar.jazz";
  if (program === 29) return "guitar.overdrive";
  if (program === 30) return "guitar.distortion";
  if (program !== undefined && program >= 26 && program <= 31) return "guitar.electric";
  return "guitar.acoustic";
}

function voiceByRange(names: string): { id: string; alias: string } | null {
  const t = names.toLowerCase();
  for (const [w, id] of [["soprano", "voice.soprano"], ["mezzo", "voice.mezzo"], ["alto", "voice.alto"], ["tenor", "voice.tenor"], ["baritone", "voice.baritone"], ["bass", "voice.bass"]] as const)
    if (t.includes(w)) return { id, alias: w };
  return null;
}

function slug(text: string, fallback: string, max = 32): string {
  let s = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/♭/g, "b")
    .replace(/♯/g, "sharp")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  s = s.replace(/^[^a-z]+/, "");
  if (s.length > max) s = s.slice(0, max).replace(/-[^-]*$/, "") || s.slice(0, max);
  s = s.replace(/-+$/, "");
  return s || fallback;
}

function unique(base: string, used: Set<string>, reserved: string[]): string {
  let id = reserved.includes(base) || base.startsWith("x-") ? `${base}-1` : base;
  let n = 2;
  while (used.has(id)) id = `${base.slice(0, 29)}-${n++}`;
  used.add(id);
  return id;
}

// ------------------------------------------------------------------------------------------------
// Keys

const MAJOR_TONICS: Record<number, string> = { [-7]: "Cb", [-6]: "Gb", [-5]: "Db", [-4]: "Ab", [-3]: "Eb", [-2]: "Bb", [-1]: "F", 0: "C", 1: "G", 2: "D", 3: "A", 4: "E", 5: "B", 6: "F#", 7: "C#" };
const MODE_OFFSET: Record<string, number> = { major: 0, ionian: 0, minor: 3, aeolian: 3, dorian: 2, phrygian: 4, lydian: -1, mixolydian: 1, locrian: 5 };

function keyOf(k: { fifths: number; mode?: string }, transpose: XPart["transpose"]): { tonic: string; mode: string } {
  let fifths = k.fifths;
  if (transpose) {
    fifths += intervalFifths(transpose.chromatic, transpose.diatonic);
    while (fifths > 7) fifths -= 12;
    while (fifths < -7) fifths += 12;
  }
  const mode = k.mode && MODE_OFFSET[k.mode] !== undefined ? k.mode : "major";
  const tf = fifths + MODE_OFFSET[mode];
  const names = ["F", "C", "G", "D", "A", "E", "B"];
  const idx = tf + 1;
  const letter = names[((idx % 7) + 7) % 7];
  const sharps = Math.floor(idx / 7);
  const tonic = letter + (sharps > 0 ? "#".repeat(sharps) : "b".repeat(-sharps));
  return { tonic: /^[A-G](#|b)?$/.test(tonic) ? tonic : MAJOR_TONICS[0], mode: mode === "ionian" ? "major" : mode === "aeolian" ? "minor" : mode };
}

// ------------------------------------------------------------------------------------------------
// Building the song

interface PartOut {
  xp: XPart;
  id: string;
  instrument: string;
  info: InstrumentInfo;
  vocal: boolean;
  drums: boolean;
  voiceMap: Map<string, number>; // "staff|voice" → song voice
  notationStaves: (staff: number, mi: number) => boolean;
  tabMerge: boolean;
}

interface BarOut {
  text: string | { events: Ev[] };
  events: Ev[];
  length: Frac;
  lyric?: string; // syllables, when the part has lyrics in this bar
  hasSyllable: boolean;
}

export function importMusicXml(xmlText: string, options: ImportOptions = {}): ImportResult {
  const rep = new Reporter();
  let root: XmlElement;
  try {
    root = toPartwise(parseXml(xmlText));
  } catch (e) {
    return { ok: false, diagnostics: [{ severity: "error", code: "E-SYNTAX", path: "song", message: `Not a readable MusicXML score: ${(e as Error).message}` }] };
  }
  const list = readPartList(root);
  const xparts: XPart[] = [];
  for (const p of children(root, "part")) {
    const info = list.get(p.attrs.id) ?? { xid: p.attrs.id, name: p.attrs.id, instruments: new Map() };
    xparts.push(readPart(p, info, rep));
  }
  if (!xparts.length || !xparts.some((p) => p.measures.length)) return { ok: false, diagnostics: [{ severity: "error", code: "E-SYNTAX", path: "song", message: "The MusicXML score has no measures." }] };
  const nMeasures = Math.max(...xparts.map((p) => p.measures.length));
  for (const p of xparts) {
    while (p.measures.length < nMeasures) {
      const last = p.measures[p.measures.length - 1];
      p.measures.push({ ...(last ?? ({} as any)), number: String(p.measures.length + 1), notes: [], directions: [], harmonies: [], keyChanges: [], implicit: false, length: Frac.ZERO });
      rep.add(`*/${p.xid}`, "inferred", `Part ${p.name || p.xid} has fewer measures than the score; the missing measures are rests.`);
    }
  }

  // structure: from every part, so a mark in any part counts
  const structure: XMeasure[] = xparts[0].measures.map((m, i) => {
    const all = xparts.map((p) => p.measures[i]);
    const any = (f: (x: XMeasure) => boolean) => all.some(f);
    return {
      ...m,
      forwardRepeat: any((x) => x.forwardRepeat),
      backwardRepeat: all.map((x) => x.backwardRepeat).find((x) => x !== undefined),
      endingStart: all.map((x) => x.endingStart).find((x) => x !== undefined),
      endingStop: any((x) => x.endingStop),
      segno: any((x) => x.segno),
      coda: any((x) => x.coda),
      dacapo: any((x) => x.dacapo),
      dalsegno: any((x) => x.dalsegno),
      tocoda: any((x) => x.tocoda),
      fine: any((x) => x.fine),
      doubleBar: any((x) => x.doubleBar),
    };
  });
  const visits = unroll(structure, rep);
  if (visits.length !== structure.length || visits.some((v, i) => v.mi !== i)) rep.add("song", "inferred", `Repeats and jumps were unrolled: ${structure.length} written measures play as ${visits.length} bars.`);

  // the key comes from a part at concert pitch when there is one
  const keyPart = xparts.find((p) => !p.transpose && !p.percussionClef) ?? xparts[0];
  const rehearsalAt = (mi: number) => {
    for (const p of xparts) for (const d of p.measures[mi].directions) if (d.rehearsal) return d.rehearsal;
    return undefined;
  };
  const tempoMarks = (mi: number) => {
    const out: { at: Frac; tempo: any; exact: boolean; raw?: string; ramp?: boolean }[] = [];
    for (const p of xparts)
      for (const d of p.measures[mi].directions)
        if (d.tempo && !out.some((x) => x.at.eq(d.start)))
          out.push({ at: d.start, tempo: { bpm: d.tempo.bpm, unit: d.tempo.unit }, exact: d.tempo.exact, raw: d.tempo.raw, ramp: p.measures[mi].directions.some((r) => r.ramp && r.start.eq(d.start)) });
    return out.sort((a, b) => a.at.cmp(b.at));
  };

  // ---- parts ----
  const usedIds = new Set<string>();
  const parts: PartOut[] = xparts.map((xp) => {
    const lyricNotes = xp.measures.some((m) => m.notes.some((n) => n.lyrics.some((l) => l.text)));
    const drums = xp.percussionClef || xp.measures.some((m) => m.notes.some((n) => n.unpitched));
    const choice = chooseInstrument(xp, lyricNotes, drums, rep);
    const info = INSTRUMENTS[choice.id];
    const id = unique(slug(xp.name || choice.id.split(".").pop() || "part", "part"), usedIds, ["chords", "lyrics"]);
    rep.add(`*/${id}`, "inferred", `${xp.name || xp.xid} is ${choice.id} (from ${choice.why}).`);
    rep.prov(`*/${id}`, `instrument ${choice.id} inferred from ${choice.why}`);
    // voices: every (staff, voice) pair of the notation staves, in staff then voice order
    const tabOnlyStaff = (st: number, mi: number) => xp.measures[mi].tabStaves.has(st);
    const hasNotationStaff = xp.measures.some((m, mi) => m.notes.some((n) => !tabOnlyStaff(n.staff, mi)));
    const tabMerge = hasNotationStaff && xp.measures.some((m, mi) => m.notes.some((n) => tabOnlyStaff(n.staff, mi)));
    const notationStaves = (st: number, mi: number) => !tabMerge || !tabOnlyStaff(st, mi);
    const keys = new Set<string>();
    xp.measures.forEach((m, mi) => {
      for (const n of m.notes) if (notationStaves(n.staff, mi) && !n.rest) keys.add(`${n.staff}|${n.voice}`);
    });
    if (!keys.size) keys.add("1|1");
    const sorted = [...keys].sort((a, b) => {
      const [sa, va] = a.split("|");
      const [sb, vb] = b.split("|");
      return Number(sa) - Number(sb) || (Number(va) || 0) - (Number(vb) || 0) || va.localeCompare(vb);
    });
    // a grand staff: a lower-staff voice that keeps the rhythm of the upper-staff voice of the same rank joins it
    const lane = new Map<string, string>();
    if (!tabMerge && xp.staves >= 2) {
      const on = (st: number) => sorted.filter((k) => k.startsWith(`${st}|`));
      const upper = on(1);
      const taken = new Set<string>();
      for (const k of on(2)) {
        const to = upper.find((u) => !taken.has(u) && fitsWith(xp, u, k));
        if (to) {
          lane.set(k, to);
          taken.add(to);
        }
      }
    }
    const voiceMap = new Map<string, number>();
    for (const k of sorted) if (!lane.has(k)) voiceMap.set(k, voiceMap.size + 1);
    for (const [k, to] of lane) voiceMap.set(k, voiceMap.get(to)!);
    if (lane.size) rep.add(`*/${id}`, "inferred", `The notes of the lower staff join the upper staff's voice${lane.size > 1 ? "s" : ""} they keep time with.`);
    if (tabMerge) rep.add(`*/${id}`, "inferred", "The TAB staff's string and fret numbers are joined to the notes of the standard staff; the TAB staff's duplicate notes are not imported.");
    if (lyricNotes && !voiceMap.size) void 0;
    return { xp, id, instrument: choice.id, info, vocal: info.family === "voice", drums: !!info.drums, voiceMap, notationStaves, tabMerge };
  });

  // ---- bar by bar, in playing order ----
  const summary: ImportSummary = { parts: parts.length, sections: 0, instances: 0, bars: 0, notes: 0, positionsSupplied: 0, positionsPreserved: 0, techniques: {} };
  const countedMeasure = new Set<number>();
  const dynState = new Map<string, string>(); // part → level in effect
  const openWedge = new Map<string, string | null>(); // part → "cresc"/"dim" awaiting its end
  const spans = new Map<string, { pm: boolean; letring: boolean }>();
  let lastChord: string | null = null;
  const harmonyAnywhere = xparts.some((p) => p.measures.some((m) => m.harmonies.length));

  interface VisitOut {
    visit: Visit;
    length: Frac;
    pickup: boolean;
    bars: Map<string, BarOut>;
    chords: string;
    events: any[]; // section events at this bar (offset, kind)
    meter: { sig: string };
    key: { tonic: string; mode: string };
    tempo: any;
    rehearsal?: string;
    padded: string[];
    glue: boolean; // a tie or hairpin runs on into the next measure
  }
  const visitsOut: VisitOut[] = [];
  let curKey = keyOf(keyPart.measures[0].key, keyPart.transpose);
  let curMeter = { sig: `${structure[0].time.beats}/${structure[0].time.beatType}` };
  const firstTempo = tempoMarks(visits[0]?.mi ?? 0).find((t) => t.at.isZero());
  let curTempo: any = firstTempo?.tempo ?? null;
  const globalTempoInferred = !xparts.some((p) => p.measures.some((m) => m.directions.some((d) => d.tempo)));
  if (!curTempo) {
    // the first tempo in the score, else 120 (§22.3)
    const anyTempo = visits.map((v) => tempoMarks(v.mi)[0]).find(Boolean);
    curTempo = anyTempo?.tempo ?? { bpm: 120, unit: "1/4" };
    if (globalTempoInferred) {
      rep.add("song", "inferred", "The score has no tempo; 120 quarter notes per minute is used.");
      rep.prov("song", "tempo 120 inferred: the score gives none");
    }
  }
  for (const t of visits.flatMap((v) => tempoMarks(v.mi))) if (!t.exact) {
    rep.add("song", "approximated", `A tempo given only as <sound tempo="${t.raw}"> is read as ${t.tempo.bpm} quarter notes per minute.`);
    break;
  }
  const global = { key: curKey, meter: curMeter, tempo: curTempo };

  visits.forEach((visit, vi) => {
    const mi = visit.mi;
    const sm = structure[mi];
    const meterLen = new Frac(BigInt(sm.time.beats), BigInt(sm.time.beatType));
    const written = xparts.reduce((a, p) => a.max(p.measures[mi].length), Frac.ZERO);
    // the opening measure is a pickup when it is shorter than its meter; a D.C. back to it plays it as a pickup again (§5.5)
    const pickup = (vi === 0 || visit.mi === visits[0].mi) && !written.isZero() && written.lt(meterLen) && (vi === 0 || visitsOut[0].pickup);
    const length = pickup ? written : meterLen;
    const vo: VisitOut = { visit, length, pickup, bars: new Map(), chords: "", events: [], meter: { sig: `${sm.time.beats}/${sm.time.beatType}` }, key: curKey, tempo: curTempo, rehearsal: rehearsalAt(mi), padded: [], glue: false };
    // meter, key and tempo: a change in effect from the bar start
    const meterNow = vo.meter;
    if (vi > 0 && meterNow.sig !== curMeter.sig) vo.events.push({ at: { offset: "0" }, meter: meterNow });
    curMeter = meterNow;
    const keyNow = keyOf(keyPart.measures[mi].key, keyPart.transpose);
    if (vi > 0 && JSON.stringify(keyNow) !== JSON.stringify(curKey)) vo.events.push({ at: { offset: "0" }, key: keyNow });
    curKey = keyNow;
    for (const kc of keyPart.measures[mi].keyChanges) {
      const k = keyOf(kc.key, keyPart.transpose);
      if (JSON.stringify(k) !== JSON.stringify(curKey)) vo.events.push({ at: { offset: kc.at.toString() }, key: k });
      curKey = k;
    }
    let startTempo = curTempo;
    for (const t of tempoMarks(mi)) {
      if (JSON.stringify(t.tempo) === JSON.stringify(curTempo) && !t.ramp) continue;
      if (t.at.ge(length)) continue;
      vo.events.push({ at: { offset: t.at.toString() }, tempo: t.tempo, ...(t.ramp && t.at.lt(length) ? { ramp: length.toString() } : {}) });
      if (t.ramp) rep.add(`measure ${sm.number}`, "inferred", `The ${t.tempo.bpm} after a rit. or accel. mark is a gradual change, reached at the end of the bar.`);
      curTempo = t.tempo;
      if (t.at.isZero() && !t.ramp) startTempo = t.tempo;
    }
    vo.key = keyNow;
    vo.tempo = startTempo;

    // harmony track
    const hs = new Map<string, string>();
    for (const p of xparts) for (const h of p.measures[mi].harmonies) if (h.start.lt(length) && !hs.has(h.start.toString())) hs.set(h.start.toString(), h.symbol);
    const pts = [...hs.entries()].map(([at, s]) => ({ at: Frac.parse(at), s })).sort((a, b) => a.at.cmp(b.at));
    if (!pts.length || !pts[0].at.isZero()) {
      pts.unshift({ at: Frac.ZERO, s: lastChord ?? "N.C." });
      if (harmonyAnywhere && lastChord === null && pts.length === 1) void 0;
    }
    vo.chords = pts.map((x, k) => `${x.s}:${(pts[k + 1]?.at ?? length).sub(x.at)}`).join(" ");
    if (pts.length) lastChord = pts[pts.length - 1].s;

    for (const po of parts) {
      const m = po.xp.measures[mi];
      const bar = buildBar(po, m, mi, visit, length, rep, summary, !countedMeasure.has(mi), dynState, openWedge, spans);
      if (bar.padded) vo.padded.push(po.id);
      vo.bars.set(po.id, bar);
    }
    countedMeasure.add(mi);
    vo.glue = [...openWedge.values()].some(Boolean) || [...vo.bars.values()].some((b) => b.events.some((e) => e.mods?.tie && e.dur !== "grace" && Frac.parse(e.at).add(Frac.parse(e.dur!)).eq(length)));
    visitsOut.push(vo);
  });

  // ---- sections: split at rehearsal marks and form boundaries, then merge identical stretches ----
  const segs: VisitOut[][] = [];
  visitsOut.forEach((vo, k) => {
    const prev = visitsOut[k - 1];
    const sm = structure[vo.visit.mi];
    const pm = prev ? structure[prev.visit.mi] : undefined;
    // a pickup opens its section and always belongs with the bar after it
    const boundary =
      k === 0 ||
      vo.pickup ||
      (!prev.pickup &&
        (!!vo.rehearsal ||
          vo.visit.mi !== prev.visit.mi + 1 ||
          sm.forwardRepeat ||
          !!sm.endingStart ||
          sm.segno ||
          sm.coda ||
          pm!.backwardRepeat !== undefined ||
          pm!.endingStop ||
          pm!.doubleBar ||
          pm!.tocoda ||
          pm!.fine));
    const repeatSign = sm.forwardRepeat || !!sm.endingStart || sm.segno || sm.coda || (!!pm && (pm.backwardRepeat !== undefined || pm.tocoda || pm.fine));
    const glued = !!prev && prev.glue && !vo.pickup && vo.visit.mi === prev.visit.mi + 1 && !repeatSign;
    if (boundary && glued && vo.rehearsal) rep.add(`measure ${sm.number}`, "inferred", `A tie or hairpin runs into "${vo.rehearsal}"; it stays in the section before it.`);
    if (boundary && !glued) segs.push([vo]);
    else segs[segs.length - 1].push(vo);
  });

  // a section is complete in itself (§9, §11): a tie or hairpin still open where it ends is dropped
  for (const seg of segs) {
    for (const po of parts) {
      let open: Ev | null = null;
      let openBar: BarOut | null = null;
      for (const v of seg) {
        const bar = v.bars.get(po.id)!;
        for (const e of [...bar.events].sort((a, b) => Frac.parse(a.at).cmp(Frac.parse(b.at)))) {
          if (e.type !== "dynamic") continue;
          if (e.mark === "cresc" || e.mark === "dim") {
            open = e;
            openBar = bar;
          } else open = null;
        }
      }
      // a tie at a bar line needs the same pitch at the start of the next bar, in the same voice
      seg.forEach((v, k) => {
        const bar = v.bars.get(po.id)!;
        const next = seg[k + 1]?.bars.get(po.id);
        const ending = bar.events.filter((e) => e.mods?.tie && e.dur !== "grace" && Frac.parse(e.at).add(Frac.parse(e.dur!)).eq(bar.length));
        let changed = false;
        for (const e of ending) {
          const want = e.type === "note" ? [e.pitch!] : e.type === "chord" ? e.pitches! : [];
          const cont = next?.events.find((x) => (x.voice ?? 1) === (e.voice ?? 1) && x.at === "0" && x.dur !== "grace" && (x.type === "note" || x.type === "chord"));
          const have = new Set((cont ? (cont.type === "note" ? [cont.pitch!] : cont.pitches!) : []).map(midiOf));
          if (want.length && want.every((q) => have.has(midiOf(q)))) continue;
          delete e.mods!.tie;
          if (!Object.keys(e.mods!).length) delete e.mods;
          changed = true;
          rep.add(`measure ${structure[v.visit.mi].number}/${po.id}`, "omitted", next ? "A tie to a note the next bar does not start with in the same voice is left off." : "A tie into a bar that does not follow in playing order (a repeat, a jump or the end) is left off.");
        }
        if (changed) bar.text = printBar(bar.events, bar.length) ?? { events: bar.events };
      });
      if (open && openBar) {
        openBar.events.splice(openBar.events.indexOf(open), 1);
        openBar.text = printBar(openBar.events, openBar.length) ?? { events: openBar.events };
        rep.add(`*/${po.id}`, "omitted", `A ${open.mark === "cresc" ? "crescendo" : "diminuendo"} that does not reach a dynamic within its section is left off.`);
      }
    }
  }

  // a change on a section's first beat belongs to the instance that brings it (§8.3), so the section can be reused
  const opening = (e: any) => e.at.offset === "0" && !e.ramp;
  const sigOf = (seg: VisitOut[]) =>
    JSON.stringify({
      pickup: seg[0].pickup ? seg[0].length.toString() : null,
      bars: seg.map((v, k) => ({ c: v.chords, e: k === 0 ? v.events.filter((e) => !opening(e)) : v.events, p: [...v.bars.entries()].map(([id, b]) => [id, b.text]) })),
    });
  const sections: any[] = [];
  const sectionBySig = new Map<string, any>();
  const arrangement: any[] = [];
  const secUsed = new Set<string>();
  let unnamed = 0;
  const letter = (n: number) => String.fromCharCode(65 + (n % 26)) + (n >= 26 ? String(Math.floor(n / 26)) : "");
  // "Verse 1", "Verse 2" on the passes of one section name the section "Verse" (as the exporter writes them)
  const sigs = segs.map(sigOf);
  for (const sg of segs) if (sg[0].pickup && !sg[0].rehearsal && sg[1]?.rehearsal) sg[0].rehearsal = sg[1].rehearsal;
  const numbered = segs.map((sg) => (sg[0].rehearsal ? /^(.*\S)\s+([0-9]+)$/.exec(sg[0].rehearsal) : null));
  const baseOk = new Set<string>();
  for (const base of new Set(numbered.map((m) => m?.[1]).filter(Boolean) as string[])) {
    const nums = numbered.filter((m) => m?.[1] === base).map((m) => Number(m![2]));
    if (nums.length > 1 && nums.every((n, k) => n === k + 1) && !segs.some((sg) => sg[0].rehearsal === base)) baseOk.add(base);
  }
  const keyOfSeg = (k: number) => (numbered[k] && baseOk.has(numbered[k]![1]) ? numbered[k]![1] : undefined);
  const firstSegOf = new Map<string, VisitOut[]>(); // section id → the segment that defined it
  // a later pass of a named section that differs only in some part bars: replace those bars (§12)
  const barDiffs = (sec: any, seg: VisitOut[]): any[] | null => {
    const def = firstSegOf.get(sec.id)!;
    if (def.length !== seg.length || def[0].pickup !== seg[0].pickup || !def[0].length.eq(seg[0].length)) return null;
    const ops: any[] = [];
    for (let k = 0; k < seg.length; k++) {
      const a = def[k];
      const b = seg[k];
      const evs = (v: VisitOut) => (k === 0 ? v.events.filter((e) => !opening(e)) : v.events);
      if (a.chords !== b.chords || JSON.stringify(evs(a)) !== JSON.stringify(evs(b))) return null;
      for (const po of parts) {
        const ta = a.bars.get(po.id)!.text;
        const tb = b.bars.get(po.id)!.text;
        if (JSON.stringify(ta) === JSON.stringify(tb)) continue;
        if (a.pickup || typeof tb !== "string") return null;
        ops.push({ op: "replace", target: `${po.id}/bar ${def.filter((x) => !x.pickup).indexOf(a) + 1}`, with: tb });
      }
    }
    return ops;
  };
  for (const [k, seg] of segs.entries()) {
    const sig = sigs[k];
    let sec = sectionBySig.get(sig);
    let replaces: any[] = [];
    const key = keyOfSeg(k);
    if (!sec && key) {
      const cand = sections.find((x) => x.name === key);
      const ops = cand ? barDiffs(cand, seg) : null;
      if (ops) {
        sec = cand;
        replaces = ops;
      }
    }
    const lyricBars = (pid: string) => seg.filter((v) => !v.pickup).map((v) => v.bars.get(pid)!.lyric ?? "");
    const lyricPickup = (pid: string) => (seg[0].pickup ? seg[0].bars.get(pid)!.lyric ?? "" : undefined);
    const vocal = parts.filter((p) => p.vocal && seg.some((v) => v.bars.get(p.id)!.hasSyllable));
    if (!sec) {
      const name = (key && !sections.some((x) => x.name === key) ? key : undefined) ?? seg[0].rehearsal ?? `Section ${letter(unnamed++)}`;
      if (!seg[0].rehearsal) rep.add(`section ${name}`, "inferred", `${measureRange(structure, seg)} ${seg.length > 1 ? "have" : "has"} no rehearsal mark; ${seg.length > 1 ? "they are" : "it is"} named "${name}".`);
      let shownName = name;
      for (let n = 2; sections.some((x) => x.name === shownName); n++) shownName = `${name} (${n})`;
      if (shownName !== name) rep.add(`section ${shownName}`, "inferred", `${measureRange(structure, seg)} ${seg.length > 1 ? "differ" : "differs"} from the earlier "${name}"; ${seg.length > 1 ? "they are" : "it is"} a section of its own, "${shownName}".`);
      const id = unique(slug(shownName, "section"), secUsed, ["song", "chords", "lyrics"]);
      const full = seg.filter((v) => !v.pickup);
      if (!full.length) continue;
      sec = { id, name: shownName, bars: full.length } as any;
      if (seg[0].pickup) sec.pickup = seg[0].length.toString();
      const events: any[] = [];
      seg.forEach((v) => {
        const bar = v.pickup ? 0 : seg[0].pickup ? seg.indexOf(v) : seg.indexOf(v) + 1;
        for (const e of v.events) {
          if (v === seg[0] && opening(e)) continue;
          const ev: any = { at: { bar, offset: e.at.offset } };
          if (e.meter) ev.meter = e.meter;
          if (e.key) ev.key = e.key;
          if (e.tempo) ev.tempo = e.tempo;
          if (e.ramp) ev.ramp = { until: { bar, offset: e.ramp }, curve: "linear" };
          events.push(ev);
        }
      });
      if (events.length) sec.events = events;
      sec.chords = seg[0].pickup ? { pickup: seg[0].chords, bars: full.map((v) => v.chords) } : full.map((v) => v.chords);
      sec.parts = {};
      for (const po of parts) {
        const entry: any = { bars: full.map((v) => v.bars.get(po.id)!.text) };
        if (seg[0].pickup) entry.pickup = seg[0].bars.get(po.id)!.text;
        sec.parts[po.id] = entry;
      }
      if (vocal.length) {
        sec.lyrics = {};
        for (const po of vocal) {
          const l: any = { bars: lyricBars(po.id) };
          if (seg[0].pickup) l.pickup = lyricPickup(po.id);
          sec.lyrics[po.id] = l;
        }
      }
      sectionBySig.set(sig, sec);
      sections.push(sec);
      firstSegOf.set(sec.id, seg);
      seg.forEach((v) => {
        for (const pid of v.padded) {
          const bar = v.pickup ? "pickup" : `bar ${seg.filter((x) => !x.pickup).indexOf(v) + 1}`;
          rep.prov(`${id}/${pid}/${bar}`, "rests added to complete the bar");
        }
      });
    }
    const n = arrangement.filter((a) => a.section === sec.id).length + 1;
    const inst: any = { id: `${sec.id}.${n}`, section: sec.id, _seg: seg };
    if (replaces.length) inst.overrides = replaces;
    // lyrics that differ from the definition become an instance override (§12.3)
    for (const po of parts.filter((p) => p.vocal)) {
      const def = sec.lyrics?.[po.id];
      const mine = lyricBars(po.id);
      const has = seg.some((v) => v.bars.get(po.id)!.hasSyllable);
      if (!has) continue;
      if (!def) {
        // the definition has no lyrics for this part yet: give it these
        sec.lyrics = sec.lyrics ?? {};
        sec.lyrics[po.id] = { bars: mine, ...(seg[0].pickup ? { pickup: lyricPickup(po.id) } : {}) };
        continue;
      }
      if (JSON.stringify(def.bars) !== JSON.stringify(mine) || (seg[0].pickup && def.pickup !== lyricPickup(po.id))) {
        inst.overrides = inst.overrides ?? [];
        const op: any = { op: "lyrics", target: po.id, bars: mine };
        if (seg[0].pickup) op.pickup = lyricPickup(po.id);
        inst.overrides.push(op);
      }
    }
    // values carried in from a jump that differ from what the section's first bar would carry
    const prevArr = arrangement[arrangement.length - 1];
    void prevArr;
    arrangement.push(inst);
  }
  // instances whose start state differs from the carried state (after a jump back)
  fixCarriedState(arrangement, sections, global);

  // consecutive identical instances without overrides → repeat
  const compact: any[] = [];
  for (const inst of arrangement) {
    const last = compact[compact.length - 1];
    if (last && last.section === inst.section && !last.overrides && !inst.overrides && !inst.key && !inst.tempo && !inst.meter && !sectionHasEvents(sections, inst.section)) {
      last.repeat = (last.repeat ?? 1) + 1;
      continue;
    }
    compact.push({ ...inst });
  }
  // renumber instance ids per section
  const counts = new Map<string, number>();
  for (const inst of compact) {
    const n = (counts.get(inst.section) ?? 0) + 1;
    counts.set(inst.section, n);
    inst.id = `${inst.section}.${n}`;
  }

  // ---- the song ----
  const meta: any = { title: workTitle(root) ?? "Untitled" };
  const ident = child(root, "identification");
  const creators = (type: string) => children(ident, "creator").filter((c) => c.attrs.type === type).map((c) => c.text.trim()).filter(Boolean);
  if (creators("composer").length) meta.composers = creators("composer");
  if (creators("lyricist").length) meta.lyricists = creators("lyricist");
  const rights = textOf(ident, "rights");
  if (rights) meta.copyright = rights;
  if (!workTitle(root)) rep.add("song", "inferred", 'The score has no title; "Untitled" is used.');

  const song: any = {
    songstencil: "0.1",
    meta,
    global: { key: global.key, meter: global.meter, tempo: global.tempo },
    parts: parts.map((po) => {
      const p: any = { id: po.id, name: po.xp.name || po.info.name, instrument: po.instrument };
      if (po.xp.tuning && po.info.strings) {
        const same = JSON.stringify(po.xp.tuning) === JSON.stringify(po.info.strings.tuning);
        if (!same || po.xp.capo) p.strings = { tuning: po.xp.tuning, ...(po.xp.capo ? { capo: po.xp.capo } : {}) };
      } else if (po.xp.tuning && !po.info.strings) p.strings = { tuning: po.xp.tuning, capo: po.xp.capo, frets: 24 };
      return p;
    }),
    sections,
    arrangement: compact,
  };
  if (rep.provenance.length) song.provenance = rep.provenance.map((p) => ({ target: p.target, author: p.author, note: p.note }));
  if (!harmonyAnywhere) rep.add("song", "inferred", "The score has no chord symbols; every bar of the harmony track is N.C.");
  else if (visitsOut[0] && /^N\.C\.:/.test(visitsOut[0].chords) && !xparts.some((p) => p.measures[visits[0].mi].harmonies.some((h) => h.start.isZero()))) rep.add("song", "inferred", "Bars before the first chord symbol are N.C.; a chord symbol lasts until the next one.");
  else rep.add("song", "inferred", "A chord symbol lasts until the next one, across bars that have none.");

  for (const [what, n] of rep.omitted) rep.add("song", "omitted", `${n} × ${what}: no Song Stencil equivalent; not imported.`);

  // ---- validate; anything that is not complete makes a draft ----
  let ds = validate(song);
  if (hasErrors(ds)) {
    song.meta.draft = true;
    ds = validate(song);
    rep.add("song", "inferred", "The imported song is not complete; it is saved as a draft (§18.5). The diagnostics list what to fix.");
  }
  summary.sections = sections.length;
  summary.instances = compact.reduce((a, i) => a + (i.repeat ?? 1), 0);
  summary.bars = visitsOut.filter((v) => !v.pickup).length;
  const text = format(song);
  const songOut = JSON.parse(text);
  const report: ConversionReport & { summary: ImportSummary } = {
    songstencilReport: 1,
    tool: `songstencil ${VERSION}`,
    format: "musicxml",
    direction: "import",
    source: options.source ?? "-",
    songHash: songHash(songOut),
    outputs: [],
    scope: { partial: false, parts: parts.map((p) => p.id) },
    entries: groupReport(rep.entries),
    summary,
  };
  return { ok: !hasErrors(ds), song: songOut, text, diagnostics: ds, report };
}

/** Whether the notes of lane b can join lane a ("staff|voice") in every measure: they start together
 * with equal lengths, or sound where the other is silent. */
function fitsWith(xp: XPart, a: string, b: string): boolean {
  for (const m of xp.measures) {
    const spans = (k: string) => {
      const out = new Map<string, Frac>();
      for (const n of m.notes) if (!n.rest && !n.grace && `${n.staff}|${n.voice}` === k) out.set(n.start.toString(), n.dur);
      return [...out].map(([s, d]) => ({ s: Frac.parse(s), d }));
    };
    const sa = spans(a);
    const sb = spans(b);
    for (const x of sb) {
      for (const y of sa) {
        if (x.s.eq(y.s)) {
          if (!x.d.eq(y.d)) return false;
        } else if (x.s.lt(y.s.add(y.d)) && y.s.lt(x.s.add(x.d))) return false;
      }
    }
  }
  return true;
}

function measureRange(structure: XMeasure[], seg: { visit: Visit }[]): string {
  const a = structure[seg[0].visit.mi].number;
  const b = structure[seg[seg.length - 1].visit.mi].number;
  return a === b ? `Measure ${a}` : `Measures ${a}–${b}`;
}

function sectionHasEvents(sections: any[], id: string): boolean {
  return !!sections.find((s) => s.id === id)?.events?.length;
}

function workTitle(root: XmlElement): string | undefined {
  const t = textOf(child(root, "work"), "work-title") || textOf(root, "movement-title");
  if (t) return t;
  for (const cr of children(root, "credit")) {
    if (textOf(cr, "credit-type") === "title") return textOf(cr, "credit-words");
  }
  return undefined;
}

/** Instances entered by a jump start with the state the jump carries; set what differs on the instance. */
/** Meter, key or tempo that differ from what the previous instance leaves in effect go on the instance (§8.3). */
function fixCarriedState(arrangement: any[], sections: any[], global: any) {
  const state: any = { meter: global.meter, key: global.key, tempo: global.tempo };
  for (const inst of arrangement) {
    const seg = inst._seg;
    delete inst._seg;
    const sec = sections.find((s) => s.id === inst.section);
    const want: any = { meter: seg[0].meter, key: seg[0].key, tempo: seg[0].tempo };
    for (const kind of ["meter", "key", "tempo"]) {
      if (JSON.stringify(state[kind]) !== JSON.stringify(want[kind])) {
        inst[kind] = want[kind];
        state[kind] = want[kind];
      }
    }
    for (const e of sec.events ?? []) for (const kind of ["meter", "key", "tempo"]) if (e[kind]) state[kind] = e[kind];
  }
}

// ------------------------------------------------------------------------------------------------
// One bar of one part

function buildBar(
  po: PartOut,
  m: XMeasure,
  mi: number,
  visit: Visit,
  length: Frac,
  rep: Reporter,
  summary: ImportSummary,
  count: boolean,
  dynState: Map<string, string>,
  openWedge: Map<string, string | null>,
  spans: Map<string, { pm: boolean; letring: boolean }>,
): BarOut & { padded?: boolean } {
  const xp = po.xp;
  const where = `measure ${m.number}/${po.id}`;
  const transpose = xp.transpose;
  const sounding = (p: Pitch): string => {
    if (!transpose) return pitchToString(p);
    const q = transposeSpelled({ ...p, acc: p.acc === "n" ? "" : p.acc }, transpose.chromatic, transpose.diatonic) ?? spellMidi(midiOf(p) + transpose.chromatic, "sharps");
    return pitchToString(q);
  };
  // tab notes give positions and techniques to the matching standard-staff notes
  const notation = m.notes.filter((n) => po.notationStaves(n.staff, mi));
  if (po.tabMerge) {
    const tab = m.notes.filter((n) => !po.notationStaves(n.staff, mi) && !n.rest && n.pitch);
    const used = new Set<XNote>();
    for (const n of notation) {
      if (n.rest || !n.pitch) continue;
      const t = tab.find((x) => !used.has(x) && x.start.eq(n.start) && x.grace === n.grace && midiOf(x.pitch!) === midiOf(n.pitch!));
      if (!t) continue;
      used.add(t);
      if (n.string === undefined && t.string !== undefined) {
        n.string = t.string;
        n.fret = t.fret;
      }
      n.mods = { ...t.mods, ...n.mods };
      n.legatoStart ??= t.legatoStart;
      n.legatoStop ??= t.legatoStop;
      if (!n.slurStart.length) n.slurStart = t.slurStart;
      if (!n.slurStop.length) n.slurStop = t.slurStop;
      n.slideStart ||= t.slideStart;
    }
    const lost = tab.filter((t) => !used.has(t)).length;
    if (lost) rep.add(where, "omitted", `${lost} TAB note${lost > 1 ? "s" : ""} with no matching note on the standard staff.`);
  }

  // spans (palm mute, let ring) from directions
  const sp = spans.get(po.id) ?? { pm: false, letring: false };
  const spanAt: { at: Frac; kind: "pm" | "letring"; on: boolean }[] = [];
  for (const d of m.directions) if (d.span && (d.staff === undefined || po.notationStaves(d.staff, mi) || po.tabMerge)) spanAt.push({ at: d.start, kind: d.span.kind, on: !d.span.stop });
  spanAt.sort((a, b) => a.at.cmp(b.at));

  // group notes per song voice
  const byVoice = new Map<number, XNote[]>();
  for (const n of notation) {
    const v = po.voiceMap.get(`${n.staff}|${n.voice}`);
    if (v === undefined) {
      if (!n.rest) rep.add(where, "omitted", "A note in a voice the part does not use.");
      continue;
    }
    if (!byVoice.has(v)) byVoice.set(v, []);
    byVoice.get(v)!.push(n);
  }
  const events: Ev[] = [];
  let padded = false;
  const voices = [...byVoice.keys()].sort((a, b) => a - b);
  for (const v of voices) {
    const notes = byVoice.get(v)!;
    // chord groups in written order; rests come back from the gaps between them, and notes of
    // joined staves that start together make one chord
    const groups: XNote[][] = [];
    for (const n of notes) {
      if (n.rest) continue;
      if (n.chord && groups.length) groups[groups.length - 1].push(n);
      else groups.push([n]);
    }
    groups.sort((a, b) => a[0].start.cmp(b[0].start) || Number(b[0].grace) - Number(a[0].grace));
    for (let k = groups.length - 1; k > 0; k--) {
      const a = groups[k - 1][0];
      const b = groups[k][0];
      if (!a.grace && !b.grace && a.start.eq(b.start) && a.dur.eq(b.dur) && a.staff !== b.staff) {
        groups[k - 1].push(...groups[k]);
        groups.splice(k, 1);
      }
    }
    let cursor = Frac.ZERO;
    const out: Ev[] = [];
    let slurOpen = new Set<string>();
    for (const g of groups) {
      const head = g[0];
      if (head.start.gt(cursor)) {
        out.push({ type: "rest", at: cursor.toString(), dur: head.start.sub(cursor).toString(), voice: v });
        cursor = head.start;
      }
      if (head.start.lt(cursor)) {
        rep.add(where, "omitted", `Voice ${v} overlaps itself at ${head.start}; the overlapping note${g.length > 1 ? "s are" : " is"} left out.`);
        continue;
      }
      const dur = head.measureRest ? length.sub(cursor).max(head.dur) : head.dur;
      const at = cursor.toString();
      if (head.rest) {
        if (!head.grace) {
          out.push({ type: "rest", at, dur: dur.toString(), voice: v });
          cursor = cursor.add(dur);
        }
        continue;
      }
      const ev = eventOf(po, g, at, head.grace ? "grace" : dur.toString(), v, sounding, rep, where);
      if (!ev) {
        if (!head.grace) {
          out.push({ type: "rest", at, dur: dur.toString(), voice: v });
          cursor = cursor.add(dur);
        }
        continue;
      }
      // spans
      for (const s of spanAt) if (s.at.le(head.start)) sp[s.kind] = s.on;
      if (sp.pm && ev.type !== "drum" && ev.type !== "drumset") ev.mods = { ...ev.mods, pm: true };
      if (sp.letring && ev.type !== "drum" && ev.type !== "drumset") ev.mods = { ...ev.mods, letring: true };
      // slurs: on a fretted part between notes on one string they are hammer-ons and pull-offs; otherwise legato
      for (const id of head.slurStop) slurOpen.delete(id);
      const inSlur = head.slurStart.length > 0 || slurOpen.size > 0;
      for (const id of head.slurStart) slurOpen.add(id);
      (ev as any)._slur = inSlur;
      (ev as any)._slurStop = head.slurStop.length > 0;
      (ev as any)._legatoStart = head.legatoStart;
      (ev as any)._legatoStop = head.legatoStop;
      (ev as any)._slide = head.slideStart;
      if (count) {
        summary.notes += g.filter((n) => n.pitch || n.unpitched).length;
        summary.positionsSupplied += g.filter((n) => n.string !== undefined && n.fret !== undefined).length;
      }
      out.push(ev);
      if (!head.grace) cursor = cursor.add(dur);
    }
    // legato marks need the following note
    for (let k = 0; k < out.length; k++) {
      const e = out[k] as any;
      const next = out.slice(k + 1).find((x) => x.type !== "rest") as any;
      if (e._legatoStart && next && next.type === "note" && !next._legatoStop) next._legatoStop = e._legatoStart;
      if (e._slide && next && (next.type === "note")) {
        if (!(e.position && next.position && e.position.string !== next.position.string)) e.mods = { ...e.mods, slide: true };
      }
    }
    for (let k = 0; k < out.length; k++) {
      const e = out[k] as any;
      if (e._legatoStop && e.type === "note") e.mods = { ...e.mods, [e._legatoStop]: true };
      const next = out[k + 1] as any;
      if (e._slur && next && next.type !== "rest" && !e._slurStopOnly) {
        // the slur continues into the next note when that note is also inside it
        if (next._slur || next._slurStop) {
          if (po.info.strings && e.type === "note" && next.type === "note" && e.position && next.position && e.position.string === next.position.string && e.position.fret !== next.position.fret && !next.mods?.hammer && !next.mods?.pull) {
            const kind = next.position.fret > e.position.fret ? "hammer" : "pull";
            next.mods = { ...next.mods, [kind]: true };
            rep.add(where, "inferred", `A slur between two notes on string ${e.position.string} is read as a ${kind === "hammer" ? "hammer-on" : "pull-off"}.`);
          } else if (!po.info.strings || !(e.position && next.position)) {
            e.mods = { ...e.mods, legato: true };
          }
        }
      }
    }
    for (const e of out as any[]) {
      delete e._slur;
      delete e._slurStop;
      delete e._legatoStart;
      delete e._legatoStop;
      delete e._slide;
      delete e._slurStopOnly;
    }
    if (cursor.lt(length)) {
      if (out.some((e) => e.type !== "rest") || v === 1) {
        out.push({ type: "rest", at: cursor.toString(), dur: length.sub(cursor).toString(), voice: v });
        const written = notes.reduce((a, n) => a.max(n.measureRest ? length : n.start.add(n.dur)), Frac.ZERO);
        if (out.some((e) => e.type !== "rest") && written.lt(length)) {
          padded = true;
          rep.add(where, "inferred", `Voice ${v} is ${cursor} long in a bar of ${length}; rests complete it.`);
        }
      }
    }
    events.push(...out);
  }
  spans.set(po.id, sp);
  // keep voices contiguous from 1; drop all-rest voices above 1
  let maxVoice = 0;
  for (const e of events) if (e.type !== "rest") maxVoice = Math.max(maxVoice, e.voice ?? 1);
  let kept = events.filter((e) => (e.voice ?? 1) <= Math.max(1, maxVoice));
  for (let v = 1; v <= maxVoice; v++) if (!kept.some((e) => e.voice === v)) kept.push({ type: "rest", at: "0", dur: length.toString(), voice: v });
  // renumber voices densely
  const present = [...new Set(kept.map((e) => e.voice ?? 1))].sort((a, b) => a - b);
  void present;
  if (!kept.length) kept = [{ type: "rest", at: "0", dur: length.toString(), voice: 1 }];

  // dynamics: marks from directions and notations, at the next event onset in voice 1
  const marks: { at: Frac; mark: string }[] = [];
  for (const d of m.directions) {
    if (d.staff !== undefined && !po.notationStaves(d.staff, mi) && !po.tabMerge) continue;
    for (const dn of d.dynamics) {
      const mapped = DYN_MAP[dn];
      if (!mapped) {
        rep.omit(`"${dn}" dynamics`);
        continue;
      }
      if (mapped[1]) rep.add(where, "approximated", `The dynamic ${dn} is written as ${mapped[0]}.`);
      marks.push({ at: d.start, mark: mapped[0] });
    }
    if (d.wedge === "crescendo" || d.wedge === "diminuendo") marks.push({ at: d.start, mark: d.wedge === "crescendo" ? "cresc" : "dim" });
    if (d.wedge === "stop") marks.push({ at: d.start, mark: "stop" });
  }
  for (const n of notation) for (const dn of n.dynamics) if (DYN_MAP[dn]) marks.push({ at: n.start, mark: DYN_MAP[dn][0] });
  marks.sort((a, b) => a.at.cmp(b.at) || (a.mark === "stop" ? -1 : 0) - (b.mark === "stop" ? -1 : 0));
  const level = () => dynState.get(po.id) ?? "mf";
  const finalMarks: { at: Frac; mark: string }[] = [];
  marks.forEach((mk, k) => {
    if (mk.mark === "stop") {
      const w = openWedge.get(po.id);
      if (!w) return;
      const nextLevel = marks.slice(k + 1).find((x) => DYNAMIC_LEVELS.includes(x.mark) && x.at.eq(mk.at));
      if (!nextLevel) {
        const i = DYNAMIC_LEVELS.indexOf(level());
        const to = DYNAMIC_LEVELS[Math.max(0, Math.min(DYNAMIC_LEVELS.length - 1, i + (w === "cresc" ? 1 : -1)))];
        finalMarks.push({ at: mk.at, mark: to });
        dynState.set(po.id, to);
        rep.add(where, "inferred", `The ${w === "cresc" ? "crescendo" : "diminuendo"} ends without a dynamic; ${to} is used as its target.`);
      }
      openWedge.set(po.id, null);
      return;
    }
    if (DYNAMIC_LEVELS.includes(mk.mark)) {
      dynState.set(po.id, mk.mark);
      openWedge.set(po.id, null);
    }
    if (mk.mark === "cresc" || mk.mark === "dim") {
      // a new hairpin closes an open one first
      if (openWedge.get(po.id)) {
        const i = DYNAMIC_LEVELS.indexOf(level());
        const to = DYNAMIC_LEVELS[Math.max(0, Math.min(DYNAMIC_LEVELS.length - 1, i + (openWedge.get(po.id) === "cresc" ? 1 : -1)))];
        finalMarks.push({ at: mk.at, mark: to });
        dynState.set(po.id, to);
      }
      openWedge.set(po.id, mk.mark);
    }
    finalMarks.push(mk);
  });
  const v1 = kept.filter((e) => (e.voice ?? 1) === 1 && e.dur !== "grace");
  for (const mk of finalMarks) {
    let at = length;
    for (const e of v1) {
      const s = Frac.parse(e.at);
      if (s.ge(mk.at)) {
        at = s.lt(at) ? s : at;
      }
    }
    if (!v1.some((e) => Frac.parse(e.at).eq(mk.at)) && !mk.at.eq(length) && !at.eq(mk.at)) rep.add(where, "approximated", `The ${mk.mark} mark at ${mk.at} is placed at the next note, ${at}.`);
    kept.push({ type: "dynamic", at: at.toString(), voice: 1, mark: mk.mark });
  }

  // lyrics (§12.2): one token per sung onset of voice 1
  let lyric: string | undefined;
  let hasSyllable = false;
  if (po.vocal) {
    const v1notes = notation.filter((n) => po.voiceMap.get(`${n.staff}|${n.voice}`) === 1 && !n.rest && !n.chord);
    const numbers = new Set(m.notes.flatMap((n) => n.lyrics.map((l) => l.number)));
    const verse = numbers.has(String(visit.pass)) ? String(visit.pass) : [...numbers].sort()[0];
    const tokens: string[] = [];
    const onsets = sungOnsets(kept.filter((e) => e.type !== "dynamic"), new Set(kept.filter((e) => (e as any)._tieIn).map((e) => e.at)));
    for (const e of onsets) {
      if (e.dur === "grace") continue;
      const src = v1notes.find((n) => n.start.eq(Frac.parse(e.at)) && !n.grace);
      if (src?.tieStop && !src.lyrics.length) {
        tokens.push("_");
        continue;
      }
      const l = src?.lyrics.find((x) => x.number === verse && x.text);
      if (l) {
        hasSyllable = true;
        tokens.push(syllableToken(l.text, l.syllabic === "begin" || l.syllabic === "middle"));
      } else tokens.push("_");
    }
    lyric = tokens.join(" ");
  }
  // ties: a note tied from the previous bar is a continuation, which sungOnsets must not count;
  // the validator works that out from the previous bar itself, so nothing is stored here.

  // positions preserved
  for (const e of kept) {
    if (e.type === "note" && e.position && count) summary.positionsPreserved++;
    if (e.type === "chord" && count) summary.positionsPreserved += (e.positions ?? []).filter(Boolean).length;
    if (count && e.mods) for (const k of Object.keys(e.mods)) if (!["tie", "dyn", "vel"].includes(k) && !k.startsWith("x-")) summary.techniques[k] = (summary.techniques[k] ?? 0) + 1;
  }
  for (const e of kept) {
    if (e.mods?.["x-approx-bend"]) {
      delete e.mods["x-approx-bend"];
      rep.add(where, "approximated", "A bend with quarter tones or more than eight points is rounded to whole semitones and eight points.");
    }
  }
  const text = printBar(kept, length) ?? { events: kept };
  if (typeof text !== "string") rep.add(where, "approximated", "The bar is written in expanded form because it has no compact spelling.");
  return { text, events: kept, length, lyric, hasSyllable, padded };
}

function syllableToken(text: string, hyphen: boolean): string {
  const needsQuotes = text === "" || /\s/.test(text) || text === "_" || text === "/" || text === "//" || text.startsWith('"') || text.endsWith("-");
  return (needsQuotes ? JSON.stringify(text) : text) + (hyphen ? "-" : "");
}

function eventOf(po: PartOut, g: XNote[], at: string, dur: string, voice: number, sounding: (p: Pitch) => string, rep: Reporter, where: string): Ev | null {
  const head = g[0];
  const mods: Record<string, any> = {};
  for (const n of g) for (const [k, v] of Object.entries(n.mods)) if (!(k in mods)) mods[k] = v;
  if (head.cue) mods.cue = true;
  if (g.every((n) => n.tieStart)) mods.tie = true;
  else if (g.some((n) => n.tieStart)) rep.add(where, "approximated", "A chord with only some notes tied is written untied.");
  if (g.some((n) => n.microtone)) rep.add(where, "approximated", "A quarter-tone pitch is rounded to the nearest semitone.");
  const drumsHere = po.drums || g.some((n) => n.unpitched);
  if (drumsHere) {
    const names: string[] = [];
    for (const n of g) {
      const inst = n.unpitched?.instrument ? po.xp.instruments.get(n.unpitched.instrument) : undefined;
      const note = inst?.unpitched ?? n.unpitched?.display ?? (n.pitch ? midiOf(n.pitch) : undefined);
      const name = note !== undefined ? Object.keys(DRUMS).find((k) => DRUMS[k] === note) : undefined;
      if (!name) {
        rep.add(where, "omitted", `A percussion note (${inst?.name ?? note ?? "unknown"}) has no General MIDI drum name.`);
        continue;
      }
      if (!inst?.unpitched && n.unpitched) rep.add(where, "inferred", `A percussion note with no instrument is read as ${name} from its staff position.`);
      if (!names.includes(name)) names.push(name);
    }
    if (!names.length) return null;
    const dm: Record<string, any> = {};
    for (const k of ["acc", "marc", "ghost", "dyn", "cue", "stac", "fermata"]) if (mods[k] !== undefined) dm[k] = mods[k];
    const ev: Ev = names.length === 1 ? { type: "drum", at, dur, voice, drum: names[0] } : { type: "drumset", at, dur, voice, drums: names };
    if (Object.keys(dm).length) ev.mods = dm;
    return ev;
  }
  const pitched = g.filter((n) => n.pitch);
  if (!pitched.length) return null;
  const items = pitched.map((n) => ({
    pitch: sounding(n.pitch!),
    pos: n.string !== undefined && n.fret !== undefined && Number.isInteger(n.string) && Number.isInteger(n.fret) ? ({ string: n.string, fret: n.fret } as Position) : null,
  }));
  // bends, slides and legato marks belong to single notes
  if (pitched.length > 1) {
    for (const k of ["hammer", "pull", "slide"]) delete mods[k];
  } else if (mods.arp) delete mods.arp;
  if (mods.dead && !po.info.strings) {
    delete mods.dead;
    rep.omit("x noteheads on instruments without strings");
  }
  for (const k of ["bend", "slide", "hammer", "pull", "tap", "pm", "dead", "harm", "letring"]) {
    if (mods[k] !== undefined && !po.info.strings) {
      rep.add(where, "omitted", `The ${k} technique applies to stringed instruments; it is left off ${po.id}.`);
      delete mods[k];
    }
  }
  if (items.length === 1) {
    const ev: Ev = { type: "note", at, dur, voice, pitch: items[0].pitch };
    if (Object.keys(mods).length) ev.mods = mods;
    if (items[0].pos) ev.position = items[0].pos;
    return ev;
  }
  // a chord: pitches low to high, positions aligned, duplicates merged
  const seen = new Set<number>();
  const sorted = items
    .sort((a, b) => midiOf(a.pitch) - midiOf(b.pitch))
    .filter((x) => {
      const k = midiOf(x.pitch) * 100 + (x.pos?.string ?? 0);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  const ev: Ev = { type: "chord", at, dur, voice, pitches: sorted.map((x) => x.pitch) };
  if (sorted.some((x) => x.pos)) ev.positions = sorted.map((x) => x.pos);
  if (Object.keys(mods).length) ev.mods = mods;
  return ev;
}
