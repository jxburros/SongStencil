// Lock coverage (§4.3, §15.4).
import { parsePath, type PathT } from "./path.js";
import type { Song } from "./song.js";

function sectionOf(song: Song, p: PathT): string | null {
  if (p.scopeKind === "section") return p.scope!;
  if (p.scopeKind === "instance") return (song.arrangement ?? []).find((i: any) => i?.id === p.scope)?.section ?? p.scope!.split(".")[0];
  if (p.scopeKind === "selector") return p.scope === "*" ? "*" : p.scope!.replace(/\.\*$/, "");
  return null;
}

function trackParts(song: Song, p: PathT): string[] | "all" {
  const t = p.track;
  if (!t || t.kind === "all") return "all";
  if (t.kind === "part") return [t.part!];
  if (t.kind === "set") return t.parts!;
  if (t.kind === "chords") return ["#chords"];
  if (t.kind === "lyrics") return [`#lyrics/${t.part}`];
  if (t.kind === "filter") {
    const [k, v] = t.filter!.split("=");
    const re = new RegExp("^" + v.replace(/\./g, "\\.").replace(/\*/g, ".*") + "$");
    return (song.parts ?? []).filter((x: any) => re.test(String(x[k] ?? ""))).map((x: any) => x.id);
  }
  return "all";
}

/** True when an operation on `target` would change content covered by the lock `lockTarget`. */
export function lockOverlaps(song: Song, lockTarget: string, target: string): boolean {
  const l = parsePath(lockTarget);
  const t = parsePath(target);
  if (!l || !t) return false;
  if (l.scopeKind === "tag" || t.scopeKind === "tag") return l.scope === t.scope;
  const ls = sectionOf(song, l);
  const ts = sectionOf(song, t);
  if (!ls || !ts) return false;
  if (ls !== "*" && ts !== "*" && ls !== ts) return false;
  // a lock on an instance covers that instance only; a definition edit reaches it too
  if (l.scopeKind === "instance" && t.scopeKind === "instance" && l.scope !== t.scope) return false;
  const lp = trackParts(song, l);
  const tp = trackParts(song, t);
  if (lp !== "all" && tp !== "all" && !lp.some((x) => tp.includes(x))) return false;
  if (!l.bars || !t.bars) return true;
  if (l.bars === "pickup" || t.bars === "pickup") return l.bars === t.bars;
  return l.bars.from <= t.bars.to && t.bars.from <= l.bars.to;
}
