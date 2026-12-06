// Conformance fixture runner (fixtures/README.md section 2).
// Every fixture directory under fixtures/ (and every examples/*/fixture directory) is one test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSong, validate, applyBatch, resolve, format, decodeMidi } from "../dist/index.js";
import { exportSong } from "../dist/export.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

function findFixtures(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (!statSync(p).isDirectory()) continue;
    if (existsSync(join(p, "input.songstencil.json"))) out.push(p);
    else out.push(...findFixtures(p));
  }
  return out;
}

const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const key = (d) => JSON.stringify([d.severity, d.code, d.path, d.index ?? null, d.cause?.code ?? null, d.cause?.path ?? null]);

export function sameDiagnostics(actual, expected, label) {
  const a = actual.map(key).sort();
  const e = expected.map(key).sort();
  assert.deepEqual(a, e, `${label}: diagnostics differ\nactual: ${JSON.stringify(actual, null, 1)}`);
}

function contains(actual, expected, path = "report") {
  if (expected && typeof expected === "object" && !Array.isArray(expected)) {
    for (const k of Object.keys(expected)) contains(actual?.[k], expected[k], `${path}.${k}`);
  } else assert.deepEqual(actual, expected, `${path} differs`);
}

function stripBpm(data) {
  return { ...data, tracks: data.tracks.map((t) => ({ ...t, events: t.events.map(({ bpm, ...rest }) => rest) })) };
}

const fixtures = [...findFixtures(join(root, "fixtures")), ...findFixtures(join(root, "examples"))];

for (const dir of fixtures) {
  const name = relative(root, dir);
  test(name, () => {
    const text = readFileSync(join(dir, "input.songstencil.json"), "utf8");
    const { song, diagnostics: parseDiags } = parseSong(text);
    assert.ok(song, "the song parses");
    const f = (n) => join(dir, n);

    if (existsSync(f("expected.diagnostics.json"))) {
      sameDiagnostics([...parseDiags, ...validate(song)], read(f("expected.diagnostics.json")).diagnostics, name);
    }
    if (existsSync(f("expected.canonical.json"))) {
      assert.equal(format(song), readFileSync(f("expected.canonical.json"), "utf8"), "canonical form differs");
    }
    if (existsSync(f("expected.batch-result.json"))) {
      const before = format(song);
      const r = applyBatch(song, read(f("input.batch.json")));
      const exp = read(f("expected.batch-result.json"));
      assert.equal(r.applied, exp.applied, `applied: ${JSON.stringify(r.diagnostics)}`);
      sameDiagnostics(r.diagnostics, exp.diagnostics, name);
      if (!r.applied) assert.equal(format(r.song), before, "a failed batch leaves the song unchanged");
      if (existsSync(f("expected.after.canonical.json"))) assert.equal(format(r.song), readFileSync(f("expected.after.canonical.json"), "utf8"));
    }
    if (existsSync(f("expected.resolved.json"))) {
      const fingering = name.includes("fingering");
      const { resolved } = resolve(song, { fingering });
      const { songHash, ...rest } = resolved;
      assert.deepEqual(JSON.parse(JSON.stringify(rest)), read(f("expected.resolved.json")));
    }
    const exportOpts = existsSync(f("input.export.json")) ? read(f("input.export.json")) : null;
    const selection = existsSync(f("input.selection.json")) ? read(f("input.selection.json")) : undefined;
    if (existsSync(f("expected.export.json"))) {
      const exp = read(f("expected.export.json"));
      const r = exportSong(song, { ...(exportOpts ?? { to: "midi" }), selection, name: "input" });
      assert.equal(r.ok, exp.ok, `export ok: ${JSON.stringify(r.diagnostics)}`);
      sameDiagnostics(r.diagnostics.filter((d) => !d.code.startsWith("W-")), exp.diagnostics, name);
      if (!r.ok) assert.equal(r.files.length, 0, "a failed export writes nothing");
      if (exp.report) contains(r.report, exp.report);
    }
    if (existsSync(f("expected.midi-events.json"))) {
      const r = exportSong(song, { ...(exportOpts ?? { to: "midi" }), selection, name: "input" });
      assert.ok(r.ok, JSON.stringify(r.diagnostics));
      const expected = read(f("expected.midi-events.json"));
      const actual = JSON.parse(JSON.stringify(r.files[0].midi));
      assert.deepEqual(actual, expected, "rendered events differ");
      // the bytes decode to the same events (bpm is not stored in a file)
      assert.deepEqual(decodeMidi(r.files[0].bytes), stripBpm(expected), "decoded file differs");
      // two runs are byte-identical; the seed changes nothing without humanize
      const again = exportSong(song, { ...(exportOpts ?? { to: "midi" }), selection, name: "input" });
      assert.deepEqual(again.files[0].bytes, r.files[0].bytes);
    }
    if (existsSync(f("expected.report.json"))) {
      const r = exportSong(song, { ...(exportOpts ?? { to: "midi" }), selection, name: "input" });
      const set = (es) => es.map((e) => `${e.category}|${e.path}`).sort();
      assert.deepEqual(set(r.report.entries), set(read(f("expected.report.json")).entries));
    }
  });
}
