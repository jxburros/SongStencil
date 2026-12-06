// Lock coverage (§4.3, §15.4).
import { parsePath, type PathT } from "./path.js";
import { barEvents, carriedStarts, customModNames, expandBarEntries, sectionBarLengths, sectionStartMeter, type Song } from "./song.js";

/** Source locations for an event tag, or the path named by a range tag. */
export function* tagPaths(song: Song, name: string): Generator<string> {
  const range = song.definitions?.tags?.[name];
  if (typeof range === "string" && !range.startsWith("#")) yield range;
  const starts = carriedStarts(song);
  const options = { customMods: customModNames(song) };
  for (const section of song.sections ?? []) {
    const { lengths } = sectionBarLengths(section, sectionStartMeter(song, section, starts));
    for (const part of song.parts ?? []) {
      const track = section.parts?.[part.id];
      if (!track || track === "tacet") continue;
      const bars = [track.pickup, ...expandBarEntries(track.bars).entries.map((entry) => entry.value)];
      for (const [bar, value] of bars.entries()) {
        if (!value || !lengths[bar]) continue;
        for (const event of barEvents(value, "part", lengths[bar], options).events) {
          if (event.tag === name) yield `${section.id}/${part.id}/${bar ? "bar " + bar : "pickup"}/@${event.at}/v${event.voice ?? 1}`;
        }
      }
    }
  }
}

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
export function lockOverlaps(song: Song, lockTarget: string, target: string, operation: string): boolean {
  const l = parsePath(lockTarget);
  const t = parsePath(target);
  if (!l || !t) return false;
  if (l.scopeKind === "tag") {
    for (const path of tagPaths(song, l.scope!.slice(1))) if (lockOverlaps(song, path, target, operation)) return true;
    return false;
  }
  if (t.scopeKind === "tag") return lockOverlaps(song, target, lockTarget, operation);
  const ls = sectionOf(song, l);
  const ts = sectionOf(song, t);
  if (!ls || !ts) return false;
  if (ls !== "*" && ts !== "*" && ls !== ts) return false;
  // a lock on an instance covers that instance only; a definition edit reaches it too
  if (l.scopeKind === "instance" && t.scopeKind === "instance" && l.scope !== t.scope) return false;
  const lp = trackParts(song, l);
  const tp = trackParts(song, t);
  if (lp !== "all" && tp !== "all" && !lp.some((x) => tp.includes(x))) return false;
  // Some operations rewrite a whole bar or a span even when addressed via a point.
  const editsIndividualEvents = t.track?.kind !== "chords" &&
    !["tacet", "retrograde", "insert"].includes(operation) &&
    (operation !== "replace" || t.point !== undefined);
  if (editsIndividualEvents) {
    if (l.point !== undefined && t.point !== undefined && l.point !== t.point) return false;
    if (l.voice !== undefined && t.voice !== undefined && l.voice !== t.voice) return false;
  }
  if (!l.bars || !t.bars) return true;
  if (l.bars === "pickup" || t.bars === "pickup") return l.bars === t.bars;
  return l.bars.from <= t.bars.to && t.bars.from <= l.bars.to;
}
