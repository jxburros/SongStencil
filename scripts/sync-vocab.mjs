// Keeps the closed lists that the JSON Schema, the typed model and the specification repeat (standard
// instrument ids, drum names) identical to the library's catalogue in packages/core/src/instruments.ts
// and vocab.ts. In the specification it rewrites what lies between the instruments and drums markers.
//   node scripts/sync-vocab.mjs          rewrite the schema, model.ts and the spec from the built library
//   node scripts/sync-vocab.mjs --check  exit 1 if either differs (run by the tests)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { INSTRUMENT_IDS, INSTRUMENTS, DRUMS, GM_PROGRAMS } = await import(join(root, "packages/core/dist/index.js"));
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

// ---- the specification: §7.2 instrument table and §9.7 drum names ----
const ORDINAL = ["unison", "second", "third", "fourth", "fifth", "sixth", "seventh", "octave", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "two octaves"];
/** "major second up" for a sounding → written interval. */
function intervalName({ chromatic, diatonic }) {
  const up = chromatic > 0 || (chromatic === 0 && diatonic > 0);
  const c = Math.abs(chromatic);
  const d = Math.abs(diatonic);
  const simple = d % 7;
  const base = [0, 2, 4, 5, 7, 9, 11][simple] + 12 * Math.floor(d / 7);
  const perfect = [0, 3, 4].includes(simple);
  const diff = c - base;
  const quality = perfect ? { "-1": "diminished ", 0: "perfect ", 1: "augmented " }[diff] : { "-2": "diminished ", "-1": "minor ", 0: "major ", 1: "augmented " }[diff];
  const name = ORDINAL[d] ?? `${d + 1}th`;
  const q = d === 7 || d === 14 || d === 0 ? "" : quality ?? "";
  return `${q}${name} ${up ? "up" : "down"}`;
}
const FAMILY = { guitar: "Guitars and fretted", bass: "Basses", keys: "Keyboards", synth: "Synthesizers", strings: "Bowed strings", woodwind: "Woodwinds", brass: "Brass", voice: "Voices", mallets: "Mallets and tuned percussion", plucked: "Plucked", drums: "Drums" };
const order = Object.keys(FAMILY);
const rows = [];
for (const family of order) {
  const ids = INSTRUMENT_IDS.filter((id) => INSTRUMENTS[id].family === family);
  if (!ids.length) continue;
  rows.push(`| **${FAMILY[family]}** | | | | | | |`);
  for (const id of ids) {
    const i = INSTRUMENTS[id];
    const written = i.drums ? "percussion clef" : [i.octaveUp ? "octave up" : "", i.transpose ? intervalName(i.transpose) : ""].filter(Boolean).join(", ") || "none";
    const clef = i.drums ? "percussion" : i.staves === 2 ? "treble + bass" : i.clef;
    const strings = i.strings ? `${i.strings.tuning.length}: ${i.strings.tuning.join(" ")}; ${i.strings.frets} frets` : "—";
    const voices = i.drums ? "—" : i.strings ? String(i.strings.tuning.length) : i.polyphony ?? "any";
    const program = i.drums ? "channel 10" : `${i.program} ${GM_PROGRAMS[i.program]}${i.placeholderProgram ? " *" : ""}`;
    rows.push(`| \`${id}\` (${i.name}) | ${i.drums ? "GM drum map" : i.range.join("–")} | ${written} | ${clef} | ${strings} | ${voices} | ${program} |`);
  }
}
const table = [
  "| Id (name) | Default range (sounding) | Written transposition | Clef | Strings: tuning (§7.3 order), frets | Sounds at once | GM program (from 0) |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  ...rows,
].join("\n");
const specPath = join(root, "spec/songstencil-0.1.md");
const between = (text, name, body) => {
  const re = new RegExp(`(<!-- ${name}:begin[^>]*-->)[\\s\\S]*?(<!-- ${name}:end -->)`);
  if (!re.test(text)) throw new Error(`spec has no ${name} markers`);
  return text.replace(re, (_, a, b) => `${a}\n${body}\n${b}`);
};
let spec = readFileSync(specPath, "utf8");
spec = between(spec, "instruments", table);
spec = between(spec, "drums", drums.map((d) => `\`${d}\` (${DRUMS[d]})`).join(", ") + ".");

const stale = [];
if (readFileSync(specPath, "utf8") !== spec) stale.push("spec/songstencil-0.1.md");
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
  writeFileSync(specPath, spec);
  console.log(stale.length ? `updated ${stale.join(", ")}` : "already in step");
}
