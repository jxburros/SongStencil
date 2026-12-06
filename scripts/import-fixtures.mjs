#!/usr/bin/env node
// Writes the expected outputs of the MusicXML import fixtures (fixtures/musicxml-import/*/).
// Usage: node scripts/import-fixtures.mjs [--check]
// Each fixture directory holds input.musicxml; the importer's song, report and validation result
// are written beside it as expected.songstencil.json, expected.report.json and expected.diagnostics.json.
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { importMusicXml } from "../packages/core/dist/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = join(root, "fixtures", "musicxml-import");
const check = process.argv.includes("--check");
let stale = 0;
for (const name of readdirSync(base).sort()) {
  const dir = join(base, name);
  const input = join(dir, "input.musicxml");
  if (!existsSync(input)) continue;
  const r = importMusicXml(readFileSync(input, "utf8"), { source: "input.musicxml" });
  const outputs = {
    "expected.songstencil.json": r.text,
    "expected.report.json": JSON.stringify(r.report, null, 2) + "\n",
    "expected.diagnostics.json": JSON.stringify({ diagnostics: r.diagnostics }, null, 2) + "\n",
  };
  for (const [file, text] of Object.entries(outputs)) {
    const path = join(dir, file);
    const old = existsSync(path) ? readFileSync(path, "utf8") : null;
    if (old === text) continue;
    stale++;
    if (check) console.error(`${name}/${file} is out of date`);
    else {
      writeFileSync(path, text);
      console.error(`wrote ${name}/${file}`);
    }
  }
}
if (check && stale) process.exit(1);
