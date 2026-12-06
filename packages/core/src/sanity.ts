// Validation stage 6, musical sanity (§18.4), and the §8.2 rule against duplicate section events.
// Everything here is a warning except the duplicate-event check.
import { Frac } from "./fraction.js";
import { type Ev, type Position } from "./musicstring.js";
import { midiOf } from "./pitch.js";
import { parseChordSymbol, chordsMatch } from "./chord.js";
import { spanOk } from "./fingering.js";
import { parsePath } from "./path.js";
import { type Diagnostic, diag } from "./diagnostics.js";
import { pointerToPath } from "./schema.js";
import { resolve } from "./resolve.js";
import { matchFilter, targetParts } from "./ops.js";
import { sectionById, type Song } from "./song.js";

type PathAt = (at: string, voice: number) => string;

const dur = (e: Ev) => (e.dur === undefined || e.dur === "grace" ? Frac.ZERO : Frac.parse(e.dur));
const pitchesOf = (e: Ev): string[] => (e.type === "note" ? [e.pitch!] : e.type === "chord" ? e.pitches! : []);

/**
 * Stage 6 checks on one bar of one part (§18.4): W-STRETCH, W-HARMONY, W-VOICE-OVERLAP and W-TUPLET.
 * `harmony` is the parsed harmony-track bar, or null when there is none.
 */
export function barSanity(evs: Ev[], harmony: Ev[] | null, pathAt: PathAt): Diagnostic[] {
  const out: Diagnostic[] = [];
  const timed = evs.filter((e) => e.type !== "dynamic" && e.dur !== "grace");

  // W-STRETCH: the fixed positions sounding together at each onset span more than §17.3 rule 3 allows.
  const withPos = timed
    .map((e) => ({ e, ps: (e.type === "note" ? [e.position] : e.type === "chord" ? (e.positions ?? []) : []).filter((p): p is Position => !!p && !p.auto) }))
    .filter((x) => x.ps.length);
  const onsets = [...new Set(withPos.map((x) => x.e.at))].sort((a, b) => Frac.parse(a).cmp(Frac.parse(b)));
  for (const t of onsets) {
    const at = Frac.parse(t);
    const sounding = withPos.filter((x) => Frac.parse(x.e.at).le(at) && Frac.parse(x.e.at).add(dur(x.e)).gt(at));
    const ps = sounding.flatMap((x) => x.ps);
    if (!spanOk(ps)) {
      const fretted = ps.filter((p) => p.fret > 0).map((p) => p.fret);
      const starter = sounding.find((x) => x.e.at === t)!.e;
      out.push(
        diag("W-STRETCH", pathAt(t, starter.voice ?? 1), `The fixed positions sounding here span frets ${Math.min(...fretted)}–${Math.max(...fretted)}, wider than ${Math.max(...fretted) > 12 ? 5 : 4} frets (§17.3).`, { stage: 6 }),
      );
    }
  }

  // W-HARMONY: a chord-symbol event names a different chord from the harmony track at its onset.
  if (harmony) {
    for (const e of timed) {
      if (e.type !== "symbol") continue;
      const at = Frac.parse(e.at);
      const h = harmony.find((c) => c.type === "symbol" && Frac.parse(c.at).le(at) && Frac.parse(c.at).add(dur(c)).gt(at));
      if (!h) continue;
      const a = parseChordSymbol(e.symbol!);
      const b = parseChordSymbol(h.symbol!);
      if (a && b && !chordsMatch(a, b)) out.push(diag("W-HARMONY", pathAt(e.at, e.voice ?? 1), `{${e.symbol}} differs from the harmony track's ${h.symbol} at this position.`, { stage: 6 }));
    }
  }

  // W-VOICE-OVERLAP: two voices sound the same pitch at the same time. Reported once per pair, at the later event.
  const pitched = timed.filter((e) => pitchesOf(e).length);
  for (let i = 0; i < pitched.length; i++) {
    for (let j = i + 1; j < pitched.length; j++) {
      const [a, b] = [pitched[i], pitched[j]];
      if ((a.voice ?? 1) === (b.voice ?? 1)) continue;
      const as = Frac.parse(a.at);
      const bs = Frac.parse(b.at);
      if (!(as.lt(bs.add(dur(b))) && bs.lt(as.add(dur(a))))) continue;
      const am = new Set(pitchesOf(a).map(midiOf));
      const shared = pitchesOf(b).find((p) => am.has(midiOf(p)));
      if (shared === undefined) continue;
      const later = bs.gt(as) || (bs.eq(as) && (b.voice ?? 1) > (a.voice ?? 1)) ? b : a;
      const other = later === b ? a : b;
      out.push(diag("W-VOICE-OVERLAP", pathAt(later.at, later.voice ?? 1), `Voices ${other.voice ?? 1} and ${later.voice ?? 1} both sound ${shared} here.`, { stage: 6 }));
    }
  }

  // W-TUPLET: a run of consecutive non-power-of-two durations in a voice that does not add up to a
  // power-of-two length, so it cannot be written as a complete tuplet group (§9.3).
  const voices = new Map<number, Ev[]>();
  for (const e of timed) {
    if (!voices.has(e.voice ?? 1)) voices.set(e.voice ?? 1, []);
    voices.get(e.voice ?? 1)!.push(e);
  }
  for (const list of voices.values()) {
    list.sort((a, b) => Frac.parse(a.at).cmp(Frac.parse(b.at)));
    let run: Ev[] = [];
    const flush = () => {
      if (run.length) {
        const total = run.reduce((s, e) => s.add(dur(e)), Frac.ZERO);
        if (!total.isDyadic())
          out.push(diag("W-TUPLET", pathAt(run[0].at, run[0].voice ?? 1), `${run.length} event${run.length > 1 ? "s" : ""} of tuplet length add${run.length > 1 ? "" : "s"} up to ${total}, which does not complete a beat; the notation may look odd.`, { stage: 6 }));
      }
      run = [];
    };
    for (const e of list) {
      if (dur(e).isDyadic()) flush();
      else run.push(e);
    }
    flush();
  }
  return out;
}

/** Section events (§8.2): two events of the same kind at the same position are an error. */
export function duplicateSectionEvents(section: any, scope: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const seen = new Set<string>();
  for (const e of section?.events ?? []) {
    const kind = ["meter", "key", "tempo"].find((k) => e?.[k] !== undefined);
    if (!kind || !e.at) continue;
    let pos: string;
    try {
      pos = `${e.at.bar}|${Frac.parse(String(e.at.offset ?? "0"))}`;
    } catch {
      continue;
    }
    const k = `${kind}|${pos}`;
    if (seen.has(k)) out.push(diag("E-SCHEMA", scope, `Two ${kind} events at bar ${e.at.bar}, offset ${e.at.offset ?? "0"}; a position holds at most one event of each kind (§8.2).`, { stage: 3 }));
    seen.add(k);
  }
  return out;
}

/**
 * W-EXT-UNKNOWN for every `x-<vendor>` field (§20.1). This reader understands no vendor's extension data;
 * it keeps the field and does not use it. Custom vocabulary names (`x-<vendor>.<name>`) are not fields.
 */
export function extensionFields(song: Song): Diagnostic[] {
  const out: Diagnostic[] = [];
  const walk = (v: any, ptr: string) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${ptr}/${i}`));
    else if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v)) {
        const p = `${ptr}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`;
        if (/^x-[a-z0-9-]+$/.test(k)) {
          const at = ptr === "" ? "the song" : ptr;
          out.push(diag("W-EXT-UNKNOWN", pointerToPath(song, p), `The extension field ${k} (at ${at}) is kept and not used.`, { stage: 6 }));
        } else walk(x, p);
      }
  };
  walk(song, "");
  return out;
}

/** True when a target is a selector (§13.3): a wildcard scope, several parts, or a filter. */
export function isSelector(target: string): boolean {
  const p = parsePath(target);
  if (!p) return false;
  return p.scopeKind === "selector" || (!!p.track && ["all", "set", "filter"].includes(p.track.kind)) || !!p.filter;
}

/** Counts what a read selector matches in the resolved song (§13.3). */
export function selectorMatches(song: Song, target: string): number {
  const p = parsePath(target);
  if (!p) return 0;
  const { resolved } = resolve(song);
  const inScope = (instance: string) => {
    if (p.scopeKind === "instance") return instance === p.scope;
    if (p.scopeKind === "section") return (song.arrangement ?? []).some((i: any) => i.id === instance && i.section === p.scope);
    if (p.scopeKind === "selector") return p.scope === "*" || (song.arrangement ?? []).some((i: any) => i.id === instance && `${i.section}.*` === p.scope);
    return false;
  };
  const parts = targetParts(p, song);
  if (p.scopeKind === "section" && !sectionById(song, p.scope!)) return 0;
  let n = 0;
  for (const b of resolved.bars) {
    if (!inScope(b.instance)) continue;
    if (p.bars === "pickup" && b.sectionBar !== 0) continue;
    if (p.bars && p.bars !== "pickup" && (b.sectionBar < p.bars.from || b.sectionBar > p.bars.to)) continue;
    for (const pid of parts) {
      const entry = b.parts[pid];
      if (!entry) continue;
      const evs: Ev[] = entry.events ?? [];
      if (!p.filter && p.point === undefined) {
        n++;
        continue;
      }
      n += evs.filter((e) => e.type !== "dynamic" && (p.point === undefined || e.at === p.point) && matchFilter({ ...e, tag: e.tag?.split("@")[0] }, p.filter)).length;
    }
  }
  return n;
}
