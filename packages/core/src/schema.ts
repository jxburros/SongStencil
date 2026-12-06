// Validation stage 2: the published JSON Schema, with failures mapped to their own codes (§18.1).
import Ajv2020Module from "ajv/dist/2020.js";
import { SCHEMA_0_1 } from "./generated/data.js";
import type { Diagnostic } from "./diagnostics.js";
import { sourceIndexToBar } from "./pointer.js";

const Ajv2020: any = (Ajv2020Module as any).default ?? Ajv2020Module;
let compiled: any = null;

function validator(): any {
  if (!compiled) {
    const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false });
    compiled = ajv.compile(SCHEMA_0_1);
  }
  return compiled;
}

/** Narrows parsed JSON to the v0.1 source document shape; validate() checks musical semantics. */
export function isSong(value: unknown): value is import("./model.js").Song {
  return validator()(value);
}

function unescape(seg: string): string {
  return seg.replace(/~1/g, "/").replace(/~0/g, "~");
}

/** Converts a JSON pointer into the narrowest specification path (§18.6). */
export function pointerToPath(song: any, pointer: string): string {
  const segs = pointer.split("/").slice(1).map(unescape);
  if (segs[0] === "sections" && segs.length >= 2) {
    const sec = song?.sections?.[Number(segs[1])];
    const s = typeof sec?.id === "string" ? sec.id : "song";
    if (s === "song") return "song";
    if (segs[2] === "parts" && segs[3] !== undefined) {
      const pid = segs[3];
      const pe = sec.parts?.[pid];
      if (segs[4] === "bars" && segs[5] !== undefined && Array.isArray(pe?.bars)) return `${s}/${pid}/bar ${sourceIndexToBar(pe.bars, Number(segs[5]))}`;
      if (segs[4] === "pickup") return `${s}/${pid}/pickup`;
      return `${s}/${pid}`;
    }
    if (segs[2] === "chords") {
      if (Array.isArray(sec.chords) && segs[3] !== undefined) return `${s}/chords/bar ${Number(segs[3]) + 1}`;
      if (segs[3] === "bars" && segs[4] !== undefined) return `${s}/chords/bar ${Number(segs[4]) + 1}`;
      if (segs[3] === "pickup") return `${s}/chords/pickup`;
      return `${s}/chords`;
    }
    if (segs[2] === "lyrics" && segs[3] !== undefined) {
      if (segs[4] === "bars" && segs[5] !== undefined) return `${s}/lyrics/${segs[3]}/bar ${Number(segs[5]) + 1}`;
      if (segs[4] === "pickup") return `${s}/lyrics/${segs[3]}/pickup`;
      return `${s}/lyrics/${segs[3]}`;
    }
    return s;
  }
  if (segs[0] === "arrangement" && segs.length >= 2) {
    const inst = song?.arrangement?.[Number(segs[1])];
    return typeof inst?.id === "string" && /^[a-z][a-z0-9-]*\.[1-9][0-9]*$/.test(inst.id) ? inst.id : "song";
  }
  if (segs[0] === "parts" && segs.length >= 2) {
    const p = song?.parts?.[Number(segs[1])];
    return typeof p?.id === "string" ? `*/${p.id}` : "song";
  }
  return "song";
}

function codeFor(song: any, err: any): string {
  const sp: string = err.schemaPath ?? "";
  const ip: string = err.instancePath ?? "";
  if (/^\/global(\/|$)/.test(ip) || (ip === "" && err.keyword === "required" && err.params?.missingProperty === "global")) {
    if (err.keyword === "required" || ip === "/global") return "E-GLOBAL";
  }
  if (ip === "/arrangement" && (err.keyword === "minItems" || err.keyword === "type")) return "E-ARRANGEMENT-EMPTY";
  if (/\/\$defs\/instanceId\//.test(sp)) return "E-INSTANCE-ID";
  const secChords = /^\/sections\/([0-9]+)\/chords(\/|$)/.exec(ip);
  if (secChords) {
    const sec = song?.sections?.[Number(secChords[1])];
    if (sec?.pickup !== undefined && Array.isArray(sec?.chords)) return "E-PICKUP-MISSING";
  }
  if (/\/\$defs\/(fraction|positiveFraction|signedFraction|duration)\//.test(sp) && err.keyword === "pattern") return "E-FRACTION";
  if (/\/\$defs\/(standardInstrument|drumName)\//.test(sp)) return "E-VOCAB";
  if (/keyswitch/.test(sp) && (err.keyword === "propertyNames" || err.keyword === "pattern" || err.keyword === "additionalProperties")) return "E-VOCAB";
  if (/\/instrument(\/|$)/.test(ip) && (err.keyword === "anyOf" || err.keyword === "oneOf" || err.keyword === "pattern" || err.keyword === "enum")) return "E-VOCAB";
  if (err.keyword === "pattern") return "E-SYNTAX";
  return "E-SCHEMA";
}

/** Runs the schema and returns one diagnostic per (code, path), specific codes preferred over E-SCHEMA. */
export function schemaDiagnostics(song: any): Diagnostic[] {
  const v = validator();
  if (v(song)) return [];
  const seen = new Map<string, Diagnostic>();
  for (const err of v.errors ?? []) {
    if (["oneOf", "anyOf", "if", "then", "else", "not"].includes(err.keyword) && (v.errors ?? []).some((e: any) => e !== err && e.instancePath.startsWith(err.instancePath) && !["oneOf", "anyOf", "if", "then", "else", "not"].includes(e.keyword))) continue;
    const code = codeFor(song, err);
    const path = pointerToPath(song, err.instancePath);
    const key = `${code}|${path}`;
    if (!seen.has(key)) {
      seen.set(key, {
        severity: "error",
        code,
        path,
        message: `${err.instancePath || "/"} ${err.message}${err.params?.additionalProperty ? ` (${err.params.additionalProperty})` : ""}.`,
        stage: 2,
      });
    }
  }
  const list = [...seen.values()];
  const specificPaths = new Set(list.filter((d) => d.code !== "E-SCHEMA").map((d) => d.path));
  return list.filter((d) => d.code !== "E-SCHEMA" || !specificPaths.has(d.path));
}

let envelopeCompiled: any = null;

/** Operations are checked separately so their diagnostics retain batch indexes. */
export function validBatchEnvelope(value: unknown): boolean {
  if (!envelopeCompiled) {
    const ajv = new Ajv2020({ strict: false, validateFormats: false });
    const { $defs } = SCHEMA_0_1;
    envelopeCompiled = ajv.compile({ ...$defs.batch, $defs, properties: { ...$defs.batch.properties, batch: { type: "array" } } });
  }
  return envelopeCompiled(value);
}

let opCompiled: any = null;

/** Checks one operation against the schema's `operation` definition (§15.2). Returns a message, or null. */
export function operationProblem(op: unknown): string | null {
  if (!opCompiled) {
    const ajv = new Ajv2020({ allErrors: false, strict: false, validateFormats: false });
    ajv.addSchema(SCHEMA_0_1, "song");
    opCompiled = ajv.getSchema("song#/$defs/operation");
  }
  if (opCompiled(op)) return null;
  const kind = (op as any)?.op;
  const e = opCompiled.errors?.find((x: any) => x.keyword === "required" || x.keyword === "additionalProperties") ?? opCompiled.errors?.[0];
  const detail = e ? `${e.instancePath || "operation"} ${e.message}${e.params?.additionalProperty ? ` (${e.params.additionalProperty})` : ""}` : "invalid";
  return `The ${typeof kind === "string" ? `"${kind}" ` : ""}operation does not match the schema: ${detail}.`;
}
