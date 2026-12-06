import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyBatch, decodeMidi, exportSong, format, isSong, songHash, validate, writeMidi } from "songstencil";

function fixture(path = "core/three-notes") {
  return JSON.parse(readFileSync(new URL(`../../../fixtures/${path}/input.songstencil.json`, import.meta.url)));
}
const transpose = { op: "transpose", target: "intro/keys/bar 1", by: 2 };

function score(song) {
  const result = exportSong(song, { to: "musicxml", name: "test" });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return new TextDecoder().decode(result.files[0].bytes);
}

test("format, hash and edit preserve extension data on expanded bars and notes", () => {
  const song = fixture();
  const event = { type: "note", at: "0", dur: "1", pitch: "C4", "x-editor": { label: "first" } };
  const bar = { events: [event], "x-layout": [1, 2] };
  song.sections[0].parts.keys.bars = [bar];
  assert.deepEqual(JSON.parse(format(song)).sections[0].parts.keys.bars, [bar]);
  const hash = songHash(song);
  event["x-editor"].label = "second";
  assert.notEqual(songHash(song), hash);
  const edit = applyBatch(song, [transpose]);
  assert.equal(edit.applied, true);
  const updated = JSON.parse(format(edit.song)).sections[0].parts.keys.bars[0];
  assert.deepEqual(updated["x-layout"], bar["x-layout"]);
  assert.deepEqual(updated.events[0]["x-editor"], event["x-editor"]);
  assert.equal(updated.events[0].pitch, "D4");
  assert.equal(event.pitch, "C4");
});

test("tag locks cover definition and instance edits and leave other points editable", () => {
  const song = fixture();
  song.sections[0].parts.keys.bars = ["C4:1/2#hook D4:1/2"];
  song.locks = [{ target: "#hook" }];
  for (const target of [transpose.target, "intro.1/keys/bar 1", "intro.*/keys/bar 1/@0"]) {
    const r = applyBatch(song, [{ ...transpose, target }]);
    assert.equal(r.applied, false);
    assert.equal(r.diagnostics[0].code, "E-LOCKED");
  }
  assert.equal(applyBatch(song, [{ ...transpose, target: "intro/keys/bar 1/@1/2" }]).applied, true);
  const rest = applyBatch(song, [{ op: "tacet", target: "intro/keys/bar 1/@1/2" }]);
  assert.equal(rest.diagnostics[0].code, "E-LOCKED");
  song.definitions = { tags: { riff: "intro/keys/bar 1" } };
  song.locks = [{ target: "#riff" }];
  assert.equal(applyBatch(song, [transpose]).diagnostics[0].code, "E-LOCKED");
});

test("malformed envelopes fail and authored batches record provenance atomically", () => {
  const song = fixture();
  for (const batch of [null, {}, transpose, { batch: 2 }, { batch: [], author: "unknown" }]) {
    const result = applyBatch(song, batch);
    assert.equal(result.applied, false);
    assert.equal(result.diagnostics[0].code, "E-SCHEMA");
    assert.equal(result.song, song);
  }
  const proposal = { batch: [transpose], author: "human", reason: "Raise melody" };
  const result = applyBatch(song, proposal);
  assert.equal(result.applied, true);
  assert.deepEqual(result.song.provenance, [{ target: transpose.target, author: "human", note: "Raise melody" }]);
  assert.equal(result.song.meta.modified, undefined);
  assert.equal(song.provenance, undefined);
  assert.equal(isSong(result.song), true);
  assert.equal(isSong({}), false);
  assert.ok(validate({ sections: 2 }).some((d) => d.severity === "error"));
});

test("authored ties have paired sound and notation markers across barlines", () => {
  const xml = score(fixture("validation/tie-across-bar"));
  for (const element of ["tie", "tied"]) {
    for (const type of ["start", "stop"]) assert.equal(xml.split(`<${element} type="${type}"/>`).length - 1, 1);
  }
});

test("MusicXML preserves modal key and consistent metronome units", () => {
  const song = fixture();
  song.global.key = { tonic: "D", mode: "dorian" };
  for (const [unit, beat, dots, bpm, quarter] of [
    ["1/16", "16th", "", 92, 23],
    ["3/8", "quarter", "<beat-unit-dot/>", 92, 138],
    ["3/4", "half", "<beat-unit-dot/>", 92, 276],
    ["1/5", "quarter", "", 73.6, 73.6],
  ]) {
    song.global.tempo.unit = unit;
    const xml = score(song);
    assert.ok(xml.includes("<fifths>0</fifths><mode>dorian</mode>"));
    assert.ok(xml.includes(`<beat-unit>${beat}</beat-unit>${dots}<per-minute>${bpm}</per-minute>`));
    assert.ok(xml.includes(`<sound tempo="${quarter}"/>`));
  }
});

test("unrepresentable MIDI tempo is reported and encoded at the boundary", () => {
  const song = fixture();
  song.global.tempo.bpm = 2;
  const result = exportSong(song, { to: "midi", name: "slow" });
  assert.equal(result.ok, true);
  const decoded = decodeMidi(result.files[0].bytes);
  const tempo = decoded.tracks[0].events.find((e) => e.type === "tempo");
  assert.equal(tempo.microsecondsPerQuarter, 0xffffff);
  assert.ok(result.report.entries.some((e) => e.category === "approximated" && /MIDI tempo range/.test(e.explanation)));
  tempo.microsecondsPerQuarter++;
  assert.throws(() => writeMidi(decoded), RangeError);
});
