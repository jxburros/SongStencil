// Paths, tags and selectors (§13).
import { Frac } from "./fraction.js";

export interface Track {
  kind: "part" | "chords" | "lyrics" | "all" | "set" | "filter";
  part?: string;
  parts?: string[];
  filter?: string;
}

export interface PathT {
  scope?: string; // section id, instance id, "song", "#tag", or a selector such as "verse.*" or "*"
  scopeKind?: "section" | "instance" | "song" | "tag" | "selector";
  track?: Track;
  bars?: { from: number; to: number } | "pickup";
  point?: string;
  voice?: number;
  filter?: string;
}

function splitSegments(text: string): string[] | null {
  const segs: string[] = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === "@") {
      const m = /^@[0-9]+(?:\/[0-9]+)?/.exec(text.slice(i));
      if (!m) return null;
      segs.push(m[0]);
      i += m[0].length;
    } else if (text[i] === "[") {
      const j = text.indexOf("]", i);
      if (j < 0) return null;
      segs.push(text.slice(i, j + 1));
      i = j + 1;
    } else {
      let j = text.indexOf("/", i);
      if (j < 0) j = text.length;
      segs.push(text.slice(i, j));
      i = j;
    }
    if (i < text.length) {
      if (text[i] !== "/") return null;
      i++;
      if (i === text.length) return null;
    }
  }
  return segs;
}

/** Parses a path. With `relative`, the scope is omitted (instance override targets, §14.2). */
export function parsePath(text: string, relative = false): PathT | null {
  if (typeof text !== "string" || !text) return null;
  const segs = splitSegments(text);
  if (!segs || segs.length === 0) return null;
  const p: PathT = {};
  let k = 0;
  if (!relative) {
    const s = segs[k++];
    if (s === "song") p.scopeKind = "song";
    else if (s.startsWith("#")) {
      if (!/^#[a-z][a-z0-9_-]*$/.test(s)) return null;
      p.scopeKind = "tag";
    } else if (s === "*" || /\.\*$/.test(s)) p.scopeKind = "selector";
    else if (/^[a-z][a-z0-9-]*\.[1-9][0-9]*$/.test(s)) p.scopeKind = "instance";
    else if (/^[a-z][a-z0-9-]*$/.test(s)) p.scopeKind = "section";
    else return null;
    p.scope = s;
  }
  // track
  if (k < segs.length) {
    const s = segs[k];
    if (s === "chords") {
      p.track = { kind: "chords" };
      k++;
    } else if (s === "lyrics") {
      const part = segs[k + 1];
      if (!part || !/^[a-z][a-z0-9-]*$/.test(part)) return null;
      p.track = { kind: "lyrics", part };
      k += 2;
    } else if (s === "*") {
      p.track = { kind: "all" };
      k++;
    } else if (/^\{[a-z0-9,-]+\}$/.test(s)) {
      p.track = { kind: "set", parts: s.slice(1, -1).split(",") };
      k++;
    } else if (/^\[(role|instrument)=[^\]]+\]$/.test(s)) {
      p.track = { kind: "filter", filter: s.slice(1, -1) };
      k++;
    } else if (/^[a-z][a-z0-9-]*$/.test(s) && !s.startsWith("bar") && s !== "pickup") {
      p.track = { kind: "part", part: s };
      k++;
    }
  }
  if (k < segs.length) {
    const s = segs[k];
    let m: RegExpExecArray | null;
    if (s === "pickup") {
      p.bars = "pickup";
      k++;
    } else if ((m = /^bar ([0-9]+)(?:-([0-9]+))?$/.exec(s))) {
      const from = Number(m[1]);
      const to = m[2] ? Number(m[2]) : from;
      if (from < 1 || to < from) return null;
      p.bars = { from, to };
      k++;
    }
  }
  if (k < segs.length && segs[k].startsWith("@")) {
    try {
      p.point = Frac.parse(segs[k].slice(1)).toString();
    } catch {
      return null;
    }
    k++;
  }
  if (k < segs.length && /^v[1-9][0-9]*$/.test(segs[k])) {
    p.voice = Number(segs[k].slice(1));
    k++;
  }
  if (k < segs.length && /^\[.+\]$/.test(segs[k])) {
    p.filter = segs[k].slice(1, -1);
    k++;
  }
  if (k !== segs.length) return null;
  if (relative && !p.track && !p.bars) return null;
  return p;
}

export function printPath(p: PathT): string {
  const segs: string[] = [];
  if (p.scope) segs.push(p.scope);
  if (p.track) {
    const t = p.track;
    if (t.kind === "part") segs.push(t.part!);
    else if (t.kind === "chords") segs.push("chords");
    else if (t.kind === "lyrics") segs.push("lyrics", t.part!);
    else if (t.kind === "all") segs.push("*");
    else if (t.kind === "set") segs.push(`{${t.parts!.join(",")}}`);
    else if (t.kind === "filter") segs.push(`[${t.filter}]`);
  }
  if (p.bars === "pickup") segs.push("pickup");
  else if (p.bars) segs.push(p.bars.from === p.bars.to ? `bar ${p.bars.from}` : `bar ${p.bars.from}-${p.bars.to}`);
  if (p.point !== undefined) segs.push(`@${p.point}`);
  if (p.voice && p.voice !== 1) segs.push(`v${p.voice}`);
  if (p.filter) segs.push(`[${p.filter}]`);
  return segs.join("/");
}

/** Path helpers used by diagnostics. */
export function barPath(scope: string, track: string, bar: number | "pickup", voice?: number): string {
  const b = bar === "pickup" || bar === 0 ? "pickup" : `bar ${bar}`;
  return `${scope}/${track}/${b}${voice && voice !== 1 ? `/v${voice}` : ""}`;
}

export function eventPath(scope: string, track: string, bar: number | "pickup", at: string, voice?: number): string {
  const b = bar === "pickup" || bar === 0 ? "pickup" : `bar ${bar}`;
  return `${scope}/${track}/${b}/@${at}${voice && voice !== 1 ? `/v${voice}` : ""}`;
}
