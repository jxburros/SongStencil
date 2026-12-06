// Export pipeline (§22): validate, check drafts and selections (§18.5), resolve, convert, report.
import { Frac } from "./fraction.js";
import { validate } from "./validate.js";
import { type Diagnostic, diag, hasErrors, DRAFT_RELAXED } from "./diagnostics.js";
import { resolve, selectionRange, type Selection, type Resolved, type ResolvedBar } from "./resolve.js";
import { renderMidi, channelMode, groupReport, type ReportEntry } from "./render.js";
import { writeMidi, type MidiFileData } from "./midi.js";
import { parsePath } from "./path.js";
import { songHash } from "./canonical.js";
import { RESOLVER_PROFILE } from "./fingering.js";
import { partStrings } from "./vocab.js";
import { clone, type Song } from "./song.js";
import { toMusicXml } from "./musicxml.js";
import { chordChart, lyricSheet, tabText } from "./text.js";
import { VERSION } from "./version.js";

export type ExportFormat = "midi" | "musicxml" | "chart" | "lyrics" | "tab";

export interface ExportOptions {
  to: ExportFormat;
  split?: "parts";
  feel?: boolean;
  selection?: Selection;
  showGaps?: boolean;
  /** Stem used for output names: <name>.mid etc. (docs/cli.md section 3) */
  name: string;
  /** Source file name for the report. */
  source?: string;
}

export interface ExportFile {
  name: string;
  bytes: Uint8Array;
  midi?: MidiFileData;
}

export interface ConversionReport {
  songstencilReport: 1;
  tool: string;
  format: string;
  direction: "export" | "import";
  source: string;
  songHash: string;
  outputs: string[];
  scope: { partial: boolean; parts: string[]; selection?: Selection };
  resolverProfile?: string;
  entries: ReportEntry[];
  gaps?: Diagnostic[];
}

export interface ExportResult {
  ok: boolean;
  diagnostics: Diagnostic[];
  files: ExportFile[];
  report?: ConversionReport;
  reportName?: string;
  resolved?: Resolved;
}

const EXT: Record<ExportFormat, string> = { midi: "mid", musicxml: "musicxml", chart: "chart.txt", lyrics: "lyrics.txt", tab: "tab.txt" };

/** Instance bars covered by a selection, as "instance|sectionBar" keys. */
function selectedBars(song: Song, sel: Selection): { keys: Set<string>; range: ResolvedBar[]; all: ResolvedBar[]; from: number; to: number } {
  const all = resolve(song).resolved.bars;
  const { from, to } = selectionRange(all, sel);
  const range = all.slice(from, to + 1);
  return { keys: new Set(range.map((b) => `${b.instance}|${b.sectionBar}`)), range, all, from, to };
}

/** True when a diagnostic's path falls inside the selected parts and bars. */
function inSelection(song: Song, d: Diagnostic, sel: Selection, keys: Set<string>): boolean {
  const path = d.code === "E-OVERRIDE" && d.cause ? d.cause.path : d.path;
  const p = parsePath(path);
  if (!p) return false;
  const insts: string[] =
    p.scopeKind === "instance" ? [p.scope!] : p.scopeKind === "section" ? (song.arrangement ?? []).filter((i: any) => i.section === p.scope).map((i: any) => i.id) : [];
  if (!insts.length) return false;
  const t = p.track;
  if (t?.kind === "part" && !sel.parts.includes(t.part!)) return false;
  if (t?.kind === "lyrics" && !sel.parts.includes(t.part!)) return false;
  const bars: number[] = p.bars === "pickup" ? [0] : p.bars ? Array.from({ length: p.bars.to - p.bars.from + 1 }, (_, i) => p.bars && p.bars !== "pickup" ? p.bars.from + i : 0) : [];
  return insts.some((inst) => (bars.length ? bars.some((b) => keys.has(`${inst}|${b}`)) : [...keys].some((k) => k.startsWith(`${inst}|`))));
}

function hintFor(a: ResolvedBar, b: ResolvedBar): string {
  if (a.instance === b.instance) return `--bars "${a.instance}/bar ${Math.min(a.sectionBar, b.sectionBar)}-${Math.max(a.sectionBar, b.sectionBar)}"`;
  return `--bars "${a.instance}/bar ${a.sectionBar}..${b.instance}/bar ${b.sectionBar}"`;
}

/** Selection boundary checks: ties, ramps, hairpins and legato techniques that a boundary cuts (§18.5). */
function boundaryProblems(sel: Selection, all: ResolvedBar[], from: number, to: number): Diagnostic[] {
  const out: Diagnostic[] = [];
  const evPath = (b: ResolvedBar, part: string, e: any) => `${b.instance}/${part}/${b.sectionBar === 0 ? "pickup" : `bar ${b.sectionBar}`}/@${e.at}${(e.voice ?? 1) !== 1 ? `/v${e.voice}` : ""}`;
  for (const part of sel.parts) {
    // flat note list per voice
    const seq: { bi: number; e: any }[] = [];
    all.forEach((b, bi) => {
      for (const e of b.parts[part]?.events ?? []) if (e.type !== "dynamic" && e.dur !== "grace") seq.push({ bi, e });
    });
    const voices = new Set(seq.map((s) => s.e.voice ?? 1));
    for (const v of voices) {
      const vs = seq.filter((s) => (s.e.voice ?? 1) === v);
      for (let i = 0; i + 1 < vs.length; i++) {
        const a = vs[i];
        const b = vs[i + 1];
        const linked = a.e.mods?.tie || a.e.mods?.slide === true || b.e.mods?.hammer || b.e.mods?.pull;
        if (!linked) continue;
        const inA = a.bi >= from && a.bi <= to;
        const inB = b.bi >= from && b.bi <= to;
        if (inA !== inB) {
          const what = a.e.mods?.tie ? "a tie" : "a legato technique";
          const cut = inA ? a : b;
          out.push(
            diag("E-SELECTION", evPath(all[cut.bi], part, cut.e), `The selection ${inA ? "ends" : "starts"} inside ${what}. Use ${hintFor(all[Math.min(a.bi, b.bi)], all[Math.max(a.bi, b.bi)])}.`, {
              hint: hintFor(all[Math.min(a.bi, b.bi)], all[Math.max(a.bi, b.bi)]),
            }),
          );
        }
      }
      // letring rings to the end of its instance: fine unless the selection ends inside that instance
      for (const s of vs) {
        if (!s.e.mods?.letring || s.bi < from || s.bi > to) continue;
        const inst = all[s.bi].instance;
        const lastOfInst = all.reduce((m, b, i) => (b.instance === inst ? i : m), s.bi);
        if (lastOfInst > to)
          out.push(diag("E-SELECTION", evPath(all[s.bi], part, s.e), "The selection ends while a let-ring note still sounds.", { hint: hintFor(all[s.bi], all[lastOfInst]) }));
      }
    }
    // hairpins
    const marks: { bi: number; e: any }[] = [];
    all.forEach((b, bi) => (b.parts[part]?.events ?? []).forEach((e: any) => e.type === "dynamic" && marks.push({ bi, e })));
    marks.forEach((m, i) => {
      if (m.e.mark !== "cresc" && m.e.mark !== "dim") return;
      const end = marks.slice(i + 1).find((x) => !["cresc", "dim", "sfz"].includes(x.e.mark));
      if (!end) return;
      const inA = m.bi >= from && m.bi <= to;
      const inB = end.bi >= from && end.bi <= to;
      if (inA !== inB) out.push(diag("E-SELECTION", evPath(all[m.bi], part, m.e), "The selection cuts a hairpin.", { hint: hintFor(all[m.bi], all[end.bi]) }));
    });
  }
  // tempo ramps
  all.forEach((b, bi) => {
    for (const e of b.events ?? []) {
      if (!e.ramp) continue;
      const ui = all.findIndex((x) => x.instance === b.instance && x.pass === b.pass && x.sectionBar === e.ramp.until.bar);
      const inA = bi >= from && bi <= to;
      const inB = ui >= from && ui <= to;
      if (inA !== inB) out.push(diag("E-SELECTION", `${b.instance}`, "The selection cuts a tempo ramp.", { hint: hintFor(b, all[ui]) }));
    }
  });
  return out;
}

/** Checks a selection object against the song (§18.5). */
export function checkSelection(song: Song, sel: Selection): Diagnostic[] {
  const out: Diagnostic[] = [];
  if (!sel || !Array.isArray(sel.parts) || sel.parts.length === 0) return [diag("E-SELECTION", "song", "A selection names at least one part.")];
  for (const p of sel.parts) if (!(song.parts ?? []).some((x: any) => x.id === p)) out.push(diag("E-SELECTION", `*/${p}`, `Unknown part ${p}.`));
  const ids = (song.arrangement ?? []).map((i: any) => i.id);
  for (const end of [sel.from, sel.to]) {
    if (!end) continue;
    if (!ids.includes(end.instance)) out.push(diag("E-SELECTION", end.instance || "song", `Unknown instance ${end.instance}.`));
    else if (end.bar !== undefined) {
      const inst = song.arrangement.find((i: any) => i.id === end.instance);
      const sec = (song.sections ?? []).find((s: any) => s.id === inst?.section);
      if (!sec || end.bar > sec.bars || (end.bar === 0 && !sec.pickup)) out.push(diag("E-SELECTION", end.instance, `${end.instance} has no bar ${end.bar}.`));
    }
  }
  if (!out.length && sel.from && sel.to) {
    const all = resolve(song).resolved.bars;
    const f = all.findIndex((b) => b.instance === sel.from!.instance && (sel.from!.bar === undefined || b.sectionBar === sel.from!.bar));
    let t = -1;
    all.forEach((b, i) => b.instance === sel.to!.instance && (sel.to!.bar === undefined || b.sectionBar === sel.to!.bar) && (t = i));
    if (t < f) out.push(diag("E-SELECTION", sel.to.instance, "The selection ends before it starts."));
  }
  return out;
}

/** Exports a song or a selection. Nothing is returned in `files` unless `ok` is true. */
export function exportSong(song: Song, options: ExportOptions): ExportResult {
  const sel = options.selection;
  const fail = (diagnostics: Diagnostic[]): ExportResult => ({ ok: false, diagnostics, files: [] });
  const draft = song.meta?.draft === true;
  let diagnostics: Diagnostic[];
  let gaps: Diagnostic[] = [];
  if (!sel) {
    diagnostics = validate(song);
    if (hasErrors(diagnostics)) return fail(diagnostics.filter((d) => d.severity === "error"));
    if (draft) return fail([diag("E-DRAFT", "song", "This song is a draft; a full-song export needs a complete song. Select parts and bars to export a partial preview."), ...diagnostics.filter((d) => DRAFT_RELAXED.has(d.code) || d.code === "E-PICKUP-MISSING" || d.code === "E-OVERRIDE")]);
  } else {
    const selProblems = checkSelection(song, sel);
    if (selProblems.length) return fail(selProblems);
    // shape errors anywhere block; completeness problems block only inside the selection
    const relaxedView = { ...song, meta: { ...song.meta, draft: true } };
    const all = validate(relaxedView);
    const blocking = all.filter((d) => d.severity === "error");
    if (blocking.length) return fail(blocking);
    const { keys, all: bars, from, to } = selectedBars(song, sel);
    const inside = all.filter((d) => d.severity === "warning" && d.code.startsWith("E-") && inSelection(song, d, sel, keys)).map((d) => ({ ...d, severity: "error" as const }));
    if (inside.length) return fail(inside);
    const cut = boundaryProblems(sel, bars, from, to);
    if (cut.length) return fail(cut);
    gaps = all.filter((d) => d.severity === "warning" && d.code.startsWith("E-") && !inSelection(song, d, sel, keys));
    diagnostics = all.filter((d) => d.code.startsWith("W-"));
  }

  const parts: string[] = sel ? (song.parts ?? []).map((p: any) => p.id).filter((id: string) => sel.parts.includes(id)) : (song.parts ?? []).map((p: any) => p.id);
  // which parts need the fingering resolver (§17.2)
  const finger = (song.parts ?? [])
    .filter((p: any) => partStrings(song, p) && (options.to === "tab" || options.to === "musicxml" || channelMode(song, p) === "per-string"))
    .map((p: any) => p.id);
  const r = resolve(song, { selection: sel, fingering: finger });
  if (hasErrors(r.diagnostics)) return fail(r.diagnostics);
  const partial = !!sel;
  const stem = options.name + (partial ? ".partial" : "");
  const files: ExportFile[] = [];
  let entries: ReportEntry[] = r.inferences.filter((x) => parts.some((p) => x.path.includes(`/${p}/`)));

  if (options.to === "midi") {
    const written = options.feel === false ? ".written" : "";
    if (options.split === "parts") {
      for (const pid of parts) {
        const res = renderMidi(song, r.resolved, { parts: [pid], feel: options.feel, partial });
        if (res.diagnostics.length) return fail(res.diagnostics);
        files.push({ name: `${stem}.${pid}${written}.mid`, bytes: writeMidi(res.data), midi: res.data });
        entries.push(...res.report);
      }
    } else {
      const res = renderMidi(song, r.resolved, { parts, feel: options.feel, partial });
      if (res.diagnostics.length) return fail(res.diagnostics);
      files.push({ name: `${stem}${written}.mid`, bytes: writeMidi(res.data), midi: res.data });
      entries.push(...res.report);
    }
  } else if (options.to === "musicxml") {
    const x = toMusicXml(song, r.resolved, parts);
    files.push({ name: `${stem}.musicxml`, bytes: new TextEncoder().encode(x.text) });
    entries.push(...x.report);
  } else {
    const t = options.to === "chart" ? chordChart(song, r.resolved, parts) : options.to === "lyrics" ? lyricSheet(song, r.resolved, parts) : tabText(song, r.resolved, parts);
    files.push({ name: `${stem}.${EXT[options.to]}`, bytes: new TextEncoder().encode(t.text) });
    entries.push(...t.report);
  }
  const report: ConversionReport = {
    songstencilReport: 1,
    tool: `songstencil ${VERSION}`,
    format: options.to,
    direction: "export",
    source: options.source ?? `${options.name}.songstencil.json`,
    songHash: songHash(song),
    outputs: files.map((f) => f.name),
    scope: { partial, parts, ...(sel ? { selection: clone(sel) } : {}) },
    ...(r.fingered.some((p) => parts.includes(p)) ? { resolverProfile: RESOLVER_PROFILE } : {}),
    entries: groupReport(entries),
    ...(options.showGaps ? { gaps } : {}),
  };
  return { ok: true, diagnostics, files, report, reportName: `${stem}.${options.to}.report.json`, resolved: r.resolved };
}

export { Frac };
