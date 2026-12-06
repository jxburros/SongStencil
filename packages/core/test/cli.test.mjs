// CLI behaviour from docs/cli.md: exit codes, file naming, refusal to overwrite, standard input.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = join(here, "../dist/cli.js");
const ROOT = join(here, "../../..");
const HOLD = join(ROOT, "fixtures/core/hold-the-line/input.songstencil.json");
const DRAFT = join(ROOT, "fixtures/drafts/selection-valid/input.songstencil.json");
const BAD = join(ROOT, "fixtures/validation/bar-sum-incomplete/input.songstencil.json");

const run = (args, input) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", input });
const tmp = () => mkdtempSync(join(tmpdir(), "songstencil-cli-"));

test("--version and --help exit 0; no command is a usage error", () => {
  assert.match(run(["--version"]).stdout, /^songstencil 0\.1\.0\n$/);
  assert.equal(run(["--help"]).status, 0);
  assert.equal(run([]).status, 2);
  assert.equal(run(["frobnicate", HOLD]).status, 2);
  assert.equal(run(["validate", HOLD, "--nope"]).status, 2);
});

test("validate: 0 for a valid song, 1 with errors, 3 for an unreadable file", () => {
  assert.equal(run(["validate", HOLD]).status, 0);
  const bad = run(["validate", BAD]);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /error E-BAR-SUM intro\/keys\/bar 1/);
  assert.equal(run(["validate", "/nonexistent.songstencil.json"]).status, 3);
  const j = JSON.parse(run(["validate", BAD, "--json"]).stdout);
  assert.equal(j.ok, false);
  assert.equal(j.diagnostics[0].code, "E-BAR-SUM");
});

test("validate --strict turns warnings into a failing exit code", () => {
  assert.equal(run(["validate", DRAFT]).status, 0);
  assert.equal(run(["validate", DRAFT, "--strict"]).status, 1);
});

test("export names files from the song and writes a report; refuses to overwrite without --force", () => {
  const out = tmp();
  const r = run(["export", HOLD, "--to", "midi", "--out", out]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(readdirSync(out).sort(), ["input.mid", "input.midi.report.json"]);
  assert.match(r.stderr, /report: .*input\.midi\.report\.json \(\d+ entries\)/);
  const again = run(["export", HOLD, "--to", "midi", "--out", out]);
  assert.equal(again.status, 4);
  assert.equal(run(["export", HOLD, "--to", "midi", "--out", out, "--force"]).status, 0);
});

test("export --split parts writes one file per part", () => {
  const out = tmp();
  assert.equal(run(["export", HOLD, "--to", "midi", "--split", "parts", "--out", out]).status, 0);
  assert.deepEqual(readdirSync(out).sort(), ["input.gtr.mid", "input.lead.mid", "input.midi.report.json", "input.vox.mid"]);
});

test("a draft: full export refused with 4, a valid selection is partial, an invalid one fails with 1", () => {
  const out = tmp();
  const full = run(["export", DRAFT, "--to", "midi", "--out", out]);
  assert.equal(full.status, 4);
  assert.match(full.stderr, /E-DRAFT/);
  assert.equal(readdirSync(out).length, 0);
  const ok = run(["export", DRAFT, "--to", "midi", "--parts", "vox", "--bars", "chorus.1/bar 1-2", "--out", out]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.ok(existsSync(join(out, "input.partial.mid")));
  const rep = JSON.parse(readFileSync(join(out, "input.partial.midi.report.json"), "utf8"));
  assert.equal(rep.scope.partial, true);
  const cut = run(["export", DRAFT, "--to", "midi", "--parts", "vox", "--bars", "chorus.1/bar 1", "--out", tmp()]);
  assert.equal(cut.status, 1);
  assert.match(cut.stderr, /E-SELECTION/);
  assert.equal(run(["export", DRAFT, "--to", "midi", "--bars", "chorus.1"]).status, 2, "--bars without --parts");
});

test("standard input needs --name to write files", () => {
  const text = readFileSync(HOLD, "utf8");
  assert.equal(run(["validate", "-"], text).status, 0);
  assert.equal(run(["export", "-", "--to", "chart", "--out", tmp()], text).status, 2);
  const out = tmp();
  assert.equal(run(["export", "-", "--to", "chart", "--name", "song", "--out", out], text).status, 0);
  assert.ok(existsSync(join(out, "song.chart.txt")));
});

test("format --check, hash and apply", () => {
  const dir = tmp();
  const f = join(dir, "s.songstencil.json");
  writeFileSync(f, readFileSync(HOLD));
  assert.equal(run(["format", f, "--check"]).status, 1);
  assert.equal(run(["format", f, "--write"]).status, 0);
  assert.equal(run(["format", f, "--check"]).status, 0);
  assert.match(run(["hash", f]).stdout, /^[0-9a-f]{64}\n$/);
  assert.equal(run(["hash", f]).stdout, run(["hash", HOLD]).stdout, "formatting does not change the hash");
  const locked = run(["apply", f, join(ROOT, "fixtures/operations/locked-edit-definition/input.batch.json"), "--write"]);
  assert.equal(locked.status, 1);
  assert.match(locked.stderr, /E-LOCKED/);
  const b = join(dir, "b.json");
  writeFileSync(b, JSON.stringify({ batch: [{ op: "replace", target: "chorus/vox/bar 1/@1/2", with: "B4:1/2" }] }));
  const before = readFileSync(f, "utf8");
  assert.equal(run(["apply", f, b]).status, 0);
  assert.equal(readFileSync(f, "utf8"), before, "apply without --write leaves the file alone");
  assert.equal(run(["apply", f, b, "--write"]).status, 0);
  assert.match(readFileSync(f, "utf8"), /"G4:1\/2 B4:1\/2"/);
  const malformed = join(dir, "m.json");
  writeFileSync(malformed, JSON.stringify({ batch: [{ op: "lyrics", target: "chorus/vox" }] }));
  const m = run(["apply", f, malformed]);
  assert.equal(m.status, 1);
  assert.match(m.stderr, /E-SCHEMA/);
});

test("resolve prints the bar listing", () => {
  const r = run(["resolve", HOLD]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^Hold the Line \(spec example\) · E minor · 4\/4 · 92 bpm · 10 bars/);
  assert.match(r.stdout, /bar 9 +chorus\.2 bar 2/);
  assert.match(r.stdout, /right now/);
});
