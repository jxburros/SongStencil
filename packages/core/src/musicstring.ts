// Music strings (§9) ↔ expanded events (§10), and lyric syllable strings (§12.2).
import { Frac } from "./fraction.js";
import { parsePitch, midiOf } from "./pitch.js";
import { parseChordSymbol } from "./chord.js";
import { DRUMS, DRUM_ORDER, DYNAMIC_MARKS, DYNAMIC_LEVELS, MOD_ORDER } from "./vocab.js";

export interface Position {
  string: number;
  fret: number;
  auto?: boolean;
}

export interface Ev {
  type: "note" | "chord" | "rest" | "symbol" | "drum" | "drumset" | "dynamic";
  at: string;
  dur?: string;
  voice?: number;
  pitch?: string;
  pitches?: string[];
  symbol?: string;
  drum?: string;
  drums?: string[];
  mark?: string;
  mods?: Record<string, any>;
  position?: Position;
  positions?: (Position | null)[];
  tag?: string;
  [extra: string]: any;
}

export interface BarProblem {
  code: string;
  message: string;
  voice?: number;
  at?: string;
}

export interface ParseOptions {
  /** Custom modifier names declared in definitions (x-<vendor>.<name>). */
  customMods?: Set<string>;
  /** Drum names remapped by a custom kit are still the §9.7 names, so no option is needed for drums. */
}

const SLUG = /^[a-z][a-z0-9_-]{0,47}$/;

function splitTokens(text: string): string[] | null {
  const out: string[] = [];
  let cur = "";
  let depth = 0;
  for (const ch of text) {
    if (ch === "[") depth++;
    if (ch === "]") depth--;
    if (depth < 0) return null;
    if (ch === " " && depth === 0) {
      if (cur) out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (depth !== 0) return null;
  if (cur) out.push(cur);
  return out;
}

function parseModValue(raw: string): any {
  if (raw.includes(">")) return raw.split(">").map((p) => (/^-?[0-9]+$/.test(p) ? Number(p) : p));
  if (/^-?[0-9]+$/.test(raw)) return Number(raw);
  return raw;
}

function parsePositionText(text: string): Position | null {
  const m = /^@s([0-9]+)f([0-9]+)(\?)?$/.exec(text);
  if (!m) return null;
  const p: Position = { string: Number(m[1]), fret: Number(m[2]) };
  if (m[3]) p.auto = true;
  return p;
}

interface TokenResult {
  ev?: Omit<Ev, "at">;
  problem?: BarProblem;
}

function parseEventToken(tok: string, kind: "part" | "chords", opts: ParseOptions): TokenResult {
  const err = (message: string, code = "E-SYNTAX"): TokenResult => ({ problem: { code, message } });
  let i = 0;
  let body: string;
  if (tok[0] === "[" || tok[0] === "{") {
    const close = tok[0] === "[" ? "]" : "}";
    const j = tok.indexOf(close);
    if (j < 0) return err(`Unclosed ${tok[0]} in "${tok}".`);
    body = tok.slice(0, j + 1);
    i = j + 1;
  } else {
    const j = tok.indexOf(":");
    if (j < 0) return err(`"${tok}" has no duration.`);
    body = tok.slice(0, j);
    i = j;
  }
  if (tok[i] !== ":") return err(`"${tok}" has no duration.`);
  i++;
  const dm = /^(grace|[0-9]+(?:\/[0-9]+)?)/.exec(tok.slice(i));
  if (!dm) {
    if (/^[0-9.\-+]/.test(tok.slice(i))) return err(`"${tok}" has a malformed duration.`, "E-FRACTION");
    return err(`"${tok}" has no duration.`);
  }
  let dur = dm[1];
  i += dur.length;
  if (dur !== "grace") {
    try {
      const f = Frac.parse(dur);
      if (f.isZero()) return err(`"${tok}" has a zero duration.`, "E-FRACTION");
      dur = f.toString();
    } catch {
      return err(`"${tok}" has a malformed duration.`, "E-FRACTION");
    }
    if (/^[.0-9]/.test(tok.slice(i))) return err(`"${tok}" has a malformed duration.`, "E-FRACTION");
  }
  let mods: Record<string, any> | undefined;
  if (tok[i] === "(") {
    const j = tok.indexOf(")", i);
    if (j < 0) return err(`Unclosed modifier list in "${tok}".`);
    mods = {};
    for (const part of tok.slice(i + 1, j).split(",")) {
      if (!part) return err(`Empty modifier in "${tok}".`);
      const eq = part.indexOf("=");
      const name = eq < 0 ? part : part.slice(0, eq);
      const value = eq < 0 ? true : parseModValue(part.slice(eq + 1));
      if (!/^(x-[a-z0-9-]+\.)?[a-z][a-zA-Z0-9-]*$/.test(name)) return err(`Malformed modifier "${part}".`);
      if (!MOD_ORDER.includes(name) && !(opts.customMods?.has(name))) {
        return { problem: { code: "E-VOCAB", message: `Unknown modifier "${name}".` } };
      }
      if (name === "dyn" && !DYNAMIC_LEVELS.includes(String(value))) return { problem: { code: "E-VOCAB", message: `Unknown dynamic "${value}".` } };
      mods[name] = value;
    }
    i = j + 1;
  }
  let position: Position | undefined;
  const pm = /^@s[0-9]+f[0-9]+\??/.exec(tok.slice(i));
  if (pm) {
    position = parsePositionText(pm[0])!;
    i += pm[0].length;
  }
  let tag: string | undefined;
  if (tok[i] === "#") {
    tag = tok.slice(i + 1);
    if (!SLUG.test(tag) || tag.startsWith("x-")) return err(`Malformed tag "#${tag}".`);
    i = tok.length;
  }
  if (i !== tok.length) return err(`Unexpected text "${tok.slice(i)}" in "${tok}".`);

  const ev: any = {};
  if (kind === "chords") {
    if (body.startsWith("{") || body.startsWith("[")) return err(`The harmony track uses bare chord symbols: "${tok}".`);
    if (!parseChordSymbol(body)) return err(`Unknown chord symbol "${body}".`, "E-VOCAB");
    ev.type = "symbol";
    ev.symbol = body;
  } else if (body === "R") {
    ev.type = "rest";
  } else if (body.startsWith("{")) {
    const sym = body.slice(1, -1);
    if (!parseChordSymbol(sym) || sym === "N.C.") return { problem: { code: "E-VOCAB", message: `Unknown chord symbol "${sym}".` } };
    ev.type = "symbol";
    ev.symbol = sym;
  } else if (body.startsWith("[")) {
    const inner = body.slice(1, -1).split(" ").filter(Boolean);
    if (inner.length === 0) return err(`Empty set "${body}".`);
    if (inner.every((t) => DRUMS[t] !== undefined)) {
      ev.type = "drumset";
      ev.drums = inner;
    } else {
      const pitches: string[] = [];
      const positions: (Position | null)[] = [];
      for (const t of inner) {
        const at = t.indexOf("@");
        const p = at < 0 ? t : t.slice(0, at);
        if (!parsePitch(p)) {
          if (/^[a-z]/.test(p)) return { problem: { code: "E-VOCAB", message: `Unknown drum "${p}".` } };
          return err(`"${p}" is not a pitch.`);
        }
        const m = midiOf(p);
        if (m < 0 || m > 127) return { problem: { code: "E-PITCH-RANGE", message: `${p} is outside MIDI 0–127.` } };
        pitches.push(p);
        if (at >= 0) {
          const pos = parsePositionText(t.slice(at));
          if (!pos) return err(`Malformed position in "${t}".`);
          positions.push(pos);
        } else positions.push(null);
      }
      ev.type = "chord";
      ev.pitches = pitches;
      if (positions.some((p) => p)) ev.positions = positions;
    }
  } else if (parsePitch(body)) {
    const m = midiOf(body);
    if (m < 0 || m > 127) return { problem: { code: "E-PITCH-RANGE", message: `${body} is outside MIDI 0–127.` } };
    ev.type = "note";
    ev.pitch = body;
  } else if (DRUMS[body] !== undefined) {
    ev.type = "drum";
    ev.drum = body;
  } else if (/^[a-z][a-z0-9.]*$/.test(body)) {
    return { problem: { code: "E-VOCAB", message: `Unknown drum "${body}".` } };
  } else {
    return err(`"${body}" is not a pitch, chord, rest or drum.`);
  }
  ev.dur = dur;
  if (mods) ev.mods = mods;
  if (position) {
    if (ev.type !== "note") return err(`Only a note takes a position after its modifiers: "${tok}".`);
    ev.position = position;
  }
  if (tag) ev.tag = tag;
  return { ev };
}

export interface ParsedBar {
  events: Ev[];
  problems: BarProblem[];
}

/**
 * Parses one music string. `barLength` is needed for the whole-bar rest `R`.
 * Problems are grammar problems (stage 3); bar sums are checked separately (checkBarSums).
 */
export function parseBar(text: string, kind: "part" | "chords", barLength: Frac, opts: ParseOptions = {}): ParsedBar {
  const problems: BarProblem[] = [];
  if (typeof text !== "string") return { events: [], problems: [{ code: "E-SYNTAX", message: "A bar must be a string." }] };
  if (text !== text.trim() || text.length === 0) {
    if (text.trim().length === 0) return { events: [], problems: [{ code: "E-SYNTAX", message: "Empty bar." }] };
  }
  if (kind === "part" && text.trim() === "R") {
    return { events: [{ type: "rest", at: "0", dur: barLength.toString(), voice: 1 }], problems };
  }
  const voices = text.trim().split(/ +\/\/ +/);
  const events: Ev[] = [];
  voices.forEach((vtext, vi) => {
    const voice = vi + 1;
    const toks = splitTokens(vtext.trim());
    if (!toks || toks.length === 0) {
      problems.push({ code: "E-SYNTAX", message: `Voice ${voice} cannot be read.`, voice });
      return;
    }
    let at = Frac.ZERO;
    const pendingDyn: Ev[] = [];
    for (const tok of toks) {
      if (tok === "//") {
        problems.push({ code: "E-SYNTAX", message: "Voices are separated by ' // '.", voice });
        continue;
      }
      if (tok.startsWith("!")) {
        const mark = tok.slice(1);
        if (kind === "chords") {
          problems.push({ code: "E-SYNTAX", message: "The harmony track has no dynamics.", voice });
          continue;
        }
        if (!DYNAMIC_MARKS.includes(mark)) {
          problems.push({ code: "E-VOCAB", message: `Unknown dynamic mark "${tok}".`, voice });
          continue;
        }
        const d: Ev = { type: "dynamic", at: "", voice, mark };
        pendingDyn.push(d);
        events.push(d);
        continue;
      }
      const r = parseEventToken(tok, kind, opts);
      if (r.problem) {
        problems.push({ ...r.problem, voice, at: at.toString() });
        continue;
      }
      const ev = { type: r.ev!.type, at: at.toString(), ...r.ev, voice } as Ev;
      // keep key order: type, at, dur, ...
      for (const d of pendingDyn) d.at = at.toString();
      pendingDyn.length = 0;
      events.push(ev);
      if (ev.dur !== "grace") at = at.add(Frac.parse(ev.dur!));
    }
    for (const d of pendingDyn) d.at = at.toString();
  });
  return { events: events.map(orderEventKeys), problems };
}

const EVENT_KEY_ORDER = ["type", "at", "dur", "pitch", "pitches", "symbol", "drum", "drums", "mark", "voice", "mods", "position", "positions", "voicing", "voicingAuto", "tag"];

export function orderEventKeys(ev: Ev): Ev {
  const out: any = {};
  for (const k of EVENT_KEY_ORDER) if (ev[k] !== undefined) out[k] = ev[k];
  for (const k of Object.keys(ev)) if (!(k in out)) out[k] = ev[k];
  return out;
}

/** Sum of durations per voice (grace and dynamics add nothing). */
export function voiceSums(events: Ev[]): Map<number, Frac> {
  const out = new Map<number, Frac>();
  for (const e of events) {
    const v = e.voice ?? 1;
    if (!out.has(v)) out.set(v, Frac.ZERO);
    if (e.type === "dynamic" || e.dur === "grace") continue;
    out.set(v, out.get(v)!.add(Frac.parse(e.dur!)));
  }
  return out;
}

/** Converts an expanded bar object ({ events: [...] }) to events with explicit voices. */
export function expandedBarEvents(bar: { events: Ev[] }): Ev[] {
  return bar.events.map((e) => orderEventKeys({ ...e, voice: e.voice ?? 1 }));
}

/** Checks that each voice's events are contiguous, then rebuilds `at` values (used for expanded bars). */
export function contiguityProblems(events: Ev[]): BarProblem[] {
  const byVoice = new Map<number, Ev[]>();
  for (const e of events) {
    if (e.type === "dynamic") continue;
    const v = e.voice ?? 1;
    if (!byVoice.has(v)) byVoice.set(v, []);
    byVoice.get(v)!.push(e);
  }
  const problems: BarProblem[] = [];
  for (const [voice, evs] of byVoice) {
    const sorted = [...evs].sort((a, b) => Frac.parse(a.at).cmp(Frac.parse(b.at)));
    let t = Frac.ZERO;
    for (const e of sorted) {
      const at = Frac.parse(e.at);
      if (!at.eq(t)) {
        problems.push({ code: "E-BAR-SUM", message: `Voice ${voice} has a ${at.gt(t) ? "gap" : "overlap"} at ${t}.`, voice, at: t.toString() });
        break;
      }
      if (e.dur !== "grace") t = t.add(Frac.parse(e.dur!));
    }
  }
  return problems;
}

// ---- Printing ----

function printMods(mods: Record<string, any> | undefined): string {
  if (!mods) return "";
  const names = Object.keys(mods);
  if (names.length === 0) return "";
  const std = MOD_ORDER.filter((m) => m in mods);
  const custom = names.filter((n) => !MOD_ORDER.includes(n)).sort();
  const parts = [...std, ...custom].map((n) => {
    const v = mods[n];
    if (v === true) return n;
    if (Array.isArray(v)) return `${n}=${v.join(">")}`;
    return `${n}=${v}`;
  });
  return `(${parts.join(",")})`;
}

function printPos(p: Position | null | undefined): string {
  if (!p) return "";
  return `@s${p.string}f${p.fret}${p.auto ? "?" : ""}`;
}

function printDur(d: string): string {
  return d === "grace" ? d : Frac.parse(d).toString();
}

export function printToken(e: Ev, kind: "part" | "chords" = "part"): string {
  if (e.type === "dynamic") return `!${e.mark}`;
  let body: string;
  switch (e.type) {
    case "note":
      body = e.pitch!;
      break;
    case "rest":
      body = "R";
      break;
    case "symbol":
      body = kind === "chords" ? e.symbol! : `{${e.symbol}}`;
      break;
    case "drum":
      body = e.drum!;
      break;
    case "drumset":
      body = `[${[...e.drums!].sort((a, b) => DRUM_ORDER.indexOf(a) - DRUM_ORDER.indexOf(b)).join(" ")}]`;
      break;
    case "chord": {
      const idx = e.pitches!.map((_, i) => i).sort((a, b) => midiOf(e.pitches![a]) - midiOf(e.pitches![b]) || a - b);
      body = `[${idx.map((i) => e.pitches![i] + printPos(e.positions?.[i])).join(" ")}]`;
      break;
    }
    default:
      body = "?";
  }
  const tag = e.tag ? `#${e.tag}` : "";
  return `${body}:${printDur(e.dur!)}${printMods(e.mods)}${printPos(e.position)}${tag}`;
}

/** Vendor fields on bars, events and positions have no spelling in a music string. */
export function hasExtensionData(value: unknown): boolean {
  return value !== null && typeof value === "object" &&
    Object.entries(value).some(([key, child]) => /^x-[a-z0-9-]+$/.test(key) || hasExtensionData(child));
}

/** Prints the canonical music string of a bar (§19.2). Returns null when a voice has gaps or overlaps. */
export function printBar(events: Ev[], barLength: Frac, kind: "part" | "chords" = "part"): string | null {
  if (hasExtensionData(events) || contiguityProblems(events).length) return null;
  const voices = [...new Set(events.map((e) => e.voice ?? 1))].sort((a, b) => a - b);
  if (
    kind === "part" &&
    voices.length === 1 &&
    voices[0] === 1 &&
    events.length === 1 &&
    events[0].type === "rest" &&
    !events[0].mods &&
    !events[0].tag &&
    Frac.parse(events[0].dur!).eq(barLength)
  ) {
    return "R";
  }
  const out: string[] = [];
  for (const v of voices) {
    const evs = events
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => (e.voice ?? 1) === v)
      .sort((a, b) => {
        const c = Frac.parse(a.e.at).cmp(Frac.parse(b.e.at));
        if (c) return c;
        // dynamics and grace notes precede the event at the same offset; otherwise keep order
        const rank = (x: Ev) => (x.type === "dynamic" ? 0 : x.dur === "grace" ? 1 : 2);
        return rank(a.e) - rank(b.e) || a.i - b.i;
      })
      .map(({ e }) => e);
    out.push(evs.map((e) => printToken(e, kind)).join(" "));
  }
  return out.join(" // ");
}

// ---- Lyrics (§12.2) ----

export interface Syllable {
  kind: "syl" | "melisma" | "line" | "stanza";
  text: string;
}

export function parseLyricBar(text: string): { syllables: Syllable[]; problem?: string } {
  const out: Syllable[] = [];
  let i = 0;
  const s = text;
  while (i < s.length) {
    if (s[i] === " ") {
      i++;
      continue;
    }
    if (s[i] === '"') {
      let j = i + 1;
      let raw = '"';
      while (j < s.length && s[j] !== '"') {
        if (s[j] === "\\") {
          raw += s[j] + (s[j + 1] ?? "");
          j += 2;
        } else raw += s[j++];
      }
      if (j >= s.length) return { syllables: out, problem: "Unclosed quoted syllable." };
      raw += '"';
      let t: string;
      try {
        t = JSON.parse(raw);
      } catch {
        return { syllables: out, problem: `Malformed quoted syllable ${raw}.` };
      }
      i = j + 1;
      if (i < s.length && s[i] === "-") {
        t += "-";
        i++;
      }
      out.push({ kind: "syl", text: t });
      continue;
    }
    let j = i;
    while (j < s.length && s[j] !== " ") j++;
    const tok = s.slice(i, j);
    i = j;
    if (tok === "/") out.push({ kind: "line", text: tok });
    else if (tok === "//") out.push({ kind: "stanza", text: tok });
    else if (tok === "_") out.push({ kind: "melisma", text: tok });
    else out.push({ kind: "syl", text: tok });
  }
  return { syllables: out };
}

export function syllableCount(text: string): number {
  return parseLyricBar(text).syllables.filter((s) => s.kind === "syl" || s.kind === "melisma").length;
}

/** Sung onsets of a bar (§12.2): voice-1 notes and chords that are not tie continuations and not cue. */
export function sungOnsets(events: Ev[], tiedIn: Set<string> = new Set()): Ev[] {
  return events.filter(
    (e) =>
      (e.voice ?? 1) === 1 &&
      (e.type === "note" || e.type === "chord") &&
      e.dur !== "grace" &&
      !e.mods?.cue &&
      !tiedIn.has(e.at),
  );
}
