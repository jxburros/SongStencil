// Canonical form (§19) and songHash (§19.3).
import { Frac } from "./fraction.js";
import { hasExtensionData, printBar } from "./musicstring.js";
import { barEvents, carriedStarts, clone, customModNames, sectionBarLengths, sectionStartMeter, type Song } from "./song.js";
import { sha256Hex } from "./sha256.js";

const ORDERS: Record<string, string[]> = {
  top: ["songstencil", "meta", "global", "definitions", "parts", "sections", "arrangement", "annotations", "locks", "provenance"],
  meta: ["title", "artists", "composers", "lyricists", "copyright", "seed", "draft", "created", "modified"],
  global: ["key", "meter", "tempo", "dynamics"],
  key: ["tonic", "mode"],
  meter: ["sig", "groups"],
  tempo: ["bpm", "unit"],
  definitions: ["tags", "patterns", "voicings", "articulations", "techniques", "instruments"],
  pattern: ["kind", "grid", "steps", "spread", "accent"],
  voicing: ["chord", "positions", "pitches"],
  custom: ["description", "render", "fallback"],
  instrument: ["base", "strings", "range", "program", "lyrics", "drums"],
  part: ["id", "name", "instrument", "role", "range", "strings", "render"],
  strings: ["tuning", "capo", "frets"],
  render: ["pattern", "voicing", "velocity", "gate", "grace", "fermata", "swing", "offset", "humanize", "keyswitch", "midi"],
  midi: ["program", "channelMode", "channel"],
  swing: ["unit", "ratio"],
  humanize: ["timing", "velocity"],
  velocity: ["pp", "p", "mp", "mf", "f", "ff", "fff"],
  section: ["id", "name", "bars", "pickup", "meter", "key", "tempo", "events", "chords", "parts", "lyrics"],
  sectionPart: ["defaults", "pickup", "bars"],
  defaults: ["pattern", "voicing", "dynamics", "velocity", "gate", "grace", "fermata", "swing", "offset", "humanize", "keyswitch", "midi"],
  lyricPart: ["pickup", "bars"],
  sectionEvent: ["at", "meter", "key", "tempo", "ramp"],
  position: ["bar", "offset"],
  ramp: ["until", "curve"],
  instance: ["id", "section", "repeat", "meter", "key", "tempo", "overrides"],
  op: ["op", "target", "with", "events", "by", "spelling", "spill", "factor", "dynamics", "pattern", "voicing", "mods", "render", "meter", "key", "tempo", "keys", "bars", "pickup", "name", "positions", "around", "amount"],
  annotation: ["target", "kind", "text"],
  lock: ["target", "reason"],
  provenance: ["target", "author", "note"],
};

function ordered(obj: any, order: string[], child?: (k: string, v: any) => any): any {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return obj;
  const out: any = {};
  const keys = Object.keys(obj);
  for (const k of order) if (k in obj && obj[k] !== undefined) out[k] = child ? child(k, obj[k]) : obj[k];
  for (const k of keys) if (!(k in out) && !k.startsWith("x-") && obj[k] !== undefined) out[k] = child ? child(k, obj[k]) : obj[k];
  for (const k of keys.filter((k) => k.startsWith("x-")).sort()) out[k] = obj[k];
  return out;
}

function frac(v: any, signed = false): any {
  if (typeof v !== "string") return v;
  try {
    return Frac.parse(v, signed).toString();
  } catch {
    return v;
  }
}

function keyObj(k: any) {
  return ordered(k, ORDERS.key);
}
function meterObj(m: any) {
  return ordered(m, ORDERS.meter);
}
function tempoObj(t: any) {
  return ordered(t, ORDERS.tempo, (k, v) => frac(v));
}
function renderObj(r: any, order = ORDERS.render) {
  return ordered(r, order, (k, v) => {
    if (k === "midi") return ordered(v, ORDERS.midi);
    if (k === "swing") return ordered(v, ORDERS.swing, (_, x) => frac(x));
    if (k === "humanize") return typeof v === "string" ? v : ordered(v, ORDERS.humanize, (kk, x) => (kk === "timing" ? frac(x) : x));
    if (k === "velocity") return ordered(v, ORDERS.velocity);
    if (k === "gate" || k === "grace" || k === "fermata") return frac(v);
    if (k === "offset") return frac(v, true);
    if (k === "keyswitch") return ordered(v, ["pm", "dead", "harm"]);
    return v;
  });
}

function canonBars(bars: any[], lengths: Frac[], kind: "part" | "chords", opts: any): any[] {
  // bars[i] is source index i; lengths are per section bar (1-based), so walk with shorthand counts
  const out: string[] = [];
  let bar = 1;
  for (const b of bars) {
    if (typeof b === "string" && /^(R\*[0-9]+|%(\*[0-9]+)?)$/.test(b)) {
      out.push(b);
      const m = /\*([0-9]+)/.exec(b);
      bar += m ? Number(m[1]) : 1;
      continue;
    }
    const len = lengths[bar] ?? lengths[lengths.length - 1] ?? Frac.ONE;
    const { events, problems } = barEvents(b, kind, len, opts);
    let printed: string | null = null;
    if (problems.length === 0 && !hasExtensionData(b)) printed = printBar(events, len, kind);
    out.push(printed ?? (b as any));
    bar++;
  }
  if (kind === "chords") return out;
  // identical consecutive full-bar rests become R*n (§19.2)
  const merged: any[] = [];
  for (const v of out) {
    const n = v === "R" ? 1 : typeof v === "string" && /^R\*([0-9]+)$/.test(v) ? Number(v.slice(2)) : 0;
    const last = merged[merged.length - 1];
    const ln = last === "R" ? 1 : typeof last === "string" && /^R\*([0-9]+)$/.test(last) ? Number(last.slice(2)) : 0;
    if (n && ln) merged[merged.length - 1] = `R*${n + ln}`;
    else merged.push(v);
  }
  return merged;
}

function canonOp(op: any, lengths: Frac[] | null, opts: any): any {
  return ordered(op, ORDERS.op, (k, v) => {
    if (k === "by" && typeof v === "string") return frac(v, true);
    if (k === "factor") return frac(v);
    if (k === "key") return keyObj(v);
    if (k === "meter") return meterObj(v);
    if (k === "tempo") return tempoObj(v);
    if (k === "render") return renderObj(v);
    if (k === "with" || k === "events") {
      const list = Array.isArray(v) ? v : [v];
      const len = lengths?.[1] ?? Frac.ONE;
      const res = list.map((b: any) => {
        if (typeof b === "string") {
          const { events, problems } = barEvents(b, "part", len, opts);
          if (problems.length) return b;
          // a replacement at an event spans that event, not a bar; keep "R" unless it is literally R
          if (b.trim() === "R") return "R";
          const p = printBar(events, Frac.of(1000000), "part");
          return p ?? b;
        }
        return b;
      });
      return Array.isArray(v) ? res : res[0];
    }
    return v;
  });
}

/** Returns the canonical object (§19.1). */
export function canonicalObject(input: Song): Song {
  const song = clone(input);
  const opts = { customMods: customModNames(song) };
  const starts = carriedStarts(song);
  const lengthsBySection = new Map<string, Frac[]>();
  for (const s of song.sections ?? []) {
    try {
      lengthsBySection.set(s.id, sectionBarLengths(s, sectionStartMeter(song, s, starts)).lengths);
    } catch {
      /* malformed meter: leave bars as written */
    }
  }
  const meta = { ...song.meta };
  if (meta.draft === false) delete meta.draft;
  if (meta.seed === 0) delete meta.seed;
  const out: any = ordered(song, ORDERS.top, (k, v) => {
    switch (k) {
      case "meta":
        return ordered(meta, ORDERS.meta);
      case "global":
        return ordered(v, ORDERS.global, (kk, vv) => (kk === "key" ? keyObj(vv) : kk === "meter" ? meterObj(vv) : kk === "tempo" ? tempoObj(vv) : vv));
      case "definitions":
        return ordered(v, ORDERS.definitions, (kk, vv) => {
          if (!vv || typeof vv !== "object") return vv;
          const m: any = {};
          for (const id of Object.keys(vv)) {
            const d = vv[id];
            if (kk === "patterns") m[id] = ordered(d, ORDERS.pattern, (f, x) => (f === "grid" || f === "spread" ? frac(x) : x));
            else if (kk === "voicings") m[id] = ordered(d, ORDERS.voicing);
            else if (kk === "instruments")
              m[id] = ordered(d, ORDERS.instrument, (f, x) => (f === "strings" ? ordered(dropDefaults(x, { capo: 0 }), ORDERS.strings) : x));
            else if (kk === "articulations" || kk === "techniques") m[id] = ordered(d, ORDERS.custom);
            else m[id] = d;
          }
          return m;
        });
      case "parts":
        return v.map((p: any) =>
          ordered(p, ORDERS.part, (kk, vv) => {
            if (kk === "strings") return ordered(dropDefaults(vv, { capo: 0 }), ORDERS.strings);
            if (kk === "render") return renderObj(vv);
            return vv;
          }),
        );
      case "sections":
        return v.map((s: any) => {
          const lengths = lengthsBySection.get(s.id) ?? [Frac.ZERO, Frac.ONE];
          return ordered(s, ORDERS.section, (kk, vv) => {
            if (kk === "pickup") return frac(vv);
            if (kk === "key") return keyObj(vv);
            if (kk === "meter") return meterObj(vv);
            if (kk === "tempo") return tempoObj(vv);
            if (kk === "events")
              return vv.map((e: any) =>
                ordered(e, ORDERS.sectionEvent, (f, x) => {
                  if (f === "at") return ordered({ ...x, offset: frac(x.offset) }, ORDERS.position);
                  if (f === "key") return keyObj(x);
                  if (f === "meter") return meterObj(x);
                  if (f === "tempo") return tempoObj(x);
                  if (f === "ramp") return ordered(x, ORDERS.ramp, (g, y) => (g === "until" ? ordered({ ...y, offset: frac(y.offset) }, ORDERS.position) : y));
                  return x;
                }),
              );
            if (kk === "chords") {
              if (Array.isArray(vv)) return canonBars(vv, lengths, "chords", opts);
              return ordered(vv, ORDERS.lyricPart, (f, x) => (f === "bars" ? canonBars(x, lengths, "chords", opts) : f === "pickup" ? canonBars([x], [Frac.ZERO, lengths[0]], "chords", opts)[0] : x));
            }
            if (kk === "parts") {
              const m: any = {};
              for (const pid of Object.keys(vv)) {
                const pe = vv[pid];
                if (typeof pe !== "object" || pe === null || pid.startsWith("x-")) {
                  m[pid] = pe;
                  continue;
                }
                m[pid] = ordered(pe, ORDERS.sectionPart, (f, x) => {
                  if (f === "bars") return canonBars(x, lengths, "part", opts);
                  if (f === "pickup") return canonBars([x], [Frac.ZERO, lengths[0]], "part", opts)[0];
                  if (f === "defaults") return renderObj(x, ORDERS.defaults);
                  return x;
                });
              }
              return m;
            }
            if (kk === "lyrics") {
              const m: any = {};
              for (const pid of Object.keys(vv)) m[pid] = pid.startsWith("x-") ? vv[pid] : ordered(vv[pid], ORDERS.lyricPart);
              return m;
            }
            return vv;
          });
        });
      case "arrangement":
        return v.map((inst: any) =>
          ordered(dropDefaults(inst, { repeat: 1 }), ORDERS.instance, (kk, vv) => {
            if (kk === "overrides") {
              const sec = (song.sections ?? []).find((s: any) => s.id === inst.section);
              const lengths = sec ? lengthsBySection.get(sec.id) ?? null : null;
              return vv.map((op: any) => canonOp(op, lengths, opts));
            }
            if (kk === "key") return keyObj(vv);
            if (kk === "meter") return meterObj(vv);
            if (kk === "tempo") return tempoObj(vv);
            return vv;
          }),
        );
      case "annotations":
        return v.map((a: any) => ordered(a, ORDERS.annotation));
      case "locks":
        return v.map((a: any) => ordered(a, ORDERS.lock));
      case "provenance":
        return v.map((a: any) => ordered(a, ORDERS.provenance));
    }
    return v;
  });
  for (const k of ["definitions", "annotations", "locks", "provenance"]) {
    const v = out[k];
    if (v && ((Array.isArray(v) && v.length === 0) || (!Array.isArray(v) && Object.keys(v).length === 0))) delete out[k];
  }
  for (const inst of out.arrangement ?? []) if (Array.isArray(inst.overrides) && inst.overrides.length === 0) delete inst.overrides;
  return out;
}

function dropDefaults(obj: any, defaults: Record<string, any>): any {
  if (!obj || typeof obj !== "object") return obj;
  const out = { ...obj };
  for (const [k, v] of Object.entries(defaults)) if (out[k] === v) delete out[k];
  return out;
}

/** Canonical text (§19.1): two-space JSON, LF, final newline. */
export function format(song: Song): string {
  return JSON.stringify(canonicalObject(song), null, 2) + "\n";
}

/** songHash (§19.3): SHA-256 of the canonical form without timestamps and provenance. */
export function songHash(song: Song): string {
  const c = clone(song);
  if (c.meta) {
    delete c.meta.created;
    delete c.meta.modified;
  }
  delete c.provenance;
  return sha256Hex(format(c));
}
