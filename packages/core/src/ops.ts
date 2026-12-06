// Operations (§15) applied to one section copy: a definition (batch edits) or an instance (overrides, §14.2).
import { Frac } from "./fraction.js";
import { hasExtensionData, parseBar, printBar, orderEventKeys, type Ev, type Position } from "./musicstring.js";
import { parsePath, type PathT } from "./path.js";
import { barEvents, expandBarEntries, sectionBarLengths, customModNames, partById, type Song } from "./song.js";
import { parsePitch, pitchToString, transposePitch, keyFifths, midiOf, spellMidi } from "./pitch.js";
import { parseChordSymbol } from "./chord.js";
import { LETTERS } from "./pitch.js";

export interface OpProblem {
  code: string;
  path: string; // relative to the scope: "keys/bar 3", "lyrics/vox/bar 2"
  message: string;
}

type BarValue = string | { events: Ev[] };

function updatedBar(original: BarValue | undefined, update: BarValue | Ev[], length: Frac, kind: "part" | "chords"): BarValue {
  if (!Array.isArray(update)) return update;
  const expanded = { ...(typeof original === "object" ? original : {}), events: update };
  return hasExtensionData(expanded) ? expanded : printBar(update, length, kind) ?? expanded;
}

export class SectionEditor {
  readonly lengths: Frac[];
  readonly opts: { customMods: Set<string> };
  constructor(
    readonly song: Song,
    readonly section: any,
    startMeter: any,
    readonly key: any,
  ) {
    this.lengths = sectionBarLengths(section, startMeter).lengths;
    this.opts = { customMods: customModNames(song) };
  }

  barLength(bar: number): Frac {
    return this.lengths[bar] ?? this.lengths[this.lengths.length - 1];
  }

  /** Per-bar values of a part, shorthands expanded. Index 0 is the pickup (or undefined). */
  partBars(partId: string): (string | { events: Ev[] })[] | null {
    const pe = this.section.parts?.[partId];
    if (pe === undefined) return null;
    if (pe === "tacet") return null;
    const { entries } = expandBarEntries(pe.bars ?? []);
    return [pe.pickup, ...entries.map((e) => e.value)];
  }

  readBar(partId: string, bar: number): Ev[] | null {
    const pe = this.section.parts?.[partId];
    if (pe === undefined) return null;
    if (pe === "tacet") return [{ type: "rest", at: "0", dur: this.barLength(bar).toString(), voice: 1 }];
    const values = this.partBars(partId)!;
    const v = values[bar];
    if (v === undefined) return null;
    const r = barEvents(v, "part", this.barLength(bar), this.opts);
    if (r.problems.length) return null;
    return r.events;
  }

  writeBars(partId: string, updates: Map<number, Ev[] | BarValue>) {
    const pe = this.section.parts[partId];
    const values = this.partBars(partId)!;
    for (const [bar, evs] of updates) {
      values[bar] = updatedBar(values[bar], evs, this.barLength(bar), "part");
    }
    const [pickup, ...bars] = values;
    if (pickup !== undefined) pe.pickup = pickup;
    pe.bars = bars;
  }

  readChords(bar: number): Ev[] | null {
    const c = this.section.chords;
    const v = bar === 0 ? (Array.isArray(c) ? undefined : c?.pickup) : Array.isArray(c) ? c[bar - 1] : c?.bars?.[bar - 1];
    if (v === undefined) return null;
    const r = barEvents(v, "chords", this.barLength(bar), this.opts);
    return r.problems.length ? null : r.events;
  }

  writeChords(bar: number, evs: Ev[] | BarValue) {
    const c = this.section.chords;
    const previous = Array.isArray(c) ? c[bar - 1] : bar === 0 ? c.pickup : c.bars[bar - 1];
    const text = updatedBar(previous, evs, this.barLength(bar), "chords");
    if (Array.isArray(c)) c[bar - 1] = text;
    else if (bar === 0) c.pickup = text;
    else c.bars[bar - 1] = text;
  }
}

function barRange(p: PathT, ed: SectionEditor): number[] {
  if (p.bars === "pickup") return [0];
  if (p.bars) {
    const out: number[] = [];
    for (let b = p.bars.from; b <= p.bars.to; b++) out.push(b);
    return out;
  }
  const out: number[] = [];
  if (ed.section.pickup) out.push(0);
  for (let b = 1; b <= ed.section.bars; b++) out.push(b);
  return out;
}

export function targetParts(p: PathT, song: Song): string[] {
  const parts: any[] = song.parts ?? [];
  const t = p.track;
  if (!t || t.kind === "all") return parts.map((x) => x.id);
  if (t.kind === "part") return [t.part!];
  if (t.kind === "set") return t.parts!;
  if (t.kind === "filter") {
    const [k, v] = t.filter!.split("=");
    const re = new RegExp("^" + v.replace(/\./g, "\\.").replace(/\*/g, ".*") + "$");
    return parts.filter((x) => re.test(String(x[k] ?? ""))).map((x) => x.id);
  }
  return [];
}

function pathText(p: PathT, part?: string, bar?: number): string {
  const segs: string[] = [];
  if (p.track?.kind === "chords") segs.push("chords");
  else if (p.track?.kind === "lyrics") segs.push("lyrics", p.track.part!);
  else if (part) segs.push(part);
  if (bar !== undefined) segs.push(bar === 0 ? "pickup" : `bar ${bar}`);
  else if (p.bars === "pickup") segs.push("pickup");
  else if (p.bars) segs.push(p.bars.from === p.bars.to ? `bar ${p.bars.from}` : `bar ${p.bars.from}-${p.bars.to}`);
  if (p.point !== undefined) segs.push(`@${p.point}`);
  if (p.voice && p.voice !== 1) segs.push(`v${p.voice}`);
  return segs.join("/");
}

export function matchFilter(e: Ev, filter: string | undefined): boolean {
  if (!filter) return true;
  let m: RegExpExecArray | null;
  if ((m = /^pitch(>=|<=|!=|=|<|>)(.+)$/.exec(filter))) {
    const ps = e.type === "note" ? [e.pitch!] : e.type === "chord" ? e.pitches! : [];
    if (!ps.length) return false;
    const ref = midiOf(m[2]);
    return ps.some((x) => {
      const v = midiOf(x);
      return { ">=": v >= ref, "<=": v <= ref, "!=": v !== ref, "=": v === ref, "<": v < ref, ">": v > ref }[m![1]]!;
    });
  }
  if ((m = /^mod=(.+)$/.exec(filter))) return !!e.mods && m[1] in e.mods;
  if ((m = /^type=(.+)$/.exec(filter))) return e.type === m[1];
  if ((m = /^tag=(.+)$/.exec(filter))) return e.tag === m[1];
  if ((m = /^voice=([0-9]+)$/.exec(filter))) return (e.voice ?? 1) === Number(m[1]);
  return false;
}

/** Parses an operation's music-string payload into a sequence of events relative to 0. */
function parseSequence(ed: SectionEditor, text: any, span: Frac): { events: Ev[]; error?: string } {
  if (typeof text === "string") {
    if (text.trim() === "R") return { events: [{ type: "rest", at: "0", dur: span.toString(), voice: 1 }] };
    const r = parseBar(text, "part", span, ed.opts);
    if (r.problems.length) return { events: [], error: r.problems[0].message };
    return { events: r.events };
  }
  if (text && Array.isArray(text.events)) return { events: text.events.map((e: Ev) => ({ ...e, voice: e.voice ?? 1 })) };
  return { events: [], error: "Expected a music string or an expanded bar." };
}

function seqLength(events: Ev[]): Frac {
  let t = Frac.ZERO;
  for (const e of events) if (e.type !== "dynamic" && e.dur !== "grace" && (e.voice ?? 1) === 1) t = t.add(Frac.parse(e.dur!));
  return t;
}

function findEvent(evs: Ev[], at: string, voice: number): number {
  return evs.findIndex((e) => (e.voice ?? 1) === voice && e.at === at && e.type !== "dynamic" && e.dur !== "grace");
}

/** Applies one operation to the section copy. Returns problems; on problems the copy may be partly changed. */
export function applyOp(song: Song, ed: SectionEditor, op: any, relTarget: string): OpProblem[] {
  const p = parsePath(relTarget, true);
  if (!p) return [{ code: "E-SYNTAX", path: relTarget, message: `Malformed target "${relTarget}".` }];
  const problems: OpProblem[] = [];
  const sec = ed.section;
  const bad = (code: string, path: string, message: string) => problems.push({ code, path, message });

  // Validate bars against the section
  if (p.bars && p.bars !== "pickup" && p.bars.to > sec.bars) {
    bad("E-REF", pathText(p, p.track?.part), `The section has ${sec.bars} bars.`);
    return problems;
  }
  if (p.bars === "pickup" && !sec.pickup) {
    bad("E-REF", pathText(p, p.track?.part), "The section has no pickup.");
    return problems;
  }

  if (op.op === "lyrics") {
    const part = p.track?.kind === "lyrics" ? p.track.part! : p.track?.part;
    if (!part || !partById(song, part)) {
      bad("E-REF", relTarget, `No part "${part}".`);
      return problems;
    }
    sec.lyrics = sec.lyrics ?? {};
    const cur = sec.lyrics[part] ?? {};
    let bars: string[] = [...op.bars];
    // A bar range in the target replaces just those bars (§15.2); without one, the whole lyric line.
    if (p.bars && p.bars !== "pickup") {
      const from = p.bars.from;
      const to = p.bars.to ?? from;
      if (bars.length !== to - from + 1) {
        bad("E-REF", relTarget, `The target covers ${to - from + 1} bar${to === from ? "" : "s"}; the operation gives ${bars.length}.`);
        return problems;
      }
      const old: string[] = Array.isArray(cur.bars) ? [...cur.bars] : [];
      while (old.length < to) old.push("");
      old.splice(from - 1, bars.length, ...bars);
      bars = old;
    }
    const next: any = { ...cur, bars };
    if (op.pickup !== undefined) next.pickup = op.pickup;
    sec.lyrics[part] = next;
    return problems;
  }

  if (p.track?.kind === "chords") {
    const bars = barRange(p, ed);
    if (op.op === "replace") {
      const withs = Array.isArray(op.with) ? op.with : [op.with];
      if (p.point === undefined) {
        if (withs.length !== bars.length) return [{ code: "E-REF", path: pathText(p), message: "Bar count does not match the target range." }];
        bars.forEach((b, i) => ed.writeChords(b, withs[i]));
        return problems;
      }
    }
    if (op.op === "transpose" || op.op === "octave") {
      const by = op.op === "octave" ? 12 * op.by : op.by;
      for (const b of bars) {
        const evs = ed.readChords(b);
        if (!evs) continue;
        for (const e of evs) if (e.symbol && e.symbol !== "N.C.") e.symbol = transposeSymbol(e.symbol, by, keyFifths(ed.key));
        ed.writeChords(b, evs);
      }
      return problems;
    }
    bad("E-REF", pathText(p), `"${op.op}" does not apply to the harmony track here.`);
    return problems;
  }

  const parts = targetParts(p, song);
  for (const pid of parts) {
    if (!partById(song, pid) || sec.parts?.[pid] === undefined) {
      bad("E-REF", pathText(p, pid), `No part "${pid}" in this section.`);
    }
  }
  if (problems.length) return problems;
  if (parts.length === 0) {
    bad("E-REF", relTarget, "The selector matches nothing.");
    return problems;
  }

  for (const pid of parts) {
    const pe = sec.parts[pid];
    // ---- whole-part operations ----
    if (op.op === "tacet") {
      if (p.bars) {
        const updates = new Map<number, Ev[]>();
        for (const b of barRange(p, ed)) updates.set(b, [{ type: "rest", at: "0", dur: ed.barLength(b).toString(), voice: 1 }]);
        if (pe === "tacet") continue;
        ed.writeBars(pid, updates);
      } else sec.parts[pid] = "tacet";
      continue;
    }
    if (op.op === "set" || op.op === "unset" || op.op === "humanize") {
      if (!p.bars && p.point === undefined) {
        if (pe === "tacet") continue;
        pe.defaults = pe.defaults ?? {};
        if (op.op === "set") {
          for (const k of ["dynamics", "pattern", "voicing"]) if (op[k] !== undefined) pe.defaults[k] = op[k];
          if (op.render) Object.assign(pe.defaults, op.render);
          if (op.mods) {
            const updates = new Map<number, Ev[]>();
            for (const b of barRange(p, ed)) {
              const evs = ed.readBar(pid, b);
              if (!evs) continue;
              for (const e of evs) if (e.type !== "dynamic" && e.type !== "rest") e.mods = { ...e.mods, ...op.mods };
              updates.set(b, evs);
            }
            ed.writeBars(pid, updates);
          }
        } else if (op.op === "unset") {
          for (const k of op.keys ?? []) delete pe.defaults[k];
        } else pe.defaults.humanize = op.amount;
        if (Object.keys(pe.defaults).length === 0) delete pe.defaults;
        continue;
      }
    }
    if (pe === "tacet") {
      bad("E-REF", pathText(p, pid), `${pid} is tacet in this section.`);
      continue;
    }

    const bars = barRange(p, ed);
    if (op.op === "replace" && p.point === undefined) {
      const withs = Array.isArray(op.with) ? op.with : [op.with];
      const { entries } = expandBarEntries(withs.filter((w: any) => typeof w !== "string" || !/^R\*|^%/.test(w)).length === withs.length ? withs : withs);
      if (entries.length !== bars.length) {
        bad("E-REF", pathText(p, pid), `"with" has ${entries.length} bars; the target has ${bars.length}.`);
        continue;
      }
      const updates = new Map<number, Ev[] | BarValue>();
      bars.forEach((b, i) => updates.set(b, entries[i].value));
      ed.writeBars(pid, updates);
      continue;
    }

    const updates = new Map<number, Ev[]>();
    for (const b of bars) {
      const evs = ed.readBar(pid, b);
      if (!evs) {
        bad("E-REF", pathText(p, pid, b), "The bar cannot be read.");
        continue;
      }
      const voice = p.voice ?? 1;
      const selected = (e: Ev) =>
        e.type !== "dynamic" && (p.point === undefined ? (p.voice === undefined || (e.voice ?? 1) === voice) : (e.voice ?? 1) === voice && e.at === p.point) && matchFilter(e, p.filter);

      switch (op.op) {
        case "replace": {
          const idx = findEvent(evs, p.point!, voice);
          if (idx < 0) {
            bad("E-REF", pathText(p, pid, b), `No event starts at ${p.point}.`);
            break;
          }
          const target = evs[idx];
          const span = Frac.parse(target.dur!);
          const seq = parseSequence(ed, op.with, span);
          if (seq.error) {
            bad("E-SYNTAX", pathText(p, pid, b), seq.error);
            break;
          }
          if (!seqLength(seq.events).eq(span)) {
            bad("E-BAR-SUM", pathText(p, pid, b), `The replacement lasts ${seqLength(seq.events)}; the event lasts ${span}.`);
            break;
          }
          const base = Frac.parse(target.at);
          const placed = seq.events.map((e) => orderEventKeys({ ...e, at: base.add(Frac.parse(e.at)).toString(), voice }));
          evs.splice(idx, 1, ...placed);
          updates.set(b, evs);
          break;
        }
        case "insert": {
          if (p.point === undefined) {
            bad("E-REF", pathText(p, pid, b), "insert needs a point target.");
            break;
          }
          const seq = parseSequence(ed, op.events, Frac.ONE);
          if (seq.error) {
            bad("E-SYNTAX", pathText(p, pid, b), seq.error);
            break;
          }
          const start = Frac.parse(p.point);
          const end = start.add(seqLength(seq.events));
          // the span must be rest in this voice
          const vEvs = evs.filter((e) => (e.voice ?? 1) === voice && e.type !== "dynamic");
          const covered = vEvs.filter((e) => Frac.parse(e.at).lt(end) && Frac.parse(e.at).add(Frac.parse(e.dur === "grace" ? "0" : e.dur!)).gt(start));
          if (covered.some((e) => e.type !== "rest") || covered.length === 0) {
            bad("E-REF", pathText(p, pid, b), "insert must replace rest.");
            break;
          }
          const keep = evs.filter((e) => !covered.includes(e));
          const first = covered[0];
          const last = covered[covered.length - 1];
          const fs = Frac.parse(first.at);
          const le = Frac.parse(last.at).add(Frac.parse(last.dur!));
          if (fs.lt(start)) keep.push({ type: "rest", at: fs.toString(), dur: start.sub(fs).toString(), voice });
          for (const e of seq.events) keep.push(orderEventKeys({ ...e, at: start.add(Frac.parse(e.at)).toString(), voice }));
          if (le.gt(end)) keep.push({ type: "rest", at: end.toString(), dur: le.sub(end).toString(), voice });
          updates.set(b, keep);
          break;
        }
        case "delete": {
          let any = false;
          for (let i = 0; i < evs.length; i++) {
            const e = evs[i];
            if (selected(e) && e.type !== "rest") {
              evs[i] = { type: "rest", at: e.at, dur: e.dur === "grace" ? "0" : e.dur, voice: e.voice ?? 1 };
              any = true;
            }
          }
          if (p.point !== undefined && !any) bad("E-REF", pathText(p, pid, b), `No event starts at ${p.point}.`);
          updates.set(b, evs.filter((e) => e.dur !== "0"));
          break;
        }
        case "tag":
        case "untag": {
          const idx = p.point !== undefined ? findEvent(evs, p.point, voice) : -1;
          if (idx < 0) {
            bad("E-REF", pathText(p, pid, b), "tag needs an event target.");
            break;
          }
          if (op.op === "tag") evs[idx].tag = op.name;
          else if (evs[idx].tag === op.name) delete evs[idx].tag;
          else bad("E-REF", pathText(p, pid, b), `The event has no tag "${op.name}".`);
          updates.set(b, evs);
          break;
        }
        case "fingering": {
          const toPos = (x: any): Position | null => {
            if (x === null) return null;
            if (typeof x === "string") {
              const m = /^s([0-9]+)f([0-9]+)$/.exec(x);
              return m ? { string: Number(m[1]), fret: Number(m[2]) } : null;
            }
            return { string: x.string, fret: x.fret };
          };
          let n = 0;
          for (const e of evs) {
            if (!selected(e)) continue;
            if (e.type === "note") {
              const pos = Array.isArray(op.positions) ? toPos(op.positions[0]) : toPos(op.positions);
              if (pos) e.position = pos;
              else delete e.position;
              n++;
            } else if (e.type === "chord") {
              if (op.positions === null) delete e.positions;
              else e.positions = (Array.isArray(op.positions) ? op.positions : [op.positions]).map(toPos);
              n++;
            }
          }
          if (n === 0) bad("E-REF", pathText(p, pid, b), "No note or chord matches.");
          updates.set(b, evs);
          break;
        }
        case "transpose":
        case "octave":
        case "invert": {
          const fifths = keyFifths(ed.key);
          for (const e of evs) {
            if (!selected(e)) continue;
            const move = (s: string) => {
              const pp = parsePitch(s)!;
              if (op.op === "invert") {
                const pivot = midiOf(op.around);
                const target = 2 * pivot - midiOf(pp);
                return pitchToString(spellMidi(target, fifths));
              }
              const by = op.op === "octave" ? 12 * op.by : op.by;
              const spelling = op.op === "octave" ? "keep" : op.spelling ?? "key";
              return pitchToString(transposePitch(pp, by, spelling, fifths));
            };
            if (e.type === "note") {
              e.pitch = move(e.pitch!);
              delete e.position;
            } else if (e.type === "chord") {
              e.pitches = e.pitches!.map(move);
              delete e.positions;
            } else if (e.type === "symbol" && op.op !== "invert") {
              e.symbol = transposeSymbol(e.symbol!, op.op === "octave" ? 0 : op.by, fifths);
            }
          }
          updates.set(b, evs);
          break;
        }
        case "retrograde": {
          const voices = [...new Set(evs.map((e) => e.voice ?? 1))];
          const out: Ev[] = [];
          for (const v of voices) {
            const vs = evs.filter((e) => (e.voice ?? 1) === v && e.type !== "dynamic").reverse();
            let t = Frac.ZERO;
            for (const e of vs) {
              out.push({ ...e, at: t.toString() });
              t = t.add(Frac.parse(e.dur === "grace" ? "0" : e.dur!));
            }
          }
          updates.set(b, out);
          break;
        }
        case "set": {
          // bar- or event-level set: dynamics as a mark at the start, mods merged into events
          if (op.dynamics) {
            const at = p.point ?? "0";
            evs.unshift({ type: "dynamic", at, voice, mark: op.dynamics });
          }
          for (const e of evs) {
            if (!selected(e) || e.type === "rest") continue;
            if (op.mods) e.mods = { ...e.mods, ...op.mods };
            if (op.pattern && e.type === "symbol") e.mods = { ...e.mods, pattern: op.pattern };
            if (op.voicing && e.type === "symbol") e.mods = { ...e.mods, voicing: op.voicing };
          }
          updates.set(b, evs);
          break;
        }
        case "unset": {
          for (const e of evs) {
            if (!selected(e) || !e.mods) continue;
            for (const k of op.keys ?? []) delete e.mods[k];
            if (Object.keys(e.mods).length === 0) delete e.mods;
          }
          updates.set(b, evs);
          break;
        }
        default:
          bad("E-SCHEMA", pathText(p, pid, b), `The operation "${op.op}" is not implemented in this version of the reference library.`);
      }
    }
    if (updates.size) ed.writeBars(pid, updates);
  }
  return problems;
}

function transposeSymbol(sym: string, by: number, fifths: number): string {
  const c = parseChordSymbol(sym);
  if (!c || c.nc) return sym;
  const mv = (pc: string) => {
    const p = parsePitch(pc + "4")!;
    const t = transposePitch(p, by, "key", fifths);
    return t.letter + t.acc;
  };
  const root = mv(c.root!);
  const rest = sym.slice(c.root!.length, c.bass ? sym.lastIndexOf("/") : undefined);
  return root + rest + (c.bass ? "/" + mv(c.bass) : "");
}

export { LETTERS };
