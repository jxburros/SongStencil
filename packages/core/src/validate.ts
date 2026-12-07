// Validation (§18): stages 1 to 6, instance overrides (§14.2), drafts (§18.5).
import { Frac } from "./fraction.js";
import { type Ev, voiceSums, contiguityProblems, parseLyricBar, sungOnsets } from "./musicstring.js";
import { parsePath } from "./path.js";
import { midiOf } from "./pitch.js";
import { schemaDiagnostics } from "./schema.js";
import { type Diagnostic, diag } from "./diagnostics.js";
import {
  barEvents,
  carriedStarts,
  clone,
  customModNames,
  expandBarEntries,
  partById,
  sectionBarLengths,
  sectionById,
  sectionStartMeter,
  type Song,
} from "./song.js";
import { applyOp, SectionEditor } from "./ops.js";
import { instrumentInfo, isVocalPart, partStrings, DYNAMIC_LEVELS } from "./vocab.js";
import { countBars } from "./pointer.js";
import { lockOverlaps, tagPaths } from "./locks.js";
import { barSanity, duplicateSectionEvents, extensionFields, isSelector, selectorMatches } from "./sanity.js";
import { hasErrors } from "./diagnostics.js";

interface D extends Diagnostic {
  relax?: boolean;
}

const BUILTIN_PATTERNS = new Set(["strum4", "block"]);

/** Everything the per-section checks need. */
export interface SectionCheck {
  stage3: D[];
  stage4: D[];
  stage5: D[];
  stage6: D[];
  tags: { tag: string; path: string }[];
}

function evPath(scope: string, track: string, bar: number, at: string, voice = 1): string {
  return `${scope}/${track}/${bar === 0 ? "pickup" : `bar ${bar}`}/@${at}${voice !== 1 ? `/v${voice}` : ""}`;
}
function bPath(scope: string, track: string, bar: number, voice = 1): string {
  return `${scope}/${track}/${bar === 0 ? "pickup" : `bar ${bar}`}${voice !== 1 ? `/v${voice}` : ""}`;
}

/** Reads every bar of a section part; returns events per bar (index = section bar, 0 = pickup). */
export function readPart(song: Song, section: any, pid: string, lengths: Frac[], scope: string, out?: SectionCheck): (Ev[] | null)[] {
  const pe = section.parts?.[pid];
  const opts = { customMods: customModNames(song) };
  const bars: (Ev[] | null)[] = [];
  if (pe === "tacet") {
    for (let b = 0; b <= section.bars; b++) bars.push(b === 0 && !section.pickup ? null : [{ type: "rest", at: "0", dur: lengths[b].toString(), voice: 1 }]);
    return bars;
  }
  if (!pe || typeof pe !== "object") return bars;
  const read = (value: any, b: number): Ev[] | null => {
    const len = lengths[b] ?? lengths[lengths.length - 1];
    const r = barEvents(value, "part", len, opts);
    if (r.problems.length) {
      for (const pr of r.problems) {
        const atEvent = (pr.code === "E-VOCAB" || pr.code === "E-PITCH-RANGE") && pr.at !== undefined;
        out?.stage3.push(diag(pr.code, atEvent ? evPath(scope, pid, b, pr.at!, pr.voice) : bPath(scope, pid, b, pr.voice), pr.message, { stage: 3 }));
      }
      return null;
    }
    if (typeof value !== "string") {
      for (const pr of contiguityProblems(r.events)) out?.stage5.push({ ...diag("E-BAR-SUM", bPath(scope, pid, b, pr.voice), pr.message, { stage: 5 }), relax: true });
    }
    return r.events;
  };
  bars.push(pe.pickup !== undefined && section.pickup ? read(pe.pickup, 0) : null);
  const { entries, problems } = expandBarEntries(Array.isArray(pe.bars) ? pe.bars : []);
  for (const pr of problems) out?.stage5.push(diag(pr.code, bPath(scope, pid, 1), pr.message, { stage: 5 }));
  for (const e of entries) bars.push(e.bar <= section.bars ? read(e.value, e.bar) : null);
  return bars;
}

/** Tie continuations per bar: keys "bar|voice|at" of notes that continue a tie (§9.4, §12.2). */
export function tieInfo(bars: (Ev[] | null)[]): { continuations: Set<string>; dangling: { bar: number; ev: Ev }[] } {
  const continuations = new Set<string>();
  const dangling: { bar: number; ev: Ev }[] = [];
  const seq: { bar: number; ev: Ev }[] = [];
  bars.forEach((evs, b) => {
    if (!evs) return;
    const sorted = [...evs].filter((e) => e.type !== "dynamic" && e.dur !== "grace").sort((x, y) => Frac.parse(x.at).cmp(Frac.parse(y.at)));
    for (const ev of sorted) seq.push({ bar: b, ev });
  });
  const voices = new Set(seq.map((s) => s.ev.voice ?? 1));
  for (const v of voices) {
    const vs = seq.filter((s) => (s.ev.voice ?? 1) === v);
    for (let i = 0; i < vs.length; i++) {
      const { ev, bar } = vs[i];
      if (!ev.mods?.tie) continue;
      const next = vs[i + 1];
      const pitches = (e: Ev) => (e.type === "note" ? [midiOf(e.pitch!)] : e.type === "chord" ? e.pitches!.map(midiOf) : []);
      const a = pitches(ev);
      const ok = next && next.ev.type === ev.type && a.length > 0 && JSON.stringify(pitches(next.ev).sort()) === JSON.stringify([...a].sort());
      if (ok && (next.bar === bar || next.bar === bar + 1)) continuations.add(`${next.bar}|${v}|${next.ev.at}`);
      else dangling.push({ bar, ev });
    }
  }
  return { continuations, dangling };
}

export function sungCount(evs: Ev[], bar: number, continuations: Set<string>): number {
  const tiedIn = new Set([...continuations].filter((k) => k.startsWith(`${bar}|1|`)).map((k) => k.split("|")[2]));
  return sungOnsets(evs, tiedIn).length;
}

/** Stage 3–6 checks for one section (a definition, or an instance copy after overrides). */
export function checkSection(song: Song, section: any, startMeter: any, scope: string): SectionCheck {
  const out: SectionCheck = { stage3: [], stage4: [], stage5: [], stage6: [], tags: [] };
  if (!section || typeof section !== "object" || typeof section.bars !== "number") return out;
  let lengths: Frac[];
  try {
    lengths = sectionBarLengths(section, startMeter).lengths;
  } catch {
    return out;
  }
  const opts = { customMods: customModNames(song) };
  const parts: any[] = (song.parts ?? []).filter((p: any) => p && typeof p.id === "string");
  const hasPickup = section.pickup !== undefined;

  // events (§8.2)
  for (const e of section.events ?? []) {
    if (e?.meter && e.at && e.at.offset !== "0") out.stage5.push(diag("E-METER-OFFSET", scope, "A meter change must be at offset 0.", { stage: 3 }));
  }
  out.stage3.push(...duplicateSectionEvents(section, scope));

  // harmony track
  const chords = section.chords;
  const harmony = new Map<number, Ev[]>();
  if (chords !== undefined) {
    const list: any[] = Array.isArray(chords) ? chords : Array.isArray(chords?.bars) ? chords.bars : [];
    if (!Array.isArray(chords) && hasPickup && chords?.pickup === undefined)
      out.stage5.push({ ...diag("E-PICKUP-MISSING", `${scope}/chords`, "The harmony track has no pickup string.", { stage: 5 }), relax: true });
    if (list.length !== section.bars) out.stage5.push({ ...diag("E-BAR-COUNT", `${scope}/chords`, `The harmony track has ${list.length} bars; the section has ${section.bars}.`, { stage: 5 }), relax: true });
    const all: [any, number][] = list.map((v, i) => [v, i + 1]);
    if (!Array.isArray(chords) && chords?.pickup !== undefined && hasPickup) all.unshift([chords.pickup, 0]);
    for (const [v, b] of all) {
      if (b > section.bars) continue;
      const len = lengths[b];
      const r = barEvents(v, "chords", len, opts);
      if (r.problems.length) {
        for (const pr of r.problems) out.stage3.push(diag(pr.code, bPath(scope, "chords", b), pr.message, { stage: 3 }));
        continue;
      }
      harmony.set(b, r.events);
      const s = voiceSums(r.events).get(1) ?? Frac.ZERO;
      if (!s.eq(len)) out.stage5.push({ ...diag("E-BAR-SUM", bPath(scope, "chords", b), `The harmony bar sums to ${s}; the bar length is ${len}.`, { stage: 5 }), relax: true });
    }
  }

  // part entries
  for (const p of parts) {
    if (section.parts?.[p.id] === undefined)
      out.stage5.push({ ...diag("E-PART-MISSING", `${scope}/${p.id}`, `The section has no entry for ${p.id}.`, { stage: 5 }), relax: true });
  }
  for (const pid of Object.keys(section.parts ?? {})) {
    if (pid.startsWith("x-")) continue;
    if (!parts.some((p) => p.id === pid)) out.stage5.push(diag("E-PART-UNKNOWN", `${scope}/${pid}`, `${pid} is not a declared part.`, { stage: 5 }));
  }

  const partEvents = new Map<string, (Ev[] | null)[]>();
  const continuationsByPart = new Map<string, Set<string>>();
  for (const p of parts) {
    const pe = section.parts?.[p.id];
    if (pe === undefined) continue;
    if (pe !== "tacet" && typeof pe === "object") {
      const n = Array.isArray(pe.bars) ? countBars(pe.bars) : 0;
      if (n !== section.bars) out.stage5.push({ ...diag("E-BAR-COUNT", `${scope}/${p.id}`, `${p.id} has ${n} bars; the section has ${section.bars}.`, { stage: 5 }), relax: true });
      if (hasPickup && pe.pickup === undefined) out.stage5.push({ ...diag("E-PICKUP-MISSING", `${scope}/${p.id}`, `${p.id} has no pickup string.`, { stage: 5 }), relax: true });
      for (const k of ["pattern", "voicing"] as const) {
        const id = pe.defaults?.[k];
        if (id !== undefined && !refExists(song, k, id)) out.stage4.push(diag("E-REF", `${scope}/${p.id}`, `Unknown ${k} "${id}".`, { stage: 4 }));
      }
    }
    const bars = readPart(song, section, p.id, lengths, scope, out);
    partEvents.set(p.id, bars);
    const strings = partStrings(song, p);
    const info = instrumentInfo(song, p.instrument);
    const range = p.range ?? info.range;
    const lo = midiOf(range[0]);
    const hi = midiOf(range[1]);
    bars.forEach((evs, b) => {
      if (!evs) return;
      const len = lengths[b];
      out.stage6.push(...barSanity(evs, harmony.get(b) ?? null, (at, v) => evPath(scope, p.id, b, at, v)));
      for (const [v, s] of voiceSums(evs)) {
        if (!s.eq(len)) out.stage5.push({ ...diag("E-BAR-SUM", bPath(scope, p.id, b, v), `Voice ${v} sums to ${s}; the bar length is ${len}.`, { stage: 5 }), relax: true });
      }
      for (const e of evs) {
        const path = evPath(scope, p.id, b, e.at, e.voice ?? 1);
        if (e.tag) out.tags.push({ tag: e.tag, path });
        for (const k of ["pattern", "voicing"] as const) {
          const id = e.mods?.[k];
          if (id !== undefined && !refExists(song, k, String(id))) out.stage4.push(diag("E-REF", path, `Unknown ${k} "${id}".`, { stage: 4 }));
        }
        const notes: { pitch: string; pos: any }[] =
          e.type === "note" ? [{ pitch: e.pitch!, pos: e.position }] : e.type === "chord" ? e.pitches!.map((x, i) => ({ pitch: x, pos: e.positions?.[i] })) : [];
        const limit = strings ? strings.tuning.length : info.polyphony;
        if (limit !== undefined && e.type === "chord" && notes.length > limit && !info.drums)
          out.stage6.push(diag("W-POLYPHONY", path, `${notes.length} notes at once; ${p.id} (${info.name}) sounds at most ${limit}.`, { stage: 6 }));
        for (const n of notes) {
          const m = midiOf(n.pitch);
          if ((m < lo || m > hi) && !info.drums) out.stage6.push(diag("W-RANGE", path, `${n.pitch} is outside the part's range (${range[0]}–${range[1]}).`, { stage: 6 }));
          if (n.pos) {
            if (!strings || n.pos.string < 1 || n.pos.string > strings.tuning.length) {
              out.stage3.push(diag("E-POSITION", path, `String ${n.pos.string} does not exist on ${p.id}.`, { stage: 3 }));
              continue;
            }
            const open = midiOf(strings.tuning[strings.tuning.length - n.pos.string]) + strings.capo;
            if (!e.mods?.harm && open + n.pos.fret !== m)
              out.stage3.push(diag("E-POSITION", path, `s${n.pos.string}f${n.pos.fret} sounds MIDI ${open + n.pos.fret}, not ${n.pitch} (${m}).`, { stage: 3 }));
            else if (n.pos.fret + strings.capo > strings.frets) out.stage3.push(diag("E-POSITION", path, `Fret ${n.pos.fret} is above the part's ${strings.frets} frets.`, { stage: 3 }));
          }
        }
      }
    });

    // ties
    const ti = tieInfo(bars);
    continuationsByPart.set(p.id, ti.continuations);
    for (const d of ti.dangling)
      out.stage5.push({ ...diag("E-TIE-DANGLING", evPath(scope, p.id, d.bar, d.ev.at, d.ev.voice ?? 1), "The tie has no following note of the same pitch.", { stage: 5 }), relax: true });

    // hairpins and legato strings
    const flat: { bar: number; ev: Ev }[] = [];
    bars.forEach((evs, b) => evs?.forEach((ev) => flat.push({ bar: b, ev })));
    flat.forEach((x, i) => {
      if (x.ev.type === "dynamic" && (x.ev.mark === "cresc" || x.ev.mark === "dim")) {
        const later = flat.slice(i + 1).some((y) => y.ev.type === "dynamic" && DYNAMIC_LEVELS.includes(y.ev.mark!));
        if (!later) out.stage5.push({ ...diag("E-HAIRPIN-OPEN", evPath(scope, p.id, x.bar, x.ev.at, x.ev.voice ?? 1), `!${x.ev.mark} has no ending dynamic mark.`, { stage: 5 }), relax: true });
      }
    });
    const voiceNotes = new Map<number, { bar: number; ev: Ev }[]>();
    for (const x of flat) {
      if (x.ev.type !== "note") continue;
      const v = x.ev.voice ?? 1;
      if (!voiceNotes.has(v)) voiceNotes.set(v, []);
      voiceNotes.get(v)!.push(x);
    }
    for (const list of voiceNotes.values()) {
      list.sort((a, b) => a.bar - b.bar || Frac.parse(a.ev.at).cmp(Frac.parse(b.ev.at)));
      for (let i = 0; i < list.length; i++) {
        const cur = list[i].ev;
        const pairs: [Ev, Ev | undefined, { bar: number; ev: Ev }][] = [];
        if (cur.mods?.hammer || cur.mods?.pull) pairs.push([list[i - 1]?.ev, cur, list[i]] as any);
        if (cur.mods?.slide === true) pairs.push([cur, list[i + 1]?.ev, list[i]] as any);
        for (const [a, bEv, at] of pairs) {
          if (a?.position && bEv?.position && a.position.string !== bEv.position.string)
            out.stage3.push(diag("E-LEGATO-STRING", evPath(scope, p.id, at.bar, at.ev.at, at.ev.voice ?? 1), "A hammer-on, pull-off or slide must stay on one string.", { stage: 3 }));
        }
      }
    }
  }

  // lyrics (§12)
  for (const pid of Object.keys(section.lyrics ?? {})) {
    if (pid.startsWith("x-")) continue;
    const part = partById(song, pid);
    const lp = section.lyrics[pid];
    if (!part) {
      out.stage4.push(diag("E-REF", `${scope}/lyrics/${pid}`, `${pid} is not a declared part.`, { stage: 4 }));
      continue;
    }
    if (!isVocalPart(song, part)) out.stage4.push(diag("E-REF", `${scope}/lyrics/${pid}`, `${pid} is not a vocal part and cannot carry lyrics.`, { stage: 4 }));
    const lbars: any[] = Array.isArray(lp?.bars) ? lp.bars : [];
    if (lbars.length !== section.bars)
      out.stage5.push({ ...diag("E-BAR-COUNT", `${scope}/lyrics/${pid}`, `The lyrics have ${lbars.length} bars; the section has ${section.bars}.`, { stage: 5 }), relax: true });
    const evBars = partEvents.get(pid) ?? [];
    const cont = continuationsByPart.get(pid) ?? new Set<string>();
    const all: [any, number][] = lbars.map((v, i) => [v, i + 1]);
    if (hasPickup) all.unshift([lp?.pickup ?? "", 0]);
    for (const [text, b] of all) {
      if (b > section.bars) continue;
      const parsed = parseLyricBar(String(text));
      const lpath = `${scope}/lyrics/${pid}/${b === 0 ? "pickup" : `bar ${b}`}`;
      if (parsed.problem) {
        out.stage3.push(diag("E-SYNTAX", lpath, parsed.problem, { stage: 3 }));
        continue;
      }
      const evs = evBars[b];
      if (!evs) continue;
      const syl = parsed.syllables.filter((s) => s.kind === "syl" || s.kind === "melisma").length;
      const sung = sungCount(evs, b, cont);
      if (syl !== sung) out.stage5.push({ ...diag("E-LYRIC-COUNT", lpath, `Bar ${b} of ${pid} has ${sung} sung notes and ${syl} syllables.`, { stage: 5 }), relax: true });
    }
  }
  return out;
}

export function refExists(song: Song, kind: "pattern" | "voicing", id: string): boolean {
  if (kind === "pattern") return BUILTIN_PATTERNS.has(id) || !!song.definitions?.patterns?.[id];
  return !!song.definitions?.voicings?.[id];
}

/** Applies an instance's overrides to a copy of its section. Returns the copy and per-override problems. */
export function instanceSection(song: Song, inst: any, startMeter: any, key: any, upTo?: number) {
  const sec = sectionById(song, inst.section);
  const copy = clone(sec);
  const ed = new SectionEditor(song, copy, startMeter, key);
  const problems: { index: number; code: string; path: string; message: string }[] = [];
  const ops: any[] = inst.overrides ?? [];
  const n = upTo === undefined ? ops.length : upTo;
  for (let i = 0; i < n && i < ops.length; i++) {
    const op = ops[i];
    const rel = typeof op?.target === "string" ? op.target : "";
    const target = parsePath(rel, true);
    if (!target) {
      problems.push({ index: i, code: "E-REF", path: `${inst.id}/${rel}`, message: `Override target "${rel}" is not a relative path.` });
      continue;
    }
    for (const lk of song.locks ?? []) {
      if (lockOverlaps(song, lk.target, `${inst.id}/${rel}`, op.op)) problems.push({ index: i, code: "E-LOCKED", path: `${inst.id}/${rel}`, message: `The target is locked by "${lk.target}".` });
    }
    for (const pr of applyOp(song, ed, op, rel)) problems.push({ index: i, code: pr.code, path: `${inst.id}/${pr.path}`, message: pr.message });
  }
  return { section: copy, problems };
}

function stripRelax(ds: D[], draft: boolean): Diagnostic[] {
  return ds.map((d) => {
    const { relax, ...rest } = d;
    if (relax && draft) rest.severity = "warning";
    return rest;
  });
}

function key(d: Diagnostic): string {
  return `${d.code}|${d.path}`;
}

export interface ValidateOptions {
  /** Treat the song as complete even if meta.draft is true (used by selection checks). */
  ignoreDraft?: boolean;
}

/** Validates a parsed song: every diagnostic from stages 2 to 6 (§18). */
export function validate(input: unknown, options: ValidateOptions = {}): Diagnostic[] {
  // Stage 2 can diagnose incomplete documents. Later stages inspect musical structure.
  try {
    return validateDocument(input as Song & { jxm?: unknown }, options);
  } catch (error) {
    const diagnostics = schemaDiagnostics(input);
    if (diagnostics.length) return diagnostics;
    throw error;
  }
}

function validateDocument(song: Song & { jxm?: unknown }, options: ValidateOptions): Diagnostic[] {
  const stage: D[][] = [[], [], [], [], [], [], []];
  if (!song || typeof song !== "object" || Array.isArray(song)) return [diag("E-SCHEMA", "song", "The file is not a JSON object.", { stage: 1 })];
  const draft = song.meta?.draft === true && !options.ignoreDraft;

  // version (§21)
  const ver = song.songstencil;
  if (typeof ver === "string") {
    const [maj, min] = ver.split(".").map(Number);
    if (maj > 0) stage[1].push(diag("E-VERSION", "song", `Version ${ver} is newer than this reader supports (0.1).`, { stage: 1 }));
    else if (min > 1) stage[6].push(diag("W-EXT-UNKNOWN", "song", `Version ${ver} is newer than 0.1; unknown fields are kept and not used.`, { stage: 6 }));
  }
  const conflict = song.jxm !== undefined && song.songstencil !== undefined && song.jxm !== song.songstencil;
  if (conflict) stage[1].push(diag("E-VERSION", "song", "The file carries conflicting jxm and songstencil markers.", { stage: 1 }));

  // A conflicting `jxm` key is already reported as E-VERSION; the schema does not report it again as unknown.
  let schemaInput = song;
  if (conflict) {
    const { jxm, ...rest } = song;
    schemaInput = rest;
  }
  for (const d of schemaDiagnostics(schemaInput)) stage[2].push(d);

  const starts = carriedStarts(song);
  const tags: { tag: string; path: string }[] = [];
  const defChecks = new Map<string, SectionCheck>();
  for (const sec of song.sections ?? []) {
    if (!sec || typeof sec.id !== "string") continue;
    const meter = sectionStartMeter(song, sec, starts);
    let c: SectionCheck;
    try {
      c = checkSection(song, sec, meter, sec.id);
    } catch (e) {
      stage[3].push(diag("E-SYNTAX", sec.id, `The section could not be read: ${(e as Error).message}`, { stage: 3 }));
      continue;
    }
    defChecks.set(sec.id, c);
    stage[3].push(...c.stage3);
    stage[4].push(...c.stage4);
    stage[5].push(...c.stage5);
    stage[6].push(...c.stage6);
    tags.push(...c.tags);
  }

  // tags (§13.2)
  const seenTags = new Map<string, string>();
  for (const t of tags) {
    if (seenTags.has(t.tag)) stage[4].push(diag("E-TAG-DUP", t.path, `#${t.tag} is also used at ${seenTags.get(t.tag)}.`, { stage: 4 }));
    else seenTags.set(t.tag, t.path);
  }

  // part render references
  for (const p of song.parts ?? []) {
    for (const k of ["pattern", "voicing"] as const) {
      const id = p?.render?.[k];
      if (id !== undefined && !refExists(song, k, id)) stage[4].push(diag("E-REF", `*/${p.id}`, `Unknown ${k} "${id}".`, { stage: 4 }));
    }
  }

  // arrangement (§8.3)
  const counts = new Map<string, number>();
  for (const inst of song.arrangement ?? []) {
    if (!inst || typeof inst.section !== "string") continue;
    const sec = sectionById(song, inst.section);
    const n = (counts.get(inst.section) ?? 0) + 1;
    counts.set(inst.section, n);
    if (!sec) {
      stage[4].push(diag("E-REF", typeof inst.id === "string" ? inst.id : "song", `Unknown section "${inst.section}".`, { stage: 4 }));
      continue;
    }
    if (inst.id !== `${inst.section}.${n}`) stage[5].push(diag("E-INSTANCE-ID", typeof inst.id === "string" ? inst.id : "song", `Expected instance id ${inst.section}.${n}.`, { stage: 5 }));
    const ops: any[] = Array.isArray(inst.overrides) ? inst.overrides : [];
    if (!ops.length && !inst.meter) continue;
    const start = starts.get(inst.id);
    const meter = start?.meter ?? song.global?.meter;
    let res;
    try {
      res = instanceSection(song, inst, meter, start?.key ?? song.global?.key);
    } catch (e) {
      stage[5].push(diag("E-OVERRIDE", inst.id, `The overrides could not be applied: ${(e as Error).message}`, { stage: 5, index: 0 }));
      continue;
    }
    if (res.problems.length) {
      const first = new Map<number, (typeof res.problems)[number]>();
      for (const pr of res.problems) if (!first.has(pr.index)) first.set(pr.index, pr);
      for (const [index, pr] of first)
        stage[5].push(diag("E-OVERRIDE", inst.id, `Override ${index} fails: ${pr.message}`, { index, cause: { code: pr.code, path: pr.path }, stage: 5 }));
      continue;
    }
    const def = defChecks.get(sec.id);
    const defKeys = new Set([...(def?.stage3 ?? []), ...(def?.stage4 ?? []), ...(def?.stage5 ?? [])].map((d) => `${d.code}|${d.path.replace(sec.id, inst.id)}`));
    const after = checkSection(song, res.section, meter, inst.id);
    const defWarn = new Set((def?.stage6 ?? []).map((d) => `${d.code}|${d.path.replace(sec.id, inst.id)}`));
    stage[6].push(...after.stage6.filter((d) => !defWarn.has(key(d))));
    const fresh = [...after.stage3, ...after.stage4, ...after.stage5].filter((d) => !defKeys.has(key(d)));
    for (const d of fresh) {
      let index = ops.length - 1;
      for (let k = 1; k <= ops.length; k++) {
        const partial = instanceSection(song, inst, meter, start?.key, k);
        const c = checkSection(song, partial.section, meter, inst.id);
        if ([...c.stage3, ...c.stage4, ...c.stage5].some((x) => key(x) === key(d))) {
          index = k - 1;
          break;
        }
      }
      stage[5].push({
        ...diag("E-OVERRIDE", inst.id, `Override ${index} leaves the instance invalid: ${d.message}`, { index, cause: { code: d.code, path: d.path }, stage: 5 }),
        relax: (d as D).relax,
      });
    }
  }

  // annotations and locks (§4.3)
  const selectorTargets: string[] = [];
  for (const list of ["annotations", "locks"] as const) {
    for (const a of song[list] ?? []) {
      if (typeof a?.target !== "string") continue;
      const problem = resolveTargetProblem(song, a.target);
      if (problem) stage[4].push(diag("E-REF", a.target, problem, { stage: 4 }));
      else if (isSelector(a.target)) selectorTargets.push(a.target);
    }
  }
  // A read selector that matches nothing is a warning (§13.3). Annotations and locks only read their
  // targets. Matching needs the resolved song, so it is checked only when nothing else is wrong.
  if (selectorTargets.length && !hasErrors(stage.slice(1, 6).flat())) {
    for (const t of new Set(selectorTargets)) {
      let n = 1;
      try {
        n = selectorMatches(song, t);
      } catch {
        n = 1;
      }
      if (n === 0) stage[6].push(diag("W-EMPTY-SELECTOR", t, `The selector ${t} matches nothing.`, { stage: 6 }));
    }
  }

  stage[6].push(...extensionFields(song));

  const all: D[] = stage.flat();
  // de-duplicate identical findings
  const seen = new Set<string>();
  const unique = all.filter((d) => {
    const k = `${d.code}|${d.path}|${d.index ?? ""}|${d.cause?.code ?? ""}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return stripRelax(unique, draft);
}

/** Checks that a song-level path resolves (§13.1). Returns a problem message or null. */
export function resolveTargetProblem(song: Song, target: string): string | null {
  const p = parsePath(target);
  if (!p) return `"${target}" is not a path.`;
  let sec: any;
  if (p.scopeKind === "section") sec = sectionById(song, p.scope!);
  else if (p.scopeKind === "instance") {
    const inst = (song.arrangement ?? []).find((i: any) => i?.id === p.scope);
    if (!inst) return `No instance ${p.scope}.`;
    sec = sectionById(song, inst.section);
  } else if (p.scopeKind === "tag") {
    const tag = p.scope!.slice(1);
    const found = !tagPaths(song, tag).next().done;
    return found ? null : `No tag #${tag}.`;
  } else return null;
  if (!sec) return `No section ${p.scope}.`;
  const t = p.track;
  if (t?.kind === "part" && (!partById(song, t.part!) || sec.parts?.[t.part!] === undefined)) return `No part ${t.part} in ${sec.id}.`;
  if (t?.kind === "lyrics" && !sec.lyrics?.[t.part!]) return `No lyrics for ${t.part} in ${sec.id}.`;
  if (p.bars && p.bars !== "pickup" && p.bars.to > sec.bars) return `${sec.id} has ${sec.bars} bars.`;
  if (p.bars === "pickup" && !sec.pickup) return `${sec.id} has no pickup.`;
  return null;
}
