// Keeps the closed lists that the JSON Schema and the typed model repeat (standard instrument ids,
// drum names) identical to the library's catalogue in packages/core/src/instruments.ts and vocab.ts.
//   node scripts/sync-vocab.mjs          rewrite the schema and model.ts from the built library
//   node scripts/sync-vocab.mjs --check  exit 1 if either differs (run by the tests)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { INSTRUMENT_IDS, DRUMS } = await import(join(root, "packages/core/dist/index.js"));
const check = process.argv.includes("--check");
const drums = Object.keys(DRUMS);

const schemaPath = join(root, "spec/songstencil-0.1.schema.json");
const schema = JSON.parse(readFileSync(schemaPath, "utf8"));
schema.$defs.standardInstrument.enum = INSTRUMENT_IDS;
schema.$defs.drumName.enum = drums;
const schemaText = JSON.stringify(schema, null, 2) + "\n";

const modelPath = join(root, "packages/core/src/model.ts");
const union = (xs) => xs.map((x) => JSON.stringify(x)).join(" | ");
const model = readFileSync(modelPath, "utf8")
  .replace(/^export type StandardInstrument = .*;$/m, `export type StandardInstrument = ${union(INSTRUMENT_IDS)};`)
  .replace(/^export type DrumName = .*;$/m, `export type DrumName = ${union(drums)};`);

const stale = [];
if (readFileSync(schemaPath, "utf8") !== schemaText) stale.push("spec/songstencil-0.1.schema.json");
if (readFileSync(modelPath, "utf8") !== model) stale.push("packages/core/src/model.ts");
if (check) {
  if (stale.length) {
    console.error(`out of date with the instrument and drum catalogue: ${stale.join(", ")}\nrun: node scripts/sync-vocab.mjs`);
    process.exit(1);
  }
} else {
  writeFileSync(schemaPath, schemaText);
  writeFileSync(modelPath, model);
  console.log(stale.length ? `updated ${stale.join(", ")}` : "already in step");
}
