// MusicXML import (§22.3, docs/musicxml-import.md): fixtures, round trips, the CLI command.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, mkdtempSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { inflateRawSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { importMusicXml, readMxl, parseSong, exportSong, validate, parseBar, Frac } from "../dist/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "../../..");
const BASE = join(ROOT, "fixtures/musicxml-import");
const CLI = join(here, "../dist/cli.js");
const read = (p) => readFileSync(p, "utf8");
const json = (p) => JSON.parse(read(p));
const imp = (dir) => importMusicXml(read(join(BASE, dir, "input.musicxml")), { source: "input.musicxml" });

for (const name of readdirSync(BASE).sort()) {
  const dir = join(BASE, name);
  if (!existsSync(join(dir, "input.musicxml"))) continue;
  test(`musicxml-import/${name}`, () => {
    const r = imp(name);
    assert.equal(r.text, read(join(dir, "expected.songstencil.json")), "imported song differs (node scripts/import-fixtures.mjs rewrites it)");
    assert.deepEqual(JSON.parse(JSON.stringify(r.report)), json(join(dir, "expected.report.json")), "report differs");
    assert.deepEqual(JSON.parse(JSON.stringify(r.diagnostics)), json(join(dir, "expected.diagnostics.json")).diagnostics, "diagnostics differ");
    // the written song says the same thing when read back, and import is deterministic
    const { song } = parseSong(r.text);
    assert.deepEqual(validate(song), r.diagnostics);
    assert.equal(imp(name).text, r.text, "two imports differ");
    // every guess is attributed
    for (const p of song.provenance ?? []) assert.equal(p.author, "import:musicxml");
  });
}

test("MuseScore lick: positions, sounding pitches and the pull-off arrive unchanged", () => {
  const r = imp("musescore-guitar-lick");
  assert.ok(r.ok);
  assert.equal(r.song.meta.draft, undefined);
  const part = r.song.parts[0];
  assert.equal(part.instrument, "guitar.electric");
  const bar = parseBar(r.song.sections[0].parts[part.id].bars[1], "part", Frac.of(1)).events.filter((e) => e.type === "note");
  assert.deepEqual(bar.map((e) => e.pitch), ["E5", "G5", "E5", "D5", "B4"]);
  assert.deepEqual(bar.map((e) => `s${e.position.string}f${e.position.fret}`), ["s1f12", "s1f15", "s1f12", "s1f10", "s2f12"]);
  assert.equal(bar[3].mods?.pull, true);
  assert.deepEqual(r.report.summary.positionsSupplied, 5);
  assert.deepEqual(r.report.summary.positionsPreserved, 5);
  assert.deepEqual(r.song.global, { key: { tonic: "E", mode: "minor" }, meter: { sig: "4/4" }, tempo: { bpm: 92, unit: "1/4" } });
});

test("MuseScore lick: the compressed .mxl export imports to the same song", () => {
  const bytes = readFileSync(join(BASE, "musescore-guitar-lick/input.mxl"));
  const xml = readMxl(bytes, (b) => inflateRawSync(b));
  assert.equal(importMusicXml(xml, { source: "input.musicxml" }).text, imp("musescore-guitar-lick").text);
});

test("a fret that contradicts its pitch is kept, and the import is a draft with E-POSITION", () => {
  const r = imp("musescore-mismatched-fret");
  assert.equal(r.ok, false);
  assert.equal(r.song.meta.draft, true);
  assert.deepEqual(r.diagnostics.map((d) => [d.code, d.path]), [["E-POSITION", "lick/electric-guitar/bar 2/@5/8"]]);
  assert.match(r.song.sections[0].parts["electric-guitar"].bars[1], /D5:1\/8\(pull\)@s1f11/);
});

test("guitar techniques: bends, legato, slides, palm mute, harmonics, dead notes", () => {
  const bars = imp("guitar-techniques").song.sections[0].parts.lead.bars;
  assert.match(bars[0], /A5:1\/4\(bend=0>2>0\)@s1f17 G5:1\/4\(bend=1\)@s1f15/);
  assert.match(bars[0], /F#5:1\/8\(hammer\)@s2f19 E5:1\/4\(vib,pull\)@s2f17/);
  assert.match(bars[1], /E2:1\/8\(pm\)@s6f0 E2:1\/8\(pm\)@s6f0 B2:1\/8\(slide\)@s5f2/);
  assert.match(bars[1], /\(harm=natural\)/);
  assert.match(bars[1], /A2:1\/8\(dead\)/);
});

test("song form: repeats, endings, D.C. al Fine, pickups and verses", () => {
  const { song, report } = imp("song-form");
  assert.deepEqual(song.arrangement.map((i) => i.section), ["verse", "section-a", "verse-2", "section-b", "bridge", "verse", "section-b"]);
  const verse = song.sections.find((s) => s.id === "verse");
  assert.equal(verse.pickup, "1/4");
  assert.deepEqual(verse.lyrics.voice, { pickup: "Oh,", bars: ["rain falls gen-"] });
  assert.deepEqual(song.sections.find((s) => s.id === "verse-2").lyrics.voice.bars, ["sun shines bright-"]);
  // the bridge's new meter, key and tempo come with its instance; the D.C. restores them
  const bridge = song.arrangement.find((i) => i.section === "bridge");
  assert.deepEqual([bridge.meter, bridge.key, bridge.tempo], [{ sig: "3/4" }, { tonic: "F", mode: "major" }, { bpm: 84, unit: "1/4" }]);
  assert.deepEqual(song.arrangement[5].meter, { sig: "4/4" });
  assert.equal(song.sections.find((s) => s.id === "section-a").chords[0], "G7sus4:1");
  assert.equal(report.summary.bars, 8);
});

test("band score: transposing parts, two staves and drums", () => {
  const { song } = imp("band-score");
  const ids = Object.fromEntries(song.parts.map((p) => [p.id, p.instrument]));
  assert.deepEqual(ids, { "clarinet-in-bb": "woodwinds.clarinet", piano: "piano", bass: "bass.electric", drums: "drums.kit" });
  const parts = song.sections[0].parts;
  assert.equal(parts["clarinet-in-bb"].bars[0], "C5:1/4(stac) D5:1/4(legato) E5:1/4(legato) F5:1/4");
  assert.equal(parts.piano.bars[0], "G5:1/2 E5:1/2 // [C3 E4 G4]:1");
  assert.equal(parts.bass.bars[0], "C2:1/2 G2:1/2");
  assert.equal(parts.drums.bars[0], "!f [kick hh.closed]:1/4 snare:1/4(acc) kick:1/4 snare:1/4");
  assert.deepEqual(song.global.key, { tonic: "C", mode: "major" });
});

// export → import → export gives the same MusicXML for every example (layout and dates aside)
const examples = [
  "examples/first-song/morning-light.songstencil.json",
  "examples/hold-the-line/hold-the-line.songstencil.json",
  "examples/final-chorus-edit/after.songstencil.json",
];
for (const file of examples) {
  test(`round trip through MusicXML: ${file}`, () => {
    const song = parseSong(read(join(ROOT, file))).song;
    const xmlOf = (s) => new TextDecoder().decode(exportSong(s, { to: "musicxml", name: "x" }).files[0].bytes);
    const body = (x) => x.slice(x.indexOf("<part id"));
    const a = xmlOf(song);
    const r = importMusicXml(a, { source: "x.musicxml" });
    assert.ok(r.ok, JSON.stringify(r.diagnostics));
    assert.equal(body(xmlOf(r.song)), body(a));
  });
}

test("hold-the-line keeps its form through MusicXML", () => {
  const song = parseSong(read(join(ROOT, examples[1]))).song;
  const xml = new TextDecoder().decode(exportSong(song, { to: "musicxml", name: "x" }).files[0].bytes);
  const back = importMusicXml(xml).song;
  assert.deepEqual(back.sections.map((s) => s.id), song.sections.map((s) => s.id));
  assert.deepEqual(back.arrangement.map((i) => i.id), song.arrangement.map((i) => i.id));
});

test("import refuses what is not a MusicXML score", () => {
  assert.equal(importMusicXml("<html/>").ok, false);
  assert.equal(importMusicXml("not xml").diagnostics[0].code, "E-SYNTAX");
  assert.equal(importMusicXml("<score-partwise><part-list/></score-partwise>").song, undefined);
});

test("CLI: import writes the song and the report, refuses to overwrite, reads .mxl", () => {
  const out = mkdtempSync(join(tmpdir(), "songstencil-import-"));
  const src = join(BASE, "musescore-guitar-lick/input.musicxml");
  const run = (args) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
  const r = run(["import", src, "--out", out]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(read(join(out, "input.songstencil.json")), read(join(BASE, "musescore-guitar-lick/expected.songstencil.json")));
  assert.equal(json(join(out, "input.import.report.json")).direction, "import");
  assert.equal(run(["import", src, "--out", out]).status, 4);
  const mxl = run(["import", join(BASE, "musescore-guitar-lick/input.mxl"), "--out", out, "--force"]);
  assert.equal(mxl.status, 0, mxl.stderr);
  // a draft import still writes the song, and exits 1 for its errors
  const bad = run(["import", join(BASE, "musescore-mismatched-fret/input.musicxml"), "--out", out, "--force"]);
  assert.equal(bad.status, 1);
  assert.equal(json(join(out, "input.songstencil.json")).meta.draft, true);
  assert.equal(run(["import", join(ROOT, "README.md"), "--out", out, "--force"]).status, 1);
});

test("generated files are current: schema and model vocabularies, import fixtures", () => {
  for (const script of ["scripts/sync-vocab.mjs", "scripts/import-fixtures.mjs"]) {
    const r = spawnSync(process.execPath, [join(ROOT, script), "--check"], { encoding: "utf8", cwd: ROOT });
    assert.equal(r.status, 0, `${script} --check: ${r.stderr}`);
  }
});

test("transposing and octave instruments survive export and import at sounding pitch", () => {
  const ids = ["brass.trumpet", "sax.alto", "brass.horn", "mandola", "mallets.glockenspiel", "strings.contrabass", "woodwinds.clarinet", "strings.viola", "piano"];
  const song = {
    songstencil: "0.1",
    meta: { title: "Transpositions" },
    global: { key: { tonic: "F", mode: "major" }, meter: { sig: "4/4" }, tempo: { bpm: 90, unit: "1/4" } },
    parts: ids.map((instrument, i) => ({ id: `p${i + 1}`, name: instrument, instrument })),
    sections: [{ id: "a", name: "A", bars: 1, chords: ["F:1"], parts: {} }],
    arrangement: [{ id: "a.1", section: "a" }],
  };
  const lines = { "mallets.glockenspiel": "F6:1/2 A6:1/2", "strings.contrabass": "F2:1/2 C2:1/2", piano: "[F3 A3 C4 F4]:1/2 [E5 G5]:1/2", "strings.viola": "F3:1/2 C4:1/2", mandola: "F3:1/2 A3:1/2" };
  song.parts.forEach((p) => (song.sections[0].parts[p.id] = { bars: [lines[p.instrument] ?? "F4:1/4 G4:1/4 A4:1/4 Bb4:1/4"] }));
  assert.deepEqual(validate(song).filter((d) => d.severity === "error"), []);
  const xml = new TextDecoder().decode(exportSong(song, { to: "musicxml", name: "x" }).files[0].bytes);
  // the B-flat trumpet is written a major second up, in G major
  const trumpet = xml.slice(xml.indexOf('<part id="P1">'), xml.indexOf('<part id="P2">'));
  assert.match(trumpet, /<transpose><diatonic>-1<\/diatonic><chromatic>-2<\/chromatic><\/transpose>/);
  assert.match(trumpet, /<fifths>1<\/fifths>/);
  assert.match(trumpet, /<step>G<\/step><octave>4<\/octave>/);
  const back = importMusicXml(xml).song;
  assert.deepEqual(back.parts.map((p) => p.instrument), ids);
  // MusicXML cannot say a TAB position was chosen by the resolver, so it comes back fixed (docs/musicxml-import.md)
  const pitches = (bar) => bar.replace(/@s[0-9]+f[0-9]+/g, "");
  for (const [i, p] of back.parts.entries()) assert.equal(pitches(back.sections[0].parts[p.id].bars[0]), song.sections[0].parts[song.parts[i].id].bars[0], p.instrument);
});
