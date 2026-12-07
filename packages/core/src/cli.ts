#!/usr/bin/env node
// songstencil command-line interface (docs/cli.md). A thin shell over the core: it reads and writes files.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { basename, dirname, join, resolve as resolvePath } from "node:path";
import { parseSong } from "./parse.js";
import { validate } from "./validate.js";
import { isSong, schemaDiagnostics } from "./schema.js";
import { format, songHash } from "./canonical.js";
import { resolve, type Selection } from "./resolve.js";
import { applyBatch } from "./batch.js";
import { exportSong, type ExportFormat } from "./export.js";
import { formatDiagnostic, hasErrors, type Diagnostic } from "./diagnostics.js";
import { printBar, type Ev } from "./musicstring.js";
import { Frac } from "./fraction.js";
import { keyName } from "./pitch.js";
import { meterLength } from "./song.js";
import { instanceLyrics } from "./resolve.js";
import { VERSION } from "./version.js";
import { importMusicXml } from "./musicxml-import.js";
import { readMxl, decodeXmlBytes } from "./xml.js";
import { inflateRawSync } from "node:zlib";

const EXIT = { OK: 0, ERRORS: 1, USAGE: 2, IO: 3, REFUSED: 4, INTERNAL: 70 };

class Usage extends Error {}
class IoError extends Error {}

const HELP = `songstencil ${VERSION} — validate, resolve and export Song Stencil files

Usage:
  songstencil validate <file>
  songstencil resolve <file> [--out <dir>]
  songstencil export <file> --to midi|musicxml|chart|lyrics|tab [--split parts] [--no-feel]
                     [--parts <ids>] [--bars <range>] [--show-gaps] [--out <dir>] [--force] [--report <path>|-]
  songstencil format <file> [--write | --check]
  songstencil hash <file>
  songstencil apply <file> <batch.json> [--write]
  songstencil import <file.musicxml|.xml|.mxl> [--out <dir>] [--force] [--report <path>|-]

Options for every command:
  --json      machine-readable JSON on standard output
  --strict    treat warnings as errors for the exit code
  --quiet     print nothing on success
  --name <n>  output stem when the song is read from standard input ("-")
  --version, --help

Exit codes: 0 success, 1 errors in the song/batch/selection, 2 usage, 3 file could not be read
or written, 4 refused (draft export or existing output without --force), 70 internal error.
See docs/cli.md.`;

interface Args {
  cmd: string;
  files: string[];
  flags: Record<string, string | boolean>;
}

const VALUE_FLAGS = new Set(["to", "split", "parts", "bars", "out", "report", "name"]);
const BOOL_FLAGS = new Set(["json", "strict", "quiet", "version", "help", "no-feel", "show-gaps", "force", "write", "check"]);

function parseArgs(argv: string[]): Args {
  const files: string[] = [];
  const flags: Record<string, string | boolean> = {};
  let cmd = "";
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, inline] = a.slice(2).split(/=(.*)/s, 2);
      if (VALUE_FLAGS.has(k)) {
        const v = inline ?? argv[++i];
        if (v === undefined) throw new Usage(`--${k} needs a value`);
        flags[k] = v;
      } else if (BOOL_FLAGS.has(k)) flags[k] = true;
      else throw new Usage(`unknown option --${k}`);
    } else if (!cmd) cmd = a;
    else files.push(a);
  }
  return { cmd, files, flags };
}

function readText(file: string): string {
  try {
    return file === "-" ? readFileSync(0, "utf8") : readFileSync(file, "utf8");
  } catch (e) {
    throw new IoError(`cannot read ${file}: ${(e as Error).message}`);
  }
}

function stemOf(file: string, flags: Args["flags"]): string {
  if (typeof flags.name === "string") return flags.name;
  if (file === "-") throw new Usage("a song read from standard input needs --name <name> for any command that writes files");
  return basename(file).replace(/\.songstencil\.json$/, "").replace(/\.json$/, "");
}

/** Parses --bars and --parts into a selection object (docs/cli.md section 4). */
export function parseSelection(parts: string | undefined, bars: string | undefined): Selection | undefined {
  if (bars !== undefined && parts === undefined) throw new Usage("--bars needs --parts");
  if (parts === undefined) return undefined;
  const ids = parts.split(",").map((s) => s.trim()).filter(Boolean);
  if (!ids.length || ids.some((p) => !/^[a-z][a-z0-9-]*$/.test(p))) throw new Usage(`--parts takes part ids separated by commas: ${parts}`);
  const sel: Selection = { parts: ids };
  if (bars === undefined) return sel;
  const pos = (t: string) => {
    const m = /^([a-z][a-z0-9-]*\.[1-9][0-9]*)(?:\/(?:bar ([0-9]+)(?:-([0-9]+))?|(pickup)))?$/.exec(t.trim());
    if (!m) throw new Usage(`malformed --bars position "${t}"`);
    const from = m[4] ? 0 : m[2] !== undefined ? Number(m[2]) : undefined;
    const to = m[4] ? 0 : m[3] !== undefined ? Number(m[3]) : from;
    return { instance: m[1], from, to };
  };
  const [a, b] = bars.split("..");
  const pa = pos(a);
  const pb = b !== undefined ? pos(b) : pa;
  sel.from = pa.from === undefined ? { instance: pa.instance } : { instance: pa.instance, bar: pa.from };
  sel.to = pb.to === undefined ? { instance: pb.instance } : { instance: pb.instance, bar: pb.to };
  return sel;
}

function printDiags(ds: Diagnostic[], quiet: boolean) {
  for (const d of ds) process.stderr.write(formatDiagnostic(d) + (d.hint ? ` Hint: ${d.hint}` : "") + "\n");
  const e = ds.filter((d) => d.severity === "error").length;
  const w = ds.length - e;
  if (!quiet || ds.length) process.stderr.write(`${e} error${e === 1 ? "" : "s"}, ${w} warning${w === 1 ? "" : "s"}\n`);
}

function load(file: string): { song: any; diagnostics: Diagnostic[] } {
  const r = parseSong(readText(file));
  return { song: r.song, diagnostics: r.diagnostics };
}

function writeOut(path: string, data: string | Uint8Array, force: boolean) {
  if (existsSync(path) && !force) return false;
  try {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
  } catch (e) {
    throw new IoError(`cannot write ${path}: ${(e as Error).message}`);
  }
  return true;
}

/** The readable bar-by-bar listing of `resolve` (docs/cli.md section 6). */
export function resolvedListing(song: any, resolved: any): string {
  const lines: string[] = [];
  const first = resolved.bars[0];
  const count = resolved.bars.filter((b: any) => !b.partial).length;
  lines.push(`${song.meta?.title ?? "Untitled"}${resolved.partial ? " (partial)" : ""} · ${first ? keyName(first.key) : ""} · ${first?.meter.sig ?? ""} · ${first?.tempo.bpm ?? ""} bpm · ${count} bar${count === 1 ? "" : "s"}`);
  const lyr = instanceLyrics(song);
  const overridden = new Map<string, number[]>();
  for (const inst of song.arrangement ?? []) {
    (inst.overrides ?? []).forEach((op: any, i: number) => {
      const part = String(op.target).split("/")[0];
      const k = `${inst.id}|${part}`;
      overridden.set(k, [...(overridden.get(k) ?? []), i]);
    });
  }
  for (const b of resolved.bars) {
    lines.push("");
    const len = b.partial ? null : meterLength(b.meter);
    const chords = b.chords.map((c: any) => c.symbol).join(" | ");
    lines.push(`bar ${String(b.songBar).padEnd(3)} ${b.instance} ${b.sectionBar === 0 ? "pickup" : `bar ${b.sectionBar}`}${b.pass > 1 ? ` (pass ${b.pass})` : ""}   ${chords}${b.events?.length ? "   " + b.events.map((e: any) => (e.tempo ? `tempo → ${e.tempo.bpm}${e.ramp ? " (ramp)" : ""} at ${e.at.offset}` : e.key ? `key → ${keyName(e.key)}` : "")).join(", ") : ""}`);
    for (const [pid, entry] of Object.entries<any>(b.parts)) {
      const evs: Ev[] = entry.events.map((e: any) => {
        const c = { ...e };
        if (c.tag) c.tag = c.tag.split("@")[0];
        if (c.type === "symbol") {
          delete c.positions;
          delete c.voicing;
          delete c.voicingAuto;
        }
        if (c.position && !c.position.auto) c.position = { string: c.position.string, fret: c.position.fret };
        return c;
      });
      const text = printBar(evs, len ?? Frac.parse(entry.events.reduce((a: string, e: any) => a, "1"))) ?? JSON.stringify(entry.events);
      const extras = [entry.pattern, ...new Set(entry.events.filter((e: any) => e.voicing).map((e: any) => e.voicing))].filter(Boolean).join(", ");
      const words = lyr.get(b.instance)?.[pid]?.[b.sectionBar] ?? "";
      const ov = overridden.get(`${b.instance}|${pid}`);
      const note = [words, extras, ov ? `(override ${ov.join(", ")})` : ""].filter(Boolean).join("   ");
      lines.push(`  ${pid.padEnd(6)}${String(entry.dynamics).padEnd(5)}${text.padEnd(44)} ${note}`.trimEnd());
    }
  }
  return lines.join("\n") + "\n";
}

function run(argv: string[]): number {
  const args = parseArgs(argv);
  const { cmd, files, flags } = args;
  const json = !!flags.json;
  const quiet = !!flags.quiet;
  if (flags.version) {
    process.stdout.write(`songstencil ${VERSION}\n`);
    return EXIT.OK;
  }
  if (flags.help || !cmd) {
    process.stdout.write(HELP + "\n");
    return cmd || flags.help ? EXIT.OK : EXIT.USAGE;
  }
  const exitFor = (ds: Diagnostic[]) => (hasErrors(ds) ? EXIT.ERRORS : flags.strict && ds.length ? EXIT.ERRORS : EXIT.OK);
  const need = (n: number) => {
    if (files.length !== n) throw new Usage(`${cmd} takes ${n} file argument${n > 1 ? "s" : ""}`);
  };

  switch (cmd) {
    case "validate": {
      need(1);
      const { song, diagnostics } = load(files[0]);
      const ds = song ? [...diagnostics, ...validate(song)] : diagnostics;
      if (json) process.stdout.write(JSON.stringify({ ok: !hasErrors(ds), diagnostics: ds }, null, 2) + "\n");
      else {
        printDiags(ds, quiet);
        if (song?.meta?.draft && !hasErrors(ds)) process.stderr.write("This song is a draft: completeness issues are shown as warnings (§18.5).\n");
      }
      return exitFor(ds);
    }
    case "resolve": {
      need(1);
      const { song, diagnostics } = load(files[0]);
      if (!song) {
        printDiags(diagnostics, quiet);
        return EXIT.ERRORS;
      }
      const ds = validate(song);
      if (hasErrors(ds) && !song.meta?.draft) {
        if (json) process.stdout.write(JSON.stringify({ ok: false, diagnostics: ds }, null, 2) + "\n");
        else printDiags(ds, quiet);
        return EXIT.ERRORS;
      }
      const r = resolve(song, { fingering: true });
      const all = [...ds, ...r.diagnostics];
      if (typeof flags.out === "string") {
        const path = join(flags.out, `${stemOf(files[0], flags)}.resolved.json`);
        if (!writeOut(path, JSON.stringify(r.resolved, null, 2) + "\n", !!flags.force)) {
          process.stderr.write(`${path} exists; use --force to replace it\n`);
          return EXIT.REFUSED;
        }
        if (!quiet) process.stderr.write(`wrote ${path}\n`);
      } else if (json) process.stdout.write(JSON.stringify(r.resolved, null, 2) + "\n");
      else process.stdout.write(resolvedListing(song, r.resolved));
      if (all.length && !json) printDiags(all, quiet);
      return exitFor(all);
    }
    case "export": {
      need(1);
      const to = flags.to as ExportFormat;
      if (!["midi", "musicxml", "chart", "lyrics", "tab"].includes(String(to))) throw new Usage("--to must be midi, musicxml, chart, lyrics or tab");
      if (flags.split !== undefined && flags.split !== "parts") throw new Usage("--split takes the value parts");
      if (flags.split && to !== "midi") throw new Usage("--split parts applies to MIDI export");
      const selection = parseSelection(flags.parts as string | undefined, flags.bars as string | undefined);
      const name = stemOf(files[0], flags);
      const { song, diagnostics } = load(files[0]);
      if (!song) {
        printDiags(diagnostics, quiet);
        return EXIT.ERRORS;
      }
      const r = exportSong(song, { to, split: flags.split ? "parts" : undefined, feel: !flags["no-feel"], selection, showGaps: !!flags["show-gaps"], name, source: basename(files[0]) });
      if (!r.ok) {
        if (json) process.stdout.write(JSON.stringify({ ok: false, diagnostics: r.diagnostics }, null, 2) + "\n");
        else printDiags(r.diagnostics, quiet);
        return r.diagnostics.some((d) => d.code === "E-DRAFT") ? EXIT.REFUSED : EXIT.ERRORS;
      }
      if (flags.strict && r.diagnostics.length) {
        // --strict: warnings fail the run, and a failing run writes nothing (docs/cli.md section 2)
        if (json) process.stdout.write(JSON.stringify({ ok: false, diagnostics: r.diagnostics }, null, 2) + "\n");
        else printDiags(r.diagnostics, quiet);
        return EXIT.ERRORS;
      }
      const outDir = typeof flags.out === "string" ? flags.out : files[0] === "-" ? "." : dirname(files[0]);
      const reportTarget = typeof flags.report === "string" ? flags.report : join(outDir, r.reportName!);
      const targets = r.files.map((f) => join(outDir, f.name));
      const force = !!flags.force;
      const existing = [...targets, ...(reportTarget === "-" ? [] : [reportTarget])].filter((p) => existsSync(p));
      if (existing.length && !force) {
        process.stderr.write(`${existing.join(", ")} already exist${existing.length === 1 ? "s" : ""}; use --force to replace\n`);
        return EXIT.REFUSED;
      }
      r.files.forEach((f, i) => writeOut(targets[i], f.bytes, true));
      const reportJson = JSON.stringify(r.report, null, 2) + "\n";
      if (reportTarget === "-") process.stdout.write(reportJson);
      else writeOut(reportTarget, reportJson, true);
      if (json && reportTarget !== "-") process.stdout.write(JSON.stringify({ ok: true, diagnostics: r.diagnostics, outputs: targets, report: reportTarget }, null, 2) + "\n");
      if (r.diagnostics.length && !json) printDiags(r.diagnostics, quiet);
      if (flags["show-gaps"] && r.report!.gaps?.length && !json) {
        process.stderr.write("Unfinished material outside the selection:\n");
        for (const g of r.report!.gaps) process.stderr.write("  " + formatDiagnostic(g) + "\n");
      }
      if (!quiet && !json) {
        for (const t of targets) process.stderr.write(`wrote ${t}\n`);
        if (reportTarget !== "-") process.stderr.write(`report: ${reportTarget} (${r.report!.entries.length} entr${r.report!.entries.length === 1 ? "y" : "ies"})\n`);
      }
      return exitFor(r.diagnostics);
    }
    case "format": {
      need(1);
      const text = readText(files[0]);
      const { song, diagnostics } = parseSong(text);
      if (!song) {
        printDiags(diagnostics, quiet);
        return EXIT.ERRORS;
      }
      if (!isSong(song)) {
        printDiags(schemaDiagnostics(song), quiet);
        return EXIT.ERRORS;
      }
      const out = format(song);
      if (flags.check) {
        const same = out === text;
        if (!quiet) process.stderr.write(same ? "canonical\n" : `${files[0]} is not in canonical form\n`);
        return same ? EXIT.OK : EXIT.ERRORS;
      }
      if (flags.write) {
        if (files[0] === "-") throw new Usage("--write needs a file");
        writeOut(files[0], out, true);
        return EXIT.OK;
      }
      process.stdout.write(out);
      return EXIT.OK;
    }
    case "hash": {
      need(1);
      const { song, diagnostics } = load(files[0]);
      if (!song) {
        printDiags(diagnostics, quiet);
        return EXIT.ERRORS;
      }
      const h = songHash(song);
      process.stdout.write(json ? JSON.stringify({ songHash: h }) + "\n" : h + "\n");
      return EXIT.OK;
    }
    case "apply": {
      need(2);
      const { song, diagnostics } = load(files[0]);
      if (!song) {
        printDiags(diagnostics, quiet);
        return EXIT.ERRORS;
      }
      let batch: any;
      try {
        batch = JSON.parse(readText(files[1]));
      } catch (e) {
        if (e instanceof IoError) throw e;
        throw new Usage(`${files[1]} is not JSON`);
      }
      const r = applyBatch(song, batch);
      if (!r.applied) {
        if (json) process.stdout.write(JSON.stringify({ ok: false, applied: false, diagnostics: r.diagnostics }, null, 2) + "\n");
        else printDiags(r.diagnostics, quiet);
        return EXIT.ERRORS;
      }
      const out = format(r.song);
      if (flags.write) writeOut(files[0], out, true);
      else if (json) process.stdout.write(JSON.stringify({ ok: true, applied: true, diagnostics: r.diagnostics, song: JSON.parse(out) }, null, 2) + "\n");
      else process.stdout.write(out);
      return exitFor(r.diagnostics);
    }
    case "import": {
      need(1);
      if (files[0] === "-" && typeof flags.name !== "string") throw new Usage("a score read from standard input needs --name <name>");
      let bytes: Uint8Array;
      try {
        bytes = files[0] === "-" ? readFileSync(0) : readFileSync(files[0]);
      } catch (e) {
        throw new IoError(`cannot read ${files[0]}: ${(e as Error).message}`);
      }
      let xml: string;
      try {
        xml = bytes[0] === 0x50 && bytes[1] === 0x4b ? readMxl(bytes, (b) => inflateRawSync(b)) : decodeXmlBytes(bytes);
      } catch (e) {
        const d: Diagnostic = { severity: "error", code: "E-SYNTAX", path: "song", message: `${files[0]} is not a readable MusicXML file: ${(e as Error).message}` };
        if (json) process.stdout.write(JSON.stringify({ ok: false, diagnostics: [d] }, null, 2) + "\n");
        else printDiags([d], quiet);
        return EXIT.ERRORS;
      }
      const source = files[0] === "-" ? "-" : basename(files[0]);
      const r = importMusicXml(xml, { source });
      if (!r.song) {
        if (json) process.stdout.write(JSON.stringify({ ok: false, diagnostics: r.diagnostics }, null, 2) + "\n");
        else printDiags(r.diagnostics, quiet);
        return EXIT.ERRORS;
      }
      const stem = typeof flags.name === "string" ? flags.name : basename(files[0]).replace(/\.(musicxml|xml|mxl)$/i, "");
      const outDir = typeof flags.out === "string" ? flags.out : files[0] === "-" ? "." : dirname(files[0]);
      const target = join(outDir, `${stem}.songstencil.json`);
      const reportTarget = typeof flags.report === "string" ? flags.report : join(outDir, `${stem}.import.report.json`);
      const existing = [target, ...(reportTarget === "-" ? [] : [reportTarget])].filter((p) => existsSync(p));
      if (existing.length && !flags.force) {
        process.stderr.write(`${existing.join(", ")} already exist${existing.length === 1 ? "s" : ""}; use --force to replace\n`);
        return EXIT.REFUSED;
      }
      writeOut(target, r.text!, true);
      const reportJson = JSON.stringify(r.report, null, 2) + "\n";
      if (reportTarget === "-") process.stdout.write(reportJson);
      else writeOut(reportTarget, reportJson, true);
      if (json && reportTarget !== "-") process.stdout.write(JSON.stringify({ ok: r.ok, draft: !!r.song.meta.draft, diagnostics: r.diagnostics, output: target, report: reportTarget, summary: r.report!.summary }, null, 2) + "\n");
      else if (!json && r.diagnostics.length) printDiags(r.diagnostics, quiet);
      if (!quiet && !json) {
        process.stderr.write(`wrote ${target}${r.song.meta.draft ? " (draft: see the diagnostics)" : ""}\n`);
        if (reportTarget !== "-") process.stderr.write(`report: ${reportTarget} (${r.report!.entries.length} entr${r.report!.entries.length === 1 ? "y" : "ies"})\n`);
      }
      return exitFor(r.diagnostics);
    }
    default:
      throw new Usage(`unknown command "${cmd}"`);
  }
}

function main() {
  let code: number;
  try {
    code = run(process.argv.slice(2));
  } catch (e) {
    if (e instanceof Usage) {
      process.stderr.write(`songstencil: ${e.message}\nRun "songstencil --help" for usage.\n`);
      code = EXIT.USAGE;
    } else if (e instanceof IoError) {
      process.stderr.write(`songstencil: ${e.message}\n`);
      code = EXIT.IO;
    } else {
      process.stderr.write(`songstencil: internal error: ${(e as Error)?.stack ?? e}\nThis is a bug; please report it at https://github.com/jxburros/SongStencil/issues\n`);
      code = EXIT.INTERNAL;
    }
  }
  process.exitCode = code;
}

const invoked = process.argv[1] ? resolvePath(process.argv[1]) : "";
if (invoked.endsWith("cli.js") || invoked.endsWith("songstencil")) main();
