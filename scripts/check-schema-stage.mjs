// CI check: every specification example and fixture input passes the JSON Schema stage (§18.1 stage 2).
// A fixture whose subject is a stage 2 failure lists that diagnostic in its expected.diagnostics.json;
// only a stage 2 or E-SCHEMA diagnostic that the fixture does not expect fails the check.
// Run after `npm run build`: node scripts/check-schema-stage.mjs
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSong, validate } from "../packages/core/dist/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const key = (d) => `${d.code} ${d.path}`;

function inputs(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...inputs(p));
    else if (name.endsWith(".songstencil.json")) out.push(p);
  }
  return out;
}

let failed = 0;
const files = [...inputs(join(root, "fixtures")), ...inputs(join(root, "examples"))];
for (const file of files) {
  const { song, diagnostics } = parseSong(readFileSync(file, "utf8"));
  const all = [...diagnostics, ...(song ? validate(song) : [])];
  const expectedFile = join(dirname(file), "expected.diagnostics.json");
  const expected = new Set(existsSync(expectedFile) ? JSON.parse(readFileSync(expectedFile, "utf8")).diagnostics.map(key) : []);
  const bad = all.filter((d) => (d.stage === 2 || d.code === "E-SCHEMA") && !expected.has(key(d)));
  if (bad.length) {
    failed++;
    console.error(relative(root, file));
    for (const d of bad) console.error(`  ${d.code} at ${d.path}: ${d.message}`);
  }
}
if (failed) {
  console.error(`${failed} of ${files.length} inputs fail the schema stage unexpectedly.`);
  process.exit(1);
}
console.log(`${files.length} inputs pass the schema stage, or fail it only as their fixture expects.`);
