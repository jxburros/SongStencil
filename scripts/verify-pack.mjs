#!/usr/bin/env node
// Verifies a clean install from the release artifact: packs packages/core (or takes a tarball path),
// installs it into an empty project with no access to this repository, and exercises the CLI and the
// library from there.
//
//   node scripts/verify-pack.mjs                  pack, then verify
//   node scripts/verify-pack.mjs songstencil-0.1.0.tgz
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, copyFileSync, existsSync } from "node:fs";
import { join, dirname, resolve, basename } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

function sh(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", ...opts });
  if (r.status !== (opts.expect ?? 0)) {
    console.error(`${cmd} ${args.join(" ")} exited ${r.status}\n${r.stdout}\n${r.stderr}`);
    process.exit(1);
  }
  return r;
}

let tarball = process.argv[2] ? resolve(process.argv[2]) : null;
if (!tarball) {
  const out = sh(npm, ["pack", "--json", "--pack-destination", ROOT], { cwd: join(ROOT, "packages/core") });
  tarball = join(ROOT, JSON.parse(out.stdout)[0].filename);
}
const version = JSON.parse(readFileSync(join(ROOT, "packages/core/package.json"), "utf8")).version;
console.log(`verifying ${basename(tarball)}`);

// The tarball holds the built library, the CLI, the README and the licence, and nothing from src/ or test/.
const list = sh("tar", ["-tzf", tarball]).stdout.split("\n").filter(Boolean);
for (const f of ["package/dist/index.js", "package/dist/index.d.ts", "package/dist/cli.js", "package/README.md", "package/LICENSE", "package/package.json"])
  if (!list.includes(f)) (console.error(`missing from the tarball: ${f}`), process.exit(1));
const stray = list.filter((f) => /^package\/(src|test|scripts)\//.test(f));
if (stray.length) (console.error(`unexpected files in the tarball: ${stray.join(", ")}`), process.exit(1));

const dir = mkdtempSync(join(tmpdir(), "songstencil-install-"));
writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "clean-install-check", private: true, type: "module" }));
sh(npm, ["install", "--no-audit", "--no-fund", "--ignore-scripts=false", tarball], { cwd: dir });

copyFileSync(join(ROOT, "packages/core/test/public-types.mts"), join(dir, "public-types.mts"));
sh(process.execPath, [join(ROOT, "node_modules/typescript/bin/tsc"), "--strict", "--noEmit", "--target", "ES2022", "--module", "NodeNext", "public-types.mts"], { cwd: dir });

const bin = join(dir, "node_modules/.bin/songstencil");
if (!existsSync(bin)) (console.error("the songstencil command was not installed"), process.exit(1));
const cli = (args, expect = 0) => sh(bin, args, { cwd: dir, expect, shell: process.platform === "win32" });

const v = cli(["--version"]).stdout.trim();
if (v !== `songstencil ${version}`) (console.error(`--version printed "${v}"`), process.exit(1));

copyFileSync(join(ROOT, "examples/hold-the-line/hold-the-line.songstencil.json"), join(dir, "song.songstencil.json"));
copyFileSync(join(ROOT, "fixtures/validation/bar-sum-incomplete/input.songstencil.json"), join(dir, "bad.songstencil.json"));
cli(["validate", "song.songstencil.json"]);
cli(["validate", "bad.songstencil.json"], 1);
cli(["resolve", "song.songstencil.json"]);
for (const to of ["midi", "musicxml", "chart", "lyrics", "tab"]) cli(["export", "song.songstencil.json", "--to", to, "--out", "out"]);
// The installed exporter reproduces the committed example byte for byte.
const a = readFileSync(join(dir, "out/song.mid"));
const b = readFileSync(join(ROOT, "examples/hold-the-line/generated/hold-the-line.mid"));
if (!a.equals(b)) (console.error("the installed package's MIDI export differs from examples/hold-the-line"), process.exit(1));

// The library, imported by name from the installed package.
writeFileSync(
  join(dir, "lib.mjs"),
  `import { readFileSync } from "node:fs";
import { parseSong, validate, songHash, resolve, exportSong, decodeMidi, VERSION } from "songstencil";
const { song } = parseSong(readFileSync("song.songstencil.json", "utf8"));
if (validate(song).length) throw new Error("validate");
if (!/^[0-9a-f]{64}$/.test(songHash(song))) throw new Error("songHash");
if (resolve(song).resolved.bars.length !== 10) throw new Error("resolve");
const r = exportSong(song, { to: "midi", name: "song" });
if (!r.ok || decodeMidi(r.files[0].bytes).tracks.length !== 4) throw new Error("exportSong");
console.log("library " + VERSION + " ok");
`,
);
console.log(sh(process.execPath, ["lib.mjs"], { cwd: dir }).stdout.trim());
console.log(`clean install from ${basename(tarball)} verified`);
