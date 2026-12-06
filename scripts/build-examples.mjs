#!/usr/bin/env node
// Regenerates every deliverable under examples/ from its Song Stencil source, through the CLI.
//
//   node scripts/build-examples.mjs            regenerate everything (needs MuseScore 3, FluidSynth, ffmpeg)
//   node scripts/build-examples.mjs --check    regenerate the deterministic outputs in a temporary directory
//                                              and fail if any differs from the committed copy
//   node scripts/build-examples.mjs --no-media regenerate only the deterministic outputs
//
// Deterministic outputs (compared by --check and CI): MIDI files, their decoded event lists, MusicXML,
// chord charts, lyric sheets, tab, conversion reports, resolved listings and command transcripts.
// Media (PDF, PNG score image, MP3 audio) depend on the notation tool, synthesizer and encoder versions
// and are not byte-stable; --check only verifies that they exist. Tool versions are pinned in
// examples/README.md.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, copyFileSync, mkdtempSync } from "node:fs";
import { join, dirname, basename, relative } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = join(ROOT, "packages/core/dist/cli.js");
const SOUNDFONT = process.env.SONGSTENCIL_SOUNDFONT ?? "/usr/share/sounds/sf2/FluidR3_GM.sf2";
const MSCORE = process.env.SONGSTENCIL_MSCORE ?? "mscore3";

const args = new Set(process.argv.slice(2));
const CHECK = args.has("--check");
const MEDIA = !CHECK && !args.has("--no-media");
const MEDIA_EXT = new Set([".pdf", ".png", ".mp3"]);

if (!existsSync(CLI)) {
  console.error("Build the package first: npm run build");
  process.exit(2);
}
const { decodeMidi } = await import(join(ROOT, "packages/core/dist/index.js"));

/** Runs the CLI in `cwd`; returns its exit code and output. */
function cli(cwd, argv) {
  const r = spawnSync(process.execPath, [CLI, ...argv], { cwd, encoding: "utf8" });
  if (r.status === 70 || r.status === null) throw new Error(`songstencil ${argv.join(" ")} crashed:\n${r.stderr}`);
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** A transcript of commands as a reader would type them, with their exit codes and messages. */
class Transcript {
  constructor() {
    this.lines = [];
  }
  run(cwd, argv, expectCode) {
    const r = cli(cwd, argv);
    if (expectCode !== undefined && r.code !== expectCode) throw new Error(`songstencil ${argv.join(" ")} exited ${r.code}, expected ${expectCode}:\n${r.stderr}`);
    this.lines.push(`$ songstencil ${argv.map((a) => (/[\s*]/.test(a) ? `'${a}'` : a)).join(" ")}`);
    const out = (r.stderr + (argv.includes("--json") ? r.stdout : "")).trimEnd();
    if (out) this.lines.push(out);
    this.lines.push(`(exit ${r.code})`, "");
    return r;
  }
  text() {
    return this.lines.join("\n");
  }
}

/** Decoded MIDI events in the layout of docs/midi-export.md section 5, one event per line. */
function eventsJson(bytes) {
  const d = decodeMidi(bytes);
  const tracks = d.tracks.map((t) => `    { "name": ${JSON.stringify(t.name)}, "events": [\n${t.events.map((e) => "      " + JSON.stringify(e)).join(",\n")}\n    ] }`);
  return `{\n  "format": ${d.format},\n  "ppq": ${d.ppq},\n  "tracks": [\n${tracks.join(",\n")}\n  ]\n}\n`;
}

function tool(cmd, argv, opts = {}) {
  const r = spawnSync(cmd, argv, { encoding: "utf8", env: { ...process.env, QT_QPA_PLATFORM: "offscreen" }, ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${argv.join(" ")} failed (${r.status}):\n${r.stderr}${r.error ?? ""}`);
  return r;
}

/** Score PDF and a trimmed PNG of page one, rendered by MuseScore from the exported MusicXML. */
function score(xml, stem) {
  tool(MSCORE, ["-o", `${stem}.pdf`, xml]);
  tool(MSCORE, ["-r", "150", "-T", "20", "-o", `${stem}.png`, xml]);
  // MuseScore names each page <stem>-<n>.png; keep page one as the score image.
  const dir = dirname(stem);
  const pages = readdirSync(dir).filter((f) => f.startsWith(basename(stem) + "-") && /-\d+\.png$/.test(f)).sort();
  if (pages.length) {
    copyFileSync(join(dir, pages[0]), `${stem}.png`);
    for (const p of pages) rmSync(join(dir, p));
  }
}

/** MP3 audio of a MIDI file through FluidSynth and the FluidR3 GM SoundFont. */
function audio(mid, mp3) {
  const wav = mp3.replace(/\.mp3$/, ".wav");
  tool("fluidsynth", ["-ni", "-q", "-g", "0.6", "-r", "44100", "-F", wav, SOUNDFONT, mid]);
  tool("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", wav, "-af", "silenceremove=stop_periods=-1:stop_duration=1.5:stop_threshold=-60dB", "-codec:a", "libmp3lame", "-qscale:a", "5", "-map_metadata", "-1", mp3]);
  rmSync(wav);
}

/** Every text export of one song, plus decoded MIDI events. Returns the transcript. */
function exportAll(dir, src, out, extra = [], t = new Transcript()) {
  for (const to of ["midi", "musicxml", "chart", "lyrics", "tab"]) t.run(dir, ["export", src, "--to", to, ...extra, "--out", out, "--force"], 0);
  return t;
}

function writeEvents(dir, out) {
  for (const f of readdirSync(join(dir, out)).filter((f) => f.endsWith(".mid")))
    writeFileSync(join(dir, out, f.replace(/\.mid$/, ".midi-events.json")), eventsJson(readFileSync(join(dir, out, f))));
}

function media(dir, out) {
  if (!MEDIA) return;
  for (const f of readdirSync(join(dir, out))) {
    const p = join(dir, out, f);
    if (f.endsWith(".musicxml")) score(p, p.replace(/\.musicxml$/, ""));
    if (f.endsWith(".mid")) audio(p, p.replace(/\.mid$/, ".mp3"));
  }
}

// ----------------------------------------------------------------------------------------------------
// The examples. Each builder writes into `base` (the example directory or, for --check, a copy of it).

const EXAMPLES = {
  "first-song": (dir) => {
    const src = "morning-light.songstencil.json";
    const t = new Transcript();
    t.run(dir, ["validate", src], 0);
    exportAll(dir, src, "generated", [], t);
    writeFileSync(join(dir, "generated/morning-light.resolved.txt"), cli(dir, ["resolve", src]).stdout);
    writeEvents(dir, "generated");
    writeFileSync(join(dir, "generated/commands.txt"), t.text());
    media(dir, "generated");
  },

  "hold-the-line": (dir) => {
    const src = "hold-the-line.songstencil.json";
    const t = new Transcript();
    t.run(dir, ["validate", src], 0);
    exportAll(dir, src, "generated", [], t);
    t.run(dir, ["export", src, "--to", "midi", "--split", "parts", "--out", "generated/parts", "--force"], 0);
    writeFileSync(join(dir, "generated/hold-the-line.resolved.txt"), cli(dir, ["resolve", src]).stdout);
    writeEvents(dir, "generated");
    writeEvents(dir, "generated/parts");
    writeFileSync(join(dir, "generated/commands.txt"), t.text());
    media(dir, "generated");
  },

  "final-chorus-edit": (dir) => {
    const t = new Transcript();
    // The shared correction: one batch on the section definition reaches both choruses.
    const ok = t.run(dir, ["apply", "before.songstencil.json", "fix-chorus-melody.batch.json"], 0);
    const after = readFileSync(join(dir, "after.songstencil.json"), "utf8");
    if (ok.stdout !== after) throw new Error("after.songstencil.json is not the result of applying fix-chorus-melody.batch.json to before.songstencil.json");
    // The locked solo refuses an edit, and the song is unchanged.
    t.run(dir, ["apply", "before.songstencil.json", "edit-locked-solo.batch.json"], 1);
    mkdirSync(join(dir, "generated"), { recursive: true });
    // Before and after, bar by bar, for the two choruses.
    for (const which of ["before", "after"]) {
      const listing = cli(dir, ["resolve", `${which}.songstencil.json`]).stdout;
      const blocks = listing.split("\n\n").filter((b) => /^bar \d+\s+chorus\.\d/.test(b));
      writeFileSync(join(dir, `generated/${which}.chorus-bars.txt`), blocks.join("\n\n") + "\n");
    }
    // Short excerpts: each chorus, before and after, every part.
    for (const which of ["before", "after"])
      for (const n of [1, 2])
        t.run(dir, ["export", `${which}.songstencil.json`, "--to", "midi", "--parts", "vox,lead,gtr", "--bars", `chorus.${n}`, "--name", `${which}.chorus-${n}`, "--out", "generated", "--force"], 0);
    writeEvents(dir, "generated");
    writeFileSync(join(dir, "generated/commands.txt"), t.text());
    if (MEDIA) for (const f of readdirSync(join(dir, "generated")).filter((f) => f.endsWith(".mid"))) audio(join(dir, "generated", f), join(dir, "generated", f.replace(/\.mid$/, ".mp3")));
    verifyEdit(dir);
  },

  "draft-export": (dir) => {
    const src = "late-shift.songstencil.json";
    const sel = ["--parts", "vox,keys", "--bars", "verse.1..chorus.1"];
    const t = new Transcript();
    t.run(dir, ["validate", src], 0);
    // The whole draft is refused (exit 4) ...
    t.run(dir, ["export", src, "--to", "midi", "--out", "generated"], 4);
    // ... two finished parts over the finished bars export, labelled partial, gaps listed separately ...
    t.run(dir, ["export", src, "--to", "midi", ...sel, "--show-gaps", "--out", "generated", "--force"], 0);
    for (const to of ["musicxml", "chart"]) t.run(dir, ["export", src, "--to", to, ...sel, "--out", "generated", "--force"], 0);
    // ... and an unfinished bar inside the selection still fails (exit 1).
    t.run(dir, ["export", src, "--to", "midi", "--parts", "vox,keys", "--bars", "bridge.1", "--out", "generated"], 1);
    writeEvents(dir, "generated");
    writeFileSync(join(dir, "generated/commands.txt"), t.text());
    media(dir, "generated");
    verifyDraft(dir);
  },
};

// ----------------------------------------------------------------------------------------------------
// Assertions the checklist asks for, run on every build.

function fail(msg) {
  throw new Error(msg);
}

function verifyEdit(dir) {
  const before = readFileSync(join(dir, "generated/before.chorus-bars.txt"), "utf8");
  const after = readFileSync(join(dir, "generated/after.chorus-bars.txt"), "utf8");
  const voxBar = (txt, inst, bar) => new RegExp(`^bar \\d+\\s+${inst.replace(".", "\\.")} bar ${bar}[^\\n]*\\n(?:.*\\n)*?  vox\\s+\\S+\\s+(.+?)\\s{2,}`, "m").exec(txt)?.[1];
  const lead = (txt, inst) => new RegExp(`${inst.replace(".", "\\.")} bar 2[^\\n]*\\n(?:.*\\n)*?  lead\\s+\\S+\\s+(.+)`, "m").exec(txt)?.[1].trim();
  for (const inst of ["chorus.1", "chorus.2"]) {
    if (voxBar(before, inst, 1) !== "G4:1/2 A4:1/2") fail(`${inst} bar 1 before: ${voxBar(before, inst, 1)}`);
    if (voxBar(after, inst, 1) !== "G4:1/2 B4:1/2") fail(`the shared correction did not reach ${inst}: ${voxBar(after, inst, 1)}`);
    if (lead(before, inst) !== lead(after, inst)) fail(`the locked solo changed in ${inst}`);
  }
  if (voxBar(after, "chorus.2", 2) !== "B4:1/2 D5:1/4 R:1/4") fail(`chorus.2's own ending did not survive: ${voxBar(after, "chorus.2", 2)}`);
  if (voxBar(after, "chorus.1", 2) !== "B4:3/4 R:1/4") fail(`chorus.1 bar 2 changed: ${voxBar(after, "chorus.1", 2)}`);
}

function verifyDraft(dir) {
  const files = readdirSync(join(dir, "generated"));
  for (const f of files) if (/\.(mid|musicxml|txt)$/.test(f) && f !== "commands.txt" && !f.includes(".partial.")) fail(`draft output ${f} is not labelled partial`);
  if (!files.includes("late-shift.partial.mid")) fail("the partial MIDI file is missing");
  const report = JSON.parse(readFileSync(join(dir, "generated/late-shift.partial.midi.report.json"), "utf8"));
  if (!report.scope?.partial) fail("the report scope is not partial");
  if (JSON.stringify(report.scope.parts) !== '["vox","keys"]') fail("the report scope does not list the two parts");
  const gaps = (report.gaps ?? []).map((g) => g.path).sort();
  if (JSON.stringify(gaps) !== JSON.stringify(["bridge/keys/bar 1", "bridge/lyrics/vox/bar 1", "verse/bass/bar 2"])) fail(`unexpected gaps: ${gaps}`);
  if (report.entries.some((e) => gaps.includes(e.path))) fail("gaps are mixed into the report entries");
  const t = readFileSync(join(dir, "generated/commands.txt"), "utf8");
  if (!/error E-DRAFT song/.test(t) || !/error E-BAR-SUM bridge\/keys\/bar 1/.test(t)) fail("the refusal and the failing selection are not in the transcript");
}

// ----------------------------------------------------------------------------------------------------

function listFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listFiles(join(dir, e.name), base) : [relative(base, join(dir, e.name))]));
}

const ext = (f) => f.slice(f.lastIndexOf("."));
let failed = false;
for (const [name, build] of Object.entries(EXAMPLES)) {
  const dir = join(ROOT, "examples", name);
  if (!CHECK) {
    // generated/ is rebuilt from scratch, except media when they are not being regenerated
    const keep = MEDIA ? [] : listFiles(join(dir, "generated")).filter((f) => MEDIA_EXT.has(ext(f)));
    const saved = keep.map((f) => [f, readFileSync(join(dir, "generated", f))]);
    rmSync(join(dir, "generated"), { recursive: true, force: true });
    build(dir);
    for (const [f, data] of saved) {
      mkdirSync(dirname(join(dir, "generated", f)), { recursive: true });
      writeFileSync(join(dir, "generated", f), data);
    }
    console.log(`examples/${name}: ${listFiles(join(dir, "generated")).length} files`);
    continue;
  }
  const work = mkdtempSync(join(tmpdir(), `songstencil-${name}-`));
  for (const f of listFiles(dir).filter((f) => !f.startsWith("generated/"))) {
    mkdirSync(dirname(join(work, f)), { recursive: true });
    copyFileSync(join(dir, f), join(work, f));
  }
  try {
    build(work);
  } catch (e) {
    console.error(`examples/${name}: ${e.message}`);
    failed = true;
    continue;
  }
  const fresh = listFiles(join(work, "generated")).sort();
  const committed = listFiles(join(dir, "generated")).sort();
  const problems = [];
  for (const f of fresh) {
    if (!committed.includes(f)) problems.push(`missing from the repository: ${f}`);
    else if (!readFileSync(join(work, "generated", f)).equals(readFileSync(join(dir, "generated", f)))) problems.push(`differs: ${f}`);
  }
  for (const f of committed) if (!fresh.includes(f) && !MEDIA_EXT.has(ext(f))) problems.push(`stale (no longer generated): ${f}`);
  // every MIDI file and every MusicXML file has its audio or score next to it
  for (const f of fresh) {
    const stem = f.replace(/\.[^.]+$/, "");
    if (f.endsWith(".mid") && !f.startsWith("parts/") && !committed.includes(`${stem}.mp3`)) problems.push(`no audio for ${f}`);
    if (f.endsWith(".musicxml") && !(committed.includes(`${stem}.pdf`) && committed.includes(`${stem}.png`))) problems.push(`no PDF or score image for ${f}`);
  }
  rmSync(work, { recursive: true, force: true });
  if (problems.length) {
    failed = true;
    console.error(`examples/${name}: out of date — run "npm run examples" and commit the result\n  ${problems.join("\n  ")}`);
  } else console.log(`examples/${name}: up to date (${fresh.length} files)`);
}
process.exit(failed ? 1 : 0);
