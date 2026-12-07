// Resolver (§8.4, §10.4, §14.1, §16.5, §17): unroll the arrangement, apply overrides and the cascade.
import { Frac } from "./fraction.js";
import { type Ev, type Position, orderEventKeys } from "./musicstring.js";
import { carriedStarts, clone, partById, sectionBarLengths, sectionById, type Song, barEvents, customModNames } from "./song.js";
import { instanceSection, readPart } from "./validate.js";
import { songHash } from "./canonical.js";
import { type Diagnostic, diag } from "./diagnostics.js";
import { partStrings, instrumentInfo, RENDER_KEYS } from "./vocab.js";
import { midiOf, parsePitch, pitchToString, spellMidi, keyFifths } from "./pitch.js";
import { parseChordSymbol, chordsMatch, chordIntervals, chordPitchClasses, type ChordSymbol } from "./chord.js";
import { resolveFingering, type Onset, type Strings, RESOLVER_PROFILE } from "./fingering.js";
import { VOICINGS_0_1 } from "./generated/data.js";
import { fretVoicings, pitchVoicing } from "./voicegen.js";

export interface Selection {
  parts: string[];
  from?: { instance: string; bar?: number };
  to?: { instance: string; bar?: number };
}

export interface ResolveOptions {
  selection?: Selection;
  /** Resolve fingering and voicings: true for every stringed part, or a list of part ids. */
  fingering?: boolean | string[];
}

export interface Inference {
  path: string;
  category: "inferred" | "omitted";
  explanation: string;
}

export interface ResolvedBar {
  songBar: number;
  instance: string;
  sectionBar: number;
  pass: number;
  partial?: boolean;
  meter: any;
  key: any;
  tempo: any;
  events?: any[];
  chords: { at: string; dur: string; symbol: string }[];
  parts: Record<string, any>;
}

export interface Resolved {
  songstencil: string;
  songHash: string;
  partial: boolean;
  selection?: Selection;
  bars: ResolvedBar[];
}

export interface ResolveResult {
  resolved: Resolved;
  diagnostics: Diagnostic[];
  inferences: Inference[];
  fingered: string[];
}

function parsePos(s: string): Position {
  const m = /^s([0-9]+)f([0-9]+)$/.exec(s)!;
  return { string: Number(m[1]), fret: Number(m[2]) };
}

function normTempo(t: any) {
  return t ? { bpm: t.bpm, unit: t.unit ?? "1/4" } : t;
}

export function stringsMidi(s: { tuning: string[]; capo: number; frets: number }): Strings {
  return { tuning: s.tuning.map(midiOf), capo: s.capo, frets: s.frets };
}

/** Voicing ids in the file that match a chord and are playable on the part (§16.5 step 3). */
function fileVoicingMatches(song: Song, chord: ChordSymbol, strings: Strings | null): string[] {
  const defs = song.definitions?.voicings ?? {};
  return Object.keys(defs)
    .filter((id) => !id.startsWith("x-"))
    .sort()
    .filter((id) => {
      const v = defs[id];
      const c = parseChordSymbol(v.chord);
      if (!c || !chordsMatch(c, chord)) return false;
      if (strings) {
        if (!Array.isArray(v.positions)) return false;
        return v.positions.every((p: string) => {
          const q = parsePos(p);
          return q.string <= strings.tuning.length && q.fret + strings.capo <= strings.frets;
        });
      }
      return Array.isArray(v.pitches);
    });
}

/** Default table entries matching a chord on a part (§17.5). */
function tableMatches(part: any, info: any, chord: ChordSymbol, strings: Strings, tuningNames: string[]) {
  const out: { id: string; positions: Position[] }[] = [];
  for (const table of VOICINGS_0_1.tables) {
    if (!table.instruments.includes(info.base)) continue;
    if (JSON.stringify(table.tuning) !== JSON.stringify(tuningNames)) continue;
    for (const v of table.voicings) {
      const c = parseChordSymbol(v.chord);
      if (!c || !chordsMatch(chord, c, -strings.capo)) continue;
      const positions = v.positions.map(parsePos);
      if (positions.every((p: Position) => p.fret + strings.capo <= strings.frets)) out.push({ id: v.id, positions });
    }
  }
  return out;
}

interface InstanceRun {
  inst: any;
  section: any;
  startMeter: any;
  startKey: any;
  startTempo: any;
}

/** Resolves a song (§10.4). The song should already be valid; problems found here are reported, not repaired. */
export function resolve(song: Song, options: ResolveOptions = {}): ResolveResult {
  const diagnostics: Diagnostic[] = [];
  const inferences: Inference[] = [];
  const parts: any[] = song.parts ?? [];
  const bars: ResolvedBar[] = [];
  const starts = carriedStarts(song);
  const fingered = new Set<string>();
  const wantFingering = (pid: string) => options.fingering === true || (Array.isArray(options.fingering) && options.fingering.includes(pid));
  let songBar = 0;
  let tempo = normTempo(song.global?.tempo);
  let key = song.global?.key;

  for (const inst of song.arrangement ?? []) {
    const sec = sectionById(song, inst.section);
    if (!sec) continue;
    const start = starts.get(inst.id)!;
    const run: InstanceRun = { inst, section: sec, startMeter: start.meter, startKey: start.key, startTempo: start.tempo };
    const { section } = instanceSection(song, inst, run.startMeter, run.startKey);
    const { lengths, meters } = sectionBarLengths(section, run.startMeter);
    tempo = normTempo(inst.tempo ?? section.tempo ?? tempo);
    key = inst.key ?? section.key ?? key;
    const sectionBars: number[] = [];
    if (section.pickup) sectionBars.push(0);
    for (let b = 1; b <= section.bars; b++) sectionBars.push(b);

    // per-part bars and cascade
    const partBars = new Map<string, (Ev[] | null)[]>();
    const cascade = new Map<string, any>();
    for (const p of parts) {
      partBars.set(p.id, readPart(song, section, p.id, lengths, inst.id));
      const pe = section.parts?.[p.id];
      const keys: any = {};
      for (const k of RENDER_KEYS) if (p.render?.[k] !== undefined) keys[k] = clone(p.render[k]);
      if (pe && typeof pe === "object" && pe.defaults) for (const k of Object.keys(pe.defaults)) if (k !== "dynamics") keys[k] = clone(pe.defaults[k]);
      const dyn = (pe && typeof pe === "object" && pe.defaults?.dynamics) || song.global?.dynamics || "mf";
      cascade.set(p.id, { keys, dynamics: dyn });
    }

    // chord-symbol voicings and fingering, once per instance (§17.4)
    const voiced = new Map<string, { voicing: string; positions?: Position[]; pitches?: string[]; voicingAuto?: boolean; auto?: boolean }>();
    const notePositions = new Map<string, Position[]>();
    for (const p of parts) {
      const pb = partBars.get(p.id)!;
      const info = instrumentInfo(song, p.instrument);
      const strDef = partStrings(song, p);
      const strings = strDef ? stringsMidi(strDef) : null;
      const onsets: (Onset & { keyId: string; kind: "symbol" | "note" | "chord"; ev: Ev })[] = [];
      const fixedVoicing = new Map<string, any>();
      const generatedFor = new Set<string>();
      sectionBars.forEach((b) => {
        const evs = pb[b];
        if (!evs) return;
        const barStart = sectionBars.slice(0, sectionBars.indexOf(b)).reduce((a, x) => a.add(lengths[x]), Frac.ZERO);
        for (const e of evs) {
          const id = `${b}|${e.voice ?? 1}|${e.at}`;
          const t0 = barStart.add(Frac.parse(e.at));
          const t1 = e.dur && e.dur !== "grace" ? t0.add(Frac.parse(e.dur)) : t0;
          if (e.type === "symbol") {
            const chord = parseChordSymbol(e.symbol!)!;
            const explicit = e.mods?.voicing ?? cascade.get(p.id).keys.voicing;
            const path = `${inst.id}/${p.id}/${b === 0 ? "pickup" : `bar ${b}`}/@${e.at}`;
            if (explicit !== undefined) {
              const def = song.definitions?.voicings?.[explicit];
              if (def) {
                fixedVoicing.set(id, { voicing: explicit, positions: def.positions?.map(parsePos), pitches: def.pitches });
                if (strings && def.positions) onsets.push({ time: t0, voice: e.voice ?? 1, notes: [], voicings: [{ id: explicit, positions: def.positions.map(parsePos) }], end: t1, keyId: id, kind: "symbol", ev: e });
              }
              continue;
            }
            const matches = fileVoicingMatches(song, chord, strings);
            if (matches.length) {
              const def = song.definitions!.voicings![matches[0]];
              fixedVoicing.set(id, { voicing: matches[0], positions: def.positions?.map(parsePos), pitches: def.pitches, voicingAuto: true });
              inferences.push({ path, category: "inferred", explanation: `Voicing ${matches[0]} chosen from definitions for ${e.symbol}.` });
              if (strings && def.positions) onsets.push({ time: t0, voice: e.voice ?? 1, notes: [], voicings: [{ id: matches[0], positions: def.positions.map(parsePos) }], end: t1, keyId: id, kind: "symbol", ev: e });
              continue;
            }
            if (!strings) {
              const v = pitchVoicing(chord, keyFifths(key), info);
              fixedVoicing.set(id, { voicing: v.id, pitches: v.pitches, voicingAuto: true });
              inferences.push({
                path,
                category: "inferred",
                explanation:
                  v.id === "block"
                    ? `Block voicing built from the chord tones of ${e.symbol}.`
                    : v.id === "root"
                      ? `${p.id} plays one note at a time; it plays the ${chord.bass ? "bass" : "root"} of ${e.symbol} (${v.pitches[0]}).`
                      : `Voicing of ${e.symbol} fitted to the range and polyphony of ${info.name}: ${v.pitches.join(" ")}.`,
              });
              continue;
            }
            let candidates = tableMatches(p, info, chord, strings, strDef!.tuning);
            if (!candidates.length) {
              candidates = fretVoicings(chord, strings, info.family);
              if (candidates.length) generatedFor.add(id);
            }
            if (!candidates.length) {
              diagnostics.push(diag("E-UNPLAYABLE", path, `No voicing for ${e.symbol} on ${p.id}; add one to definitions.voicings.`));
              continue;
            }
            onsets.push({ time: t0, voice: e.voice ?? 1, notes: [], voicings: candidates, end: t1, keyId: id, kind: "symbol", ev: e });
          } else if ((e.type === "note" || e.type === "chord") && strings) {
            const pitches = e.type === "note" ? [e.pitch!] : e.pitches!;
            const fixed = e.type === "note" ? [e.position] : e.positions ?? pitches.map(() => null);
            const legato = e.mods?.hammer ? "hammer" : e.mods?.pull ? "pull" : undefined;
            onsets.push({
              time: t0,
              voice: e.voice ?? 1,
              notes: pitches.map((x, i) => ({
                midi: midiOf(x),
                fixed: fixed[i] && !fixed[i]!.auto ? { string: fixed[i]!.string, fret: fixed[i]!.fret } : undefined,
                start: t0,
                end: t1,
                voice: e.voice ?? 1,
                legato: legato as any,
              })),
              keyId: id,
              kind: e.type,
              ev: e,
            });
          }
        }
      });
      for (const [id, v] of fixedVoicing) voiced.set(`${p.id}|${id}`, v);
      const needsResolver = onsets.some((o) => (o.voicings && o.voicings.length > 1) || (o.voicings && !fixedVoicing.has(o.keyId)) || o.notes.some((n) => !n.fixed));
      if (!strings || !wantFingering(p.id) || !onsets.length) continue;
      onsets.sort((a, b) => a.time.cmp(b.time) || a.voice - b.voice);
      const result = resolveFingering(strings, onsets);
      if ("failedAt" in result) {
        const o = onsets[result.failedAt];
        const [b, v, at] = o.keyId.split("|");
        diagnostics.push(diag("E-UNPLAYABLE", `${inst.id}/${p.id}/${b === "0" ? "pickup" : `bar ${b}`}/@${at}${v !== "1" ? `/v${v}` : ""}`, "No fingering satisfies the constraints of §17.3."));
        continue;
      }
      if (needsResolver) fingered.add(p.id);
      result.choices.forEach((c, i) => {
        const o = onsets[i];
        if (o.kind === "symbol") {
          if (!fixedVoicing.has(o.keyId)) {
            voiced.set(`${p.id}|${o.keyId}`, { voicing: c.voicing!, positions: c.positions, voicingAuto: true, auto: true });
            inferences.push({
              path: `${inst.id}/${p.id}/bar ${o.keyId.split("|")[0]}/@${o.keyId.split("|")[2]}`,
              category: "inferred",
              explanation: generatedFor.has(o.keyId)
                ? `Voicing ${c.voicing} generated for ${o.ev.symbol} (${c.positions.map((q) => `s${q.string}f${q.fret}`).join(" ")}): the default table has none for ${info.name} in this tuning; profile ${RESOLVER_PROFILE}.`
                : `Voicing ${c.voicing} chosen from the default table (${RESOLVER_PROFILE}) for ${o.ev.symbol}.`,
            });
          }
        } else {
          notePositions.set(`${p.id}|${o.keyId}`, c.positions);
          const auto = o.notes.some((n) => !n.fixed);
          if (auto)
            inferences.push({ path: `${inst.id}/${p.id}/bar ${o.keyId.split("|")[0]}/@${o.keyId.split("|")[2]}`, category: "inferred", explanation: `Position chosen by profile ${RESOLVER_PROFILE}.` });
        }
      });
    }

    // events of the section, by bar
    const secEvents: any[] = section.events ?? [];
    const repeat = inst.repeat ?? 1;
    for (let pass = 1; pass <= repeat; pass++) {
      const dyn = new Map<string, string>();
      for (const p of parts) dyn.set(p.id, cascade.get(p.id).dynamics);
      let barMeter = run.startMeter;
      for (const b of sectionBars) {
        barMeter = meters[b];
        const within: any[] = [];
        for (const e of secEvents) {
          if (e.at?.bar !== b || e.meter) continue;
          if (e.at.offset === "0" || Frac.parse(e.at.offset).isZero()) {
            if (e.key) key = e.key;
            if (e.tempo && !e.ramp) tempo = normTempo(e.tempo);
            else if (e.tempo) within.push(clone({ ...e, tempo: normTempo(e.tempo) }));
          } else within.push(clone(e.tempo ? { ...e, tempo: normTempo(e.tempo) } : e));
        }
        let number: number;
        let partial = false;
        if (b === 0) {
          partial = true;
          number = songBar === 0 ? 0 : ++songBar;
        } else number = ++songBar;
        const chords: any[] = [];
        const cv = b === 0 ? (Array.isArray(section.chords) ? undefined : section.chords?.pickup) : Array.isArray(section.chords) ? section.chords[b - 1] : section.chords?.bars?.[b - 1];
        if (cv !== undefined) {
          const r = barEvents(cv, "chords", lengths[b], { customMods: customModNames(song) });
          for (const e of r.events) chords.push({ at: e.at, dur: e.dur, symbol: e.symbol });
        }
        const partsOut: Record<string, any> = {};
        for (const p of parts) {
          const evs = partBars.get(p.id)![b] ?? [{ type: "rest", at: "0", dur: lengths[b].toString(), voice: 1 } as Ev];
          const c = cascade.get(p.id);
          const entry: any = { dynamics: dyn.get(p.id), ...clone(c.keys) };
          entry.events = evs.map((e0) => {
            const e: Ev = clone(e0);
            e.voice = e.voice ?? 1;
            const id = `${b}|${e.voice}|${e.at}`;
            if (e.position) e.position = { string: e.position.string, fret: e.position.fret, auto: !!e.position.auto };
            if (e.positions) e.positions = e.positions.map((x) => (x ? { string: x.string, fret: x.fret, auto: !!x.auto } : null));
            const np = notePositions.get(`${p.id}|${id}`);
            if (np) {
              if (e.type === "note" && (!e.position || e.position.auto)) e.position = { ...np[0], auto: true };
              if (e.type === "chord")
                e.positions = e.pitches!.map((_, i) => (e.positions?.[i] && !e.positions[i]!.auto ? e.positions[i] : { ...np[i], auto: true }));
            }
            const v = voiced.get(`${p.id}|${id}`);
            if (v && e.type === "symbol") {
              e.voicing = v.voicing;
              if (v.positions) e.positions = v.positions.map((x) => ({ string: x.string, fret: x.fret, auto: !!v.auto }));
              if (v.pitches) e.pitches = [...v.pitches];
              if (v.voicingAuto) e.voicingAuto = true;
            }
            if (e.tag) e.tag = `${e.tag}@${inst.id}`;
            if (e.type === "dynamic" && ["pp", "p", "mp", "mf", "f", "ff", "fff"].includes(e.mark!)) dyn.set(p.id, e.mark!);
            return orderEventKeys(e);
          });
          partsOut[p.id] = entry;
        }
        const rb: ResolvedBar = {
          songBar: number,
          instance: inst.id,
          sectionBar: b,
          pass,
          ...(partial ? { partial: true } : {}),
          meter: clone(barMeter),
          key: clone(key),
          tempo: clone(tempo),
          ...(within.length ? { events: within } : {}),
          chords,
          parts: partsOut,
        };
        bars.push(rb);
        for (const e of within) {
          if (e.key) key = e.key;
          if (e.tempo) tempo = normTempo(e.tempo);
        }
      }
    }
  }

  let out: Resolved = { songstencil: song.songstencil ?? "0.1", songHash: songHash(song), partial: false, bars };
  if (options.selection) {
    const sel = options.selection;
    const idx = selectionRange(bars, sel);
    const kept = bars.slice(idx.from, idx.to + 1).map((b) => {
      const partsOut: Record<string, any> = {};
      for (const pid of sel.parts) if (b.parts[pid]) partsOut[pid] = b.parts[pid];
      return { ...b, parts: partsOut };
    });
    out = { songstencil: out.songstencil, songHash: out.songHash, partial: true, selection: sel, bars: kept };
  }
  return { resolved: out, diagnostics, inferences, fingered: [...fingered] };
}

/** Index range of resolved bars covered by a selection (§18.5). */
export function selectionRange(bars: ResolvedBar[], sel: Selection): { from: number; to: number } {
  let from = 0;
  let to = bars.length - 1;
  if (sel.from) {
    const i = bars.findIndex((b) => b.instance === sel.from!.instance && (sel.from!.bar === undefined || b.sectionBar === sel.from!.bar));
    if (i >= 0) from = i;
  }
  if (sel.to) {
    let j = -1;
    bars.forEach((b, i) => {
      if (b.instance === sel.to!.instance && (sel.to!.bar === undefined || b.sectionBar === sel.to!.bar)) j = i;
    });
    if (j >= 0) to = j;
  }
  return { from, to };
}

export { partById };

/**
 * Lyric syllable strings in effect for every instance after overrides (§12), keyed
 * "instance" → part → section bar (0 = pickup). Lyrics are not part of the resolved layout of §10.4,
 * so exporters that need them read them here.
 */
export function instanceLyrics(song: Song): Map<string, Record<string, Record<number, string>>> {
  const out = new Map<string, Record<string, Record<number, string>>>();
  const starts = carriedStarts(song);
  for (const inst of song.arrangement ?? []) {
    const st = starts.get(inst.id);
    if (!st || !sectionById(song, inst.section)) continue;
    const { section } = instanceSection(song, inst, st.meter, st.key);
    const parts: Record<string, Record<number, string>> = {};
    for (const [pid, lp] of Object.entries<any>(section.lyrics ?? {})) {
      if (pid.startsWith("x-")) continue;
      const bars: Record<number, string> = {};
      if (lp.pickup !== undefined) bars[0] = lp.pickup;
      (lp.bars ?? []).forEach((t: string, i: number) => (bars[i + 1] = t));
      parts[pid] = bars;
    }
    out.set(inst.id, parts);
  }
  return out;
}
