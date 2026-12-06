// MusicXML 3.1 partwise export (§22.3): written pitch, tuplets from fractions, tab staves, lyrics, harmony.
import { Frac } from "./fraction.js";
import type { Ev, Position } from "./musicstring.js";
import { instanceLyrics, type Resolved, type ResolvedBar } from "./resolve.js";
import { parsePitch, midiOf, keyFifths, spellMidi, pitchToString, transposeSpelled, intervalFifths } from "./pitch.js";
import { parseChordSymbol, chordIntervals } from "./chord.js";
import { instrumentInfo, partStrings, DRUMS } from "./vocab.js";
import { meterLength, type Song } from "./song.js";
import { alignSyllables, tieContinuations } from "./text.js";
import type { ReportEntry } from "./render.js";
import { tieInfo } from "./validate.js";
import { VERSION } from "./version.js";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function gcdN(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b];
  return a;
}

const TYPES: [string, Frac][] = [
  ["whole", Frac.ONE],
  ["half", Frac.parse("1/2")],
  ["quarter", Frac.parse("1/4")],
  ["eighth", Frac.parse("1/8")],
  ["16th", Frac.parse("1/16")],
  ["32nd", Frac.parse("1/32")],
  ["64th", Frac.parse("1/64")],
  ["128th", Frac.parse("1/128")],
];

interface Shape {
  dur: Frac; // sounding duration of this written note
  type: string;
  dots: number;
  tuplet?: { actual: number; normal: number };
}

/** Splits a duration into notatable values: (dotted) note types, with a time modification for tuplets. */
function shapes(d: Frac): Shape[] {
  let m = d.d;
  while (m % 2n === 0n) m /= 2n;
  let tuplet: Shape["tuplet"];
  let value = d;
  if (m > 1n) {
    let normal = 1n;
    while (normal * 2n < m) normal *= 2n;
    tuplet = { actual: Number(m), normal: Number(normal) };
    value = d.mul(new Frac(m, normal));
  }
  const out: Shape[] = [];
  let rest = value;
  while (!rest.isZero()) {
    let placed = false;
    for (const [type, v] of TYPES) {
      for (const dots of [2, 1, 0]) {
        const total = v.mul(new Frac(2n ** BigInt(dots + 1) - 1n, 2n ** BigInt(dots)));
        if (total.le(rest)) {
          const real = tuplet ? total.mul(new Frac(BigInt(tuplet.normal), BigInt(tuplet.actual))) : total;
          out.push({ dur: real, type, dots, tuplet });
          rest = rest.sub(total);
          placed = true;
          break;
        }
      }
      if (placed) break;
    }
    if (!placed) {
      out.push({ dur: tuplet ? rest.mul(new Frac(BigInt(tuplet.normal), BigInt(tuplet.actual))) : rest, type: "128th", dots: 0, tuplet });
      break;
    }
  }
  return out;
}

/** Written pitch of a sounding pitch on a transposing instrument (§22.3). */
function writtenPitch(p: string, tr: PartLayout["transpose"]): string {
  if (!tr) return p;
  const q = transposeSpelled(parsePitch(p)!, tr.chromatic, tr.diatonic) ?? spellMidi(midiOf(p) + tr.chromatic, "sharps");
  return pitchToString(q);
}

function pitchXml(p: string, tr: PartLayout["transpose"]): string {
  const q = parsePitch(writtenPitch(p, tr))!;
  const alter = { "": 0, n: 0, "#": 1, "##": 2, b: -1, bb: -2 }[q.acc] ?? 0;
  return `<pitch><step>${q.letter}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${q.octave}</octave></pitch>`;
}

/** The MusicXML <transpose> element: the interval from written to sounding pitch. */
function transposeXml(tr: { chromatic: number; diatonic: number }): string {
  const oct = Math.trunc(tr.diatonic / 7);
  const d = tr.diatonic - 7 * oct;
  const c = tr.chromatic - 12 * oct;
  return `<transpose><diatonic>${-d}</diatonic><chromatic>${-c}</chromatic>${oct ? `<octave-change>${-oct}</octave-change>` : ""}</transpose>`;
}

/** Written key signature for a transposing part, kept within seven sharps or flats. */
function writtenFifths(fifths: number, tr: PartLayout["transpose"]): number {
  if (!tr) return fifths;
  let f = fifths + intervalFifths(tr.chromatic, tr.diatonic);
  while (f > 7) f -= 12;
  while (f < -7) f += 12;
  return f;
}

function accidentalXml(p: string): string {
  const q = parsePitch(p)!;
  return q.acc === "n" ? "<accidental>natural</accidental>" : "";
}

function harmonyXml(symbol: string): string {
  if (symbol === "N.C.") return `<harmony print-frame="no"><root><root-step>C</root-step></root><kind text="N.C.">none</kind></harmony>`;
  const c = parseChordSymbol(symbol);
  if (!c || c.nc) return "";
  const rs = (x: string) => `<root-step>${x[0]}</root-step>${x[1] === "#" ? "<root-alter>1</root-alter>" : x[1] === "b" ? "<root-alter>-1</root-alter>" : ""}`;
  const kinds: Record<string, string> = {
    "": "major", m: "minor", dim: "diminished", aug: "augmented", sus2: "suspended-second", sus4: "suspended-fourth", "5": "power",
    "6": "major-sixth", m6: "minor-sixth", "7": "dominant", maj7: "major-seventh", m7: "minor-seventh", mMaj7: "major-minor",
    m7b5: "half-diminished", dim7: "diminished-seventh", "9": "dominant-ninth", maj9: "major-ninth", m9: "minor-ninth",
    "11": "dominant-11th", m11: "minor-11th", "13": "dominant-13th", maj13: "major-13th", m13: "minor-13th",
    add9: "major", add11: "major", add13: "major",
  };
  const kind = kinds[c.quality ?? ""] ?? "major";
  const text = symbol.slice(c.root!.length).split("/")[0];
  const bass = c.bass ? `<bass><bass-step>${c.bass[0]}</bass-step>${c.bass[1] === "#" ? "<bass-alter>1</bass-alter>" : c.bass[1] === "b" ? "<bass-alter>-1</bass-alter>" : ""}</bass>` : "";
  return `<harmony print-frame="no"><root>${rs(c.root!)}</root><kind text="${esc(text)}">${kind}</kind>${bass}</harmony>`;
}

interface PartLayout {
  part: any;
  /** Sounding → written interval for transposing instruments (not octave clefs); null at concert pitch. */
  transpose: { chromatic: number; diatonic: number } | null;
  /** Two staves split at middle C (keyboards, harp, marimba). */
  grand: boolean;
  clef: string;
  tab: boolean;
  strings: { tuning: string[]; capo: number; frets: number } | null;
  drums: boolean;
  staves: number;
}

/** Exports the resolved song as an editable MusicXML score. */
export function toMusicXml(song: Song, resolved: Resolved, partIds: string[]): { text: string; report: ReportEntry[] } {
  const report: ReportEntry[] = [];
  const lyr = instanceLyrics(song);
  const parts = (song.parts ?? []).filter((p: any) => partIds.includes(p.id));
  // divisions per quarter: enough for every duration and offset
  let den = 1n;
  const addDen = (f: Frac) => {
    const q = f.mul(4);
    den = (den * q.d) / gcdN(den, q.d);
  };
  for (const b of resolved.bars) {
    for (const c of b.chords) {
      addDen(Frac.parse(c.at));
      addDen(Frac.parse(c.dur));
    }
    for (const pid of partIds) for (const e of b.parts[pid]?.events ?? []) {
      if (e.at) addDen(Frac.parse(e.at));
      if (e.dur && e.dur !== "grace") for (const s of shapes(Frac.parse(e.dur))) addDen(s.dur);
    }
  }
  const divisions = Number(den);
  const ticks = (f: Frac) => Number(f.mul(4).mul(divisions).n / f.mul(4).mul(divisions).d);

  const layouts: PartLayout[] = parts.map((p: any) => {
    const info = instrumentInfo(song, p.instrument);
    const strings = partStrings(song, p);
    const hasPositions = resolved.bars.some((b) => (b.parts[p.id]?.events ?? []).some((e: any) => e.position || e.positions));
    const tab = !!strings && hasPositions;
    // Octave-up instruments (§7.3) use an 8vb clef and sounding pitch: no <transpose>, so a notation
    // program reading the TAB staff's string and fret data gets the pitch those positions produce.
    const ottava = info.octaveUp ? "<clef-octave-change>-1</clef-octave-change>" : "";
    const grand = !tab && !info.drums && info.staves === 2;
    const clefs: Record<string, string> = {
      treble: `<sign>G</sign><line>2</line>${ottava}`,
      bass: `<sign>F</sign><line>4</line>${ottava}`,
      alto: `<sign>C</sign><line>3</line>`,
      tenor: `<sign>C</sign><line>4</line>`,
      percussion: `<sign>percussion</sign>`,
    };
    return {
      part: p,
      transpose: info.transpose && (info.transpose.chromatic || info.transpose.diatonic) ? info.transpose : null,
      grand,
      clef: grand ? clefs.treble : clefs[info.drums ? "percussion" : info.clef] ?? clefs.treble,
      tab,
      strings,
      drums: !!info.drums,
      staves: tab || grand ? 2 : 1,
    };
  });

  const m = song.meta ?? {};
  const out: string[] = [];
  out.push(`<?xml version="1.0" encoding="UTF-8" standalone="no"?>`);
  out.push(`<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">`);
  out.push(`<score-partwise version="3.1">`);
  out.push(`  <work><work-title>${esc((m.title ?? "Untitled") + (resolved.partial ? " (partial)" : ""))}</work-title></work>`);
  out.push(`  <identification>`);
  for (const c of m.composers ?? []) out.push(`    <creator type="composer">${esc(c)}</creator>`);
  for (const c of m.lyricists ?? []) out.push(`    <creator type="lyricist">${esc(c)}</creator>`);
  if (m.copyright) out.push(`    <rights>${esc(m.copyright)}</rights>`);
  out.push(`    <encoding><software>songstencil ${VERSION}</software><supports element="accidental" type="yes"/></encoding>`);
  out.push(`  </identification>`);
  out.push(`  <part-list>`);
  layouts.forEach((L, i) => {
    const info = instrumentInfo(song, L.part.instrument);
    const id = `P${i + 1}`;
    out.push(`    <score-part id="${id}"><part-name>${esc(L.part.name)}</part-name>`);
    out.push(`      <score-instrument id="${id}-I1"><instrument-name>${esc(L.part.name)}</instrument-name>${info.sound ? `<instrument-sound>${info.sound}</instrument-sound>` : ""}</score-instrument>`);
    out.push(
      `      <midi-instrument id="${id}-I1"><midi-channel>${L.drums ? 10 : i + 1}</midi-channel><midi-program>${(L.part.render?.midi?.program ?? info.program) + 1}</midi-program></midi-instrument>`,
    );
    out.push(`    </score-part>`);
  });
  out.push(`  </part-list>`);

  const counts = new Map<string, number>();
  for (const i of song.arrangement ?? []) counts.set(i.section, (counts.get(i.section) ?? 0) + 1);

  layouts.forEach((L, pi) => {
    const pid = L.part.id;
    out.push(`  <part id="P${pi + 1}">`);
    let lastKey = "";
    let lastSig = "";
    let lastTempo = "";
    const seenInst = new Set<string>();
    // A hairpin (§9.9) runs until the next dynamic mark in the part, or to the end of the song.
    const wedge = { open: false };
    const incoming = tieInfo(resolved.bars.map((b) => b.parts[pid]?.events ?? [])).continuations;
    const ties = tieContinuations(resolved.bars, pid);
    let measureNo = 0;
    resolved.bars.forEach((b, bi) => {
      const len = b.partial ? barLen(b) : meterLength(b.meter);
      const num = b.partial && bi === 0 ? 0 : ++measureNo;
      out.push(`    <measure number="${num}"${b.partial ? ` implicit="yes"` : ""}>`);
      const attrs: string[] = [];
      if (bi === 0) attrs.push(`<divisions>${divisions}</divisions>`);
      const k = JSON.stringify(b.key);
      if (k !== lastKey) {
        let mode = b.key.mode;
        if (mode === "harmonic-minor" || mode === "melodic-minor") {
          report.push({ path: b.instance, category: "approximated", explanation: `MusicXML represents ${mode} with a minor key signature.` });
          mode = "minor";
        }
        attrs.push(`<key><fifths>${writtenFifths(keyFifths(b.key), L.transpose)}</fifths><mode>${mode}</mode></key>`);
        lastKey = k;
      }
      if (!b.partial && b.meter.sig !== lastSig) {
        const [nn, dd] = b.meter.sig.split("/");
        attrs.push(`<time><beats>${nn}</beats><beat-type>${dd}</beat-type></time>`);
        lastSig = b.meter.sig;
      } else if (b.partial && bi === 0) {
        const [nn, dd] = b.meter.sig.split("/");
        attrs.push(`<time><beats>${nn}</beats><beat-type>${dd}</beat-type></time>`);
        lastSig = b.meter.sig;
      }
      if (bi === 0) {
        if (L.staves > 1) attrs.push(`<staves>2</staves>`);
        attrs.push(`<clef number="1">${L.clef}</clef>`);
        if (L.grand) attrs.push(`<clef number="2"><sign>F</sign><line>4</line></clef>`);
        if (L.tab) {
          attrs.push(`<clef number="2"><sign>TAB</sign><line>5</line></clef>`);
          const tuning = L.strings!.tuning;
          const st = tuning
            .map((t, i) => {
              const q = parsePitch(t)!;
              const alter = { "": 0, "#": 1, b: -1 }[q.acc] ?? 0;
              return `<staff-tuning line="${i + 1}"><tuning-step>${q.letter}</tuning-step>${alter ? `<tuning-alter>${alter}</tuning-alter>` : ""}<tuning-octave>${q.octave}</tuning-octave></staff-tuning>`;
            })
            .join("");
          attrs.push(`<staff-details number="2"><staff-lines>${tuning.length}</staff-lines>${st}${L.strings!.capo ? `<capo>${L.strings!.capo}</capo>` : ""}</staff-details>`);
        }
        if (L.transpose) attrs.push(transposeXml(L.transpose));
      }
      if (attrs.length) out.push(`      <attributes>${attrs.join("")}</attributes>`);
      // directions: rehearsal marks and tempo on the top part
      if (pi === 0) {
        if (!seenInst.has(b.instance)) {
          seenInst.add(b.instance);
          const inst = (song.arrangement ?? []).find((x: any) => x.id === b.instance);
          const sec = (song.sections ?? []).find((s: any) => s.id === inst?.section);
          const text = (sec?.name ?? b.instance) + ((counts.get(inst?.section ?? "") ?? 1) > 1 ? ` ${b.instance.split(".").pop()}` : "");
          out.push(`      <direction placement="above"><direction-type><rehearsal>${esc(text)}</rehearsal></direction-type></direction>`);
        }
        const tk = JSON.stringify(b.tempo);
        if (tk !== lastTempo) {
          out.push(tempoDirection(b.tempo, 0));
          lastTempo = tk;
        }
        for (const e of b.events ?? []) {
          if (!e.tempo) continue;
          const offset = ticks(Frac.parse(e.at.offset));
          if (e.ramp) {
            // the tempo in effect when the ramp starts is the bar's tempo (§5.4)
            const faster = Frac.parse(String(e.tempo.bpm)).gt(Frac.parse(String(b.tempo.bpm)));
            out.push(`      <direction placement="above"><direction-type><words>${faster ? "accel." : "rit."}</words></direction-type>${offset ? `<offset>${offset}</offset>` : ""}</direction>`);
          }
          out.push(tempoDirection(e.tempo, offset, e.ramp ? `→ ${e.tempo.bpm}` : undefined));
        }
      }
      const entry = b.parts[pid];
      const evs: Ev[] = entry?.events ?? [{ type: "rest", at: "0", dur: len.toString(), voice: 1 }];
      const words = lyr.get(b.instance)?.[pid]?.[b.sectionBar];
      const syl = words !== undefined ? alignSyllables(evs, words, ties.get(bi) ?? new Set()) : [];
      const sylAt = new Map(syl.filter((s) => s.text).map((s) => [s.at.toString(), s.text]));
      // syllabic state per word
      const sylTexts = syl.filter((s) => s.text).map((s) => s.text);
      const prevBarWords = bi > 0 ? lyr.get(resolved.bars[bi - 1].instance)?.[pid]?.[resolved.bars[bi - 1].sectionBar] : undefined;
      let continuing = !!prevBarWords && /-\s*(\/\/?)?\s*$/.test(prevBarWords.trim());
      const syllabic = new Map<string, string>();
      for (const s of syl.filter((x) => x.text)) {
        const ends = !s.text.endsWith("-");
        syllabic.set(s.at.toString(), continuing ? (ends ? "end" : "middle") : ends ? "single" : "begin");
        continuing = !ends;
      }
      void sylTexts;

      // harmony on the top part
      const harmonyAt = new Map<string, string>();
      if (pi === 0) for (const c of b.chords) harmonyAt.set(c.at, c.symbol);

      const voices = [...new Set(evs.map((e) => e.voice ?? 1))].sort((a, c) => a - c);
      const lanes = staffLanes(L, evs, voices, len);
      const firstLaneOf = new Map<number, number>();
      lanes.forEach((ln, i) => {
        if (!firstLaneOf.has(ln.v)) firstLaneOf.set(ln.v, i);
      });
      const lyricDone = new Set<string>();
      lanes.forEach((lane, laneIndex) => {
        const { staff, v, list } = lane;
        if (laneIndex > 0) out.push(`      <backup><duration>${ticks(len)}</duration></backup>`);
        const xmlVoice = (staff - 1) * 4 + v;
        const dyns = firstLaneOf.get(v) === laneIndex ? evs.filter((e) => (e.voice ?? 1) === v && e.type === "dynamic") : [];
        for (const [li, e] of list.entries()) {
          const at = Frac.parse(e.at);
          const nm = list[li + 1]?.mods ?? {};
          const legatoNext = nm.hammer ? "hammer-on" : nm.pull ? "pull-off" : null;
          if (laneIndex === 0 && e.dur !== "grace") {
            const end = at.add(Frac.parse(e.dur!));
            for (const [hat, sym] of [...harmonyAt]) {
              const h = Frac.parse(hat);
              if (h.ge(at) && h.lt(end)) {
                const off = ticks(h.sub(at));
                out.push(`      ${harmonyXml(sym).replace("</harmony>", off ? `<offset>${off}</offset></harmony>` : "</harmony>")}`);
                harmonyAt.delete(hat);
              }
            }
          }
          for (const d of dyns.filter((x) => x.at === e.at)) out.push(...dynamicXml(d.mark!, wedge));
          if (e.dur === "grace") {
            out.push(...noteXml(L, e, null, xmlVoice, staff, ticks, report, b, true, legatoNext));
            continue;
          }
          // the syllable goes on the first staff where voice 1 sounds at this offset
          let lyric: { text: string; syllabic: string } | null = null;
          if (v === 1 && e.type !== "rest" && !lyricDone.has(e.at) && !(L.tab && staff === 2)) {
            const sy = sylAt.get(e.at);
            if (sy) {
              lyric = { text: sy.endsWith("-") ? sy.slice(0, -1) : sy, syllabic: syllabic.get(e.at)! };
              lyricDone.add(e.at);
            }
          }
          out.push(...noteXml(L, e, lyric, xmlVoice, staff, ticks, report, b, false, legatoNext, incoming.has(`${bi}|${v}|${e.at}`)));
        }
        for (const d of dyns.filter((x) => Frac.parse(x.at).eq(len))) out.push(...dynamicXml(d.mark!, wedge));
      });
      // chord symbols at positions where the top part has no event start
      for (const [at, sym] of harmonyAt) {
        void at;
        void sym;
      }
      if (bi === resolved.bars.length - 1 && wedge.open) {
        out.push(`      <direction placement="below"><direction-type><wedge type="stop"/></direction-type></direction>`);
        wedge.open = false;
      }
      if (bi === resolved.bars.length - 1) out.push(`      <barline location="right"><bar-style>light-heavy</bar-style></barline>`);
      out.push(`    </measure>`);
    });
    out.push(`  </part>`);
  });
  out.push(`</score-partwise>`);
  const tuplets = resolved.bars.some((b) => partIds.some((p) => (b.parts[p]?.events ?? []).some((e: any) => e.dur && e.dur !== "grace" && !Frac.parse(e.dur).isDyadic())));
  if (tuplets) report.push({ path: "song", category: "inferred", explanation: "Tuplet groupings are inferred from durations whose denominators are not powers of two." });
  return { text: out.join("\n") + "\n", report };
}

interface Lane {
  staff: number;
  v: number;
  list: Ev[];
}

/**
 * The voices of one bar, staff by staff. A tab part repeats every voice on the tab staff. A grand-staff
 * part puts each voice on the treble staff, the bass staff or both, split at middle C, and fills an
 * empty staff with a whole-bar rest.
 */
function staffLanes(L: PartLayout, evs: Ev[], voices: number[], len: Frac): Lane[] {
  const byVoice = (v: number) => evs.filter((e) => (e.voice ?? 1) === v && e.type !== "dynamic").sort((a, c) => Frac.parse(a.at).cmp(Frac.parse(c.at)));
  if (L.tab) return [1, 2].flatMap((staff) => voices.map((v) => ({ staff, v, list: byVoice(v) })));
  if (!L.grand) return voices.map((v) => ({ staff: 1, v, list: byVoice(v) }));
  const pitchesOf = (e: Ev): string[] => (e.type === "note" ? [e.pitch!] : e.type === "chord" || e.type === "symbol" ? e.pitches ?? [] : []);
  const high = (p: string) => midiOf(p) >= 60;
  const lanes: Lane[] = [];
  const lower: Lane[] = [];
  for (const v of voices) {
    const list = byVoice(v);
    const all = list.flatMap(pitchesOf);
    const hasHigh = all.some(high);
    const hasLow = all.some((p) => !high(p));
    if (!hasLow) {
      lanes.push({ staff: 1, v, list });
      continue;
    }
    if (!hasHigh) {
      lower.push({ staff: 2, v, list });
      continue;
    }
    const half = (upper: boolean): Ev[] =>
      list.flatMap((e) => {
        const ps = pitchesOf(e);
        if (!ps.length) return upper ? [e] : e.dur === "grace" ? [] : [{ ...e, type: "rest", mods: undefined } as Ev];
        const keep = ps.filter((p) => high(p) === upper);
        if (!keep.length) return e.dur === "grace" ? [] : [{ type: "rest", at: e.at, dur: e.dur, voice: e.voice } as Ev];
        const c: Ev = { ...e, type: keep.length === 1 && e.type !== "symbol" ? "note" : e.type === "symbol" ? "symbol" : "chord" };
        delete c.pitch;
        delete c.positions;
        if (c.type === "note") {
          c.pitch = keep[0];
          delete c.pitches;
        } else c.pitches = keep;
        return [c];
      });
    lanes.push({ staff: 1, v, list: half(true) });
    lower.push({ staff: 2, v, list: half(false) });
  }
  const rest = (v: number): Ev => ({ type: "rest", at: "0", dur: len.toString(), voice: v, _measureRest: true });
  if (!lanes.length) lanes.push({ staff: 1, v: 1, list: [rest(1)] });
  if (!lower.length) lower.push({ staff: 2, v: 1, list: [rest(1)] });
  return [...lanes, ...lower];
}

function barLen(b: ResolvedBar): Frac {
  let len = Frac.ZERO;
  for (const c of b.chords) len = len.max(Frac.parse(c.at).add(Frac.parse(c.dur)));
  for (const p of Object.values(b.parts)) for (const e of (p as any).events) if (e.dur && e.dur !== "grace") len = len.max(Frac.parse(e.at).add(Frac.parse(e.dur)));
  return len;
}

function tempoDirection(tempo: any, offset: number, words?: string): string {
  const unit = Frac.parse(tempo.unit ?? "1/4");
  const bpm = Frac.parse(String(tempo.bpm));
  const quarterBpm = bpm.mul(unit).mul(4).toNumber();
  let beat = "quarter";
  let dots = "";
  let perMinute = quarterBpm;
  for (const [name, duration] of TYPES) {
    for (const count of [0, 1, 2]) {
      const dotted = duration.mul(new Frac(2n ** BigInt(count + 1) - 1n, 2n ** BigInt(count)));
      if (unit.eq(dotted)) {
        beat = name;
        dots = "<beat-unit-dot/>".repeat(count);
        perMinute = bpm.toNumber();
      }
    }
  }
  return `      <direction placement="above"><direction-type><metronome><beat-unit>${beat}</beat-unit>${dots}<per-minute>${perMinute}</per-minute></metronome></direction-type>${offset ? `<offset>${offset}</offset>` : ""}<sound tempo="${quarterBpm}"/></direction>${words ? "" : ""}`;
}

function dynamicXml(mark: string, wedge: { open: boolean }): string[] {
  const out: string[] = [];
  if (wedge.open) {
    out.push(`      <direction placement="below"><direction-type><wedge type="stop"/></direction-type></direction>`);
    wedge.open = false;
  }
  if (mark === "cresc" || mark === "dim") {
    out.push(`      <direction placement="below"><direction-type><wedge type="${mark === "cresc" ? "crescendo" : "diminuendo"}"/></direction-type></direction>`);
    wedge.open = true;
  } else out.push(`      <direction placement="below"><direction-type><dynamics><${mark}/></dynamics></direction-type></direction>`);
  return out;
}

function noteXml(
  L: PartLayout,
  e: Ev,
  lyric: { text: string; syllabic: string } | null,
  voice: number,
  staff: number,
  ticks: (f: Frac) => number,
  report: ReportEntry[],
  b: ResolvedBar,
  grace: boolean,
  legatoNext: string | null = null,
  incomingTie = false,
): string[] {
  const lines: string[] = [];
  const path = `${b.instance}/${L.part.id}/bar ${b.sectionBar}/@${e.at}`;
  type Head = { pitch?: string; pos?: Position | null; drum?: string };
  let heads: Head[] = [];
  if (e.type === "note") heads = [{ pitch: e.pitch, pos: e.position }];
  else if (e.type === "chord") heads = e.pitches!.map((p, i) => ({ pitch: p, pos: e.positions?.[i] }));
  else if (e.type === "symbol") {
    if (e.positions && L.strings) {
      heads = e.positions
        .map((pos) => ({ pos, midi: midiOf(L.strings!.tuning[L.strings!.tuning.length - pos!.string]) + L.strings!.capo + pos!.fret }))
        .sort((a, c) => a.midi - c.midi)
        .map((x) => {
          const sp = spellMidi(x.midi, keyFifths(b.key));
          return { pitch: `${sp.letter}${sp.acc}${sp.octave}`, pos: x.pos };
        });
    } else if (e.pitches) heads = e.pitches.map((p) => ({ pitch: p }));
    else {
      const c = parseChordSymbol(e.symbol!)!;
      void chordIntervals(c);
    }
  } else if (e.type === "drum") heads = [{ drum: e.drum }];
  else if (e.type === "drumset") heads = e.drums!.map((d) => ({ drum: d }));
  const isRest = e.type === "rest" || heads.length === 0;
  const dur = grace ? Frac.ZERO : Frac.parse(e.dur!);
  const pieces = grace ? [{ dur: Frac.ZERO, type: "eighth", dots: 0 }] : shapes(dur);
  const m = e.mods ?? {};
  pieces.forEach((sh, k) => {
    const tieStart = !isRest && (k < pieces.length - 1 || m.tie);
    const tieStop = !isRest && (k > 0 || incomingTie);
    const fullBarRest = isRest && pieces.length === 1 && e.at === "0" && (e._measureRest === true || b.parts[L.part.id]?.events?.filter((x: any) => (x.voice ?? 1) === (e.voice ?? 1) && x.type !== "dynamic").length === 1);
    (isRest ? [{} as Head] : heads).forEach((h, hi) => {
      const parts: string[] = [];
      if (grace) parts.push(`<grace slash="yes"/>`);
      if (hi > 0) parts.push("<chord/>");
      if (isRest) parts.push(fullBarRest ? `<rest measure="yes"/>` : "<rest/>");
      else if (h.drum) {
        const n = DRUMS[h.drum] ?? 38;
        const disp = spellMidi(n, 0);
        parts.push(`<unpitched><display-step>${disp.letter}</display-step><display-octave>${disp.octave}</display-octave></unpitched>`);
      } else parts.push(pitchXml(h.pitch!, L.transpose));
      if (!grace) parts.push(`<duration>${ticks(sh.dur)}</duration>`);
      if (tieStop) parts.push(`<tie type="stop"/>`);
      if (tieStart) parts.push(`<tie type="start"/>`);
      parts.push(`<voice>${voice}</voice>`);
      parts.push(`<type>${sh.type}</type>`);
      for (let d = 0; d < sh.dots; d++) parts.push("<dot/>");
      if (!isRest && !h.drum && k === 0) parts.push(accidentalXml(writtenPitch(h.pitch!, L.transpose)));
      if ((sh as Shape).tuplet) parts.push(`<time-modification><actual-notes>${(sh as Shape).tuplet!.actual}</actual-notes><normal-notes>${(sh as Shape).tuplet!.normal}</normal-notes></time-modification>`);
      if (L.staves > 1) parts.push(`<staff>${staff}</staff>`);
      // notations
      const nots: string[] = [];
      if (tieStop) nots.push(`<tied type="stop"/>`);
      if (tieStart) nots.push(`<tied type="start"/>`);
      if (k === 0 && hi === 0 && !isRest) {
        const arts: string[] = [];
        if (m.stac) arts.push("<staccato/>");
        if (m.stacc) arts.push("<staccatissimo/>");
        if (m.ten) arts.push("<tenuto/>");
        if (m.acc) arts.push("<accent/>");
        if (m.marc) arts.push("<strong-accent/>");
        if (arts.length) nots.push(`<articulations>${arts.join("")}</articulations>`);
        if (m.fermata) nots.push(`<fermata/>`);
        if (m.arp) nots.push(`<arpeggiate${m.arp === "down" ? ` direction="down"` : ""}/>`);
      }
      const tech: string[] = [];
      if (h.pos && k === 0) {
        if (m.hammer) tech.push(`<hammer-on type="stop"/>`);
        if (m.pull) tech.push(`<pull-off type="stop"/>`);
        // The legato mark starts on the note before the hammer-on or pull-off (within the bar).
        if (legatoNext && hi === 0) tech.push(`<${legatoNext} type="start">${legatoNext === "hammer-on" ? "H" : "P"}</${legatoNext}>`);
        if (m.bend !== undefined && staff === (L.tab ? 2 : 1)) {
          const pts = Array.isArray(m.bend) ? m.bend.map(Number) : [Number(m.bend)];
          const peak = Math.max(...pts);
          tech.push(`<bend><bend-alter>${peak}</bend-alter>${pts.length === 1 ? "<pre-bend/>" : ""}</bend>`);
          if (pts.length > 2 && pts[pts.length - 1] < peak) tech.push(`<bend><bend-alter>${pts[pts.length - 1] - peak}</bend-alter><release/></bend>`);
        }
        if (m.harm) tech.push(m.harm === "natural" ? `<harmonic><natural/></harmonic>` : `<harmonic><artificial/></harmonic>`);
        tech.push(`<string>${h.pos.string}</string><fret>${h.pos.fret}</fret>`);
      } else if (h.pos) tech.push(`<string>${h.pos.string}</string><fret>${h.pos.fret}</fret>`);
      if (m.pm && k === 0 && hi === 0) tech.push(`<other-technical>P.M.</other-technical>`);
      if (m.vib && k === 0 && hi === 0 && staff === 1) tech.push(`<other-technical>vib.</other-technical>`);
      if (m.letring && k === 0 && hi === 0) tech.push(`<other-technical>let ring</other-technical>`);
      if (tech.length) nots.push(`<technical>${tech.join("")}</technical>`);
      if (nots.length) parts.push(`<notations>${nots.join("")}</notations>`);
      if (lyric && k === 0 && hi === 0) parts.push(`<lyric number="1"><syllabic>${lyric.syllabic}</syllabic><text>${esc(lyric.text)}</text></lyric>`);
      lines.push(`      <note>${parts.join("")}</note>`);
    });
  });
  if (e.type === "symbol" && staff === 1)
    report.push({ path, category: "approximated", explanation: `Chord-symbol events are written as their fingered voicing (${e.voicing ?? "block"}) held for the event; the strum or pick pattern is a render rule and is not notated.` });
  if (m.vib && staff === 1) report.push({ path, category: "approximated", explanation: "Vibrato is written as the text technique \"vib.\"; its depth and rate are render rules." });
  if (m.slide !== undefined && staff === 1) report.push({ path, category: "omitted", explanation: "Slides are not written to MusicXML by this exporter." });
  return lines;
}
