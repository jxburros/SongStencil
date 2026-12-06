// Chord-and-lyric chart (ChordPro style), lyric sheet and ASCII tab (§22.4).
import { Frac } from "./fraction.js";
import { parseLyricBar, type Ev } from "./musicstring.js";
import { instanceLyrics, type Resolved, type ResolvedBar } from "./resolve.js";
import { romanNumeral, parseChordSymbol } from "./chord.js";
import { keyName } from "./pitch.js";
import { isVocalPart, partStrings } from "./vocab.js";
import type { ReportEntry } from "./render.js";
import type { Song } from "./song.js";

export interface TextExport {
  text: string;
  report: ReportEntry[];
}

export interface SyllableAt {
  at: Frac; // offset in the bar
  text: string; // as written, with a trailing "-" when the word continues
  breakAfter?: "line" | "stanza";
}

/**
 * Aligns one bar's syllables with the bar's sung onsets (§12.2).
 * `tiedIn` holds the offsets of voice-1 notes that continue a tie.
 */
export function alignSyllables(events: Ev[], lyric: string, tiedIn: Set<string>): SyllableAt[] {
  const onsets = events
    .filter((e) => (e.voice ?? 1) === 1 && (e.type === "note" || e.type === "chord") && e.dur !== "grace" && !e.mods?.cue && !tiedIn.has(e.at))
    .sort((a, b) => Frac.parse(a.at).cmp(Frac.parse(b.at)));
  const out: SyllableAt[] = [];
  let i = 0;
  for (const s of parseLyricBar(lyric).syllables) {
    if (s.kind === "line" || s.kind === "stanza") {
      if (out.length) out[out.length - 1].breakAfter = s.kind;
      else out.push({ at: Frac.ZERO, text: "", breakAfter: s.kind });
      continue;
    }
    const on = onsets[i++];
    if (!on) break;
    if (s.kind === "melisma") continue;
    out.push({ at: Frac.parse(on.at), text: s.text });
  }
  return out;
}

/** Offsets of voice-1 tie continuations per resolved bar index, for one part. */
export function tieContinuations(bars: ResolvedBar[], part: string): Map<number, Set<string>> {
  const out = new Map<number, Set<string>>();
  let prev: { e: Ev; bi: number } | null = null;
  bars.forEach((b, bi) => {
    const evs = ((b.parts[part]?.events ?? []) as Ev[])
      .filter((e) => (e.voice ?? 1) === 1 && e.type !== "dynamic" && e.dur !== "grace")
      .sort((x, y) => Frac.parse(x.at).cmp(Frac.parse(y.at)));
    for (const e of evs) {
      if (prev && prev.e.mods?.tie && (e.type === "note" || e.type === "chord")) {
        if (!out.has(bi)) out.set(bi, new Set());
        out.get(bi)!.add(e.at);
      }
      prev = { e, bi };
    }
  });
  return out;
}

function instanceLabel(song: Song, instance: string): string {
  const inst = (song.arrangement ?? []).find((i: any) => i.id === instance);
  const sec = (song.sections ?? []).find((s: any) => s.id === inst?.section);
  const n = (song.arrangement ?? []).filter((i: any) => i.section === inst?.section).length;
  return (sec?.name ?? instance) + (n > 1 ? ` ${instance.split(".").pop()}` : "");
}

function groupByInstance(bars: ResolvedBar[]): { instance: string; pass: number; bars: { b: ResolvedBar; bi: number }[] }[] {
  const out: { instance: string; pass: number; bars: { b: ResolvedBar; bi: number }[] }[] = [];
  bars.forEach((b, bi) => {
    const last = out[out.length - 1];
    if (last && last.instance === b.instance && last.pass === b.pass) last.bars.push({ b, bi });
    else out.push({ instance: b.instance, pass: b.pass, bars: [{ b, bi }] });
  });
  return out;
}

function header(song: Song, resolved: Resolved, directive: boolean): string[] {
  const m = song.meta ?? {};
  const first = resolved.bars[0];
  const tempo = first ? `${first.tempo.bpm}` : "";
  const lines: string[] = [];
  const credit = [m.composers?.length ? `Music: ${m.composers.join(", ")}` : "", m.lyricists?.length ? `Words: ${m.lyricists.join(", ")}` : ""].filter(Boolean).join(" · ");
  if (directive) {
    lines.push(`{title: ${m.title ?? "Untitled"}${resolved.partial ? " (partial)" : ""}}`);
    if (m.artists?.length) lines.push(`{artist: ${m.artists.join(", ")}}`);
    if (credit) lines.push(`{subtitle: ${credit}}`);
    if (first) {
      lines.push(`{key: ${keyName(first.key)}}`);
      lines.push(`{time: ${first.meter.sig}}`);
      lines.push(`{tempo: ${tempo}}`);
    }
    if (m.copyright) lines.push(`{copyright: ${m.copyright}}`);
  } else {
    lines.push(`${m.title ?? "Untitled"}${resolved.partial ? " (partial)" : ""}`);
    if (credit) lines.push(credit);
    if (m.copyright) lines.push(m.copyright);
  }
  return lines;
}

function joinSyllables(parts: string[]): string {
  let s = "";
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    s += p.endsWith("-") ? p.slice(0, -1) : p + " ";
  }
  return s.trimEnd();
}

/** The vocal part whose lyrics the chart and lyric sheet follow: the first vocal part with lyrics. */
function lyricPart(song: Song, parts: string[], lyr: Map<string, Record<string, Record<number, string>>>): string | null {
  for (const p of song.parts ?? []) {
    if (!parts.includes(p.id) || !isVocalPart(song, p)) continue;
    for (const v of lyr.values()) if (v[p.id]) return p.id;
  }
  return null;
}

/** ChordPro-style chart: the harmony track per instance with lyrics aligned to chord positions (§22.4). */
export function chordChart(song: Song, resolved: Resolved, parts: string[]): TextExport {
  const lyr = instanceLyrics(song);
  const vp = lyricPart(song, parts, lyr);
  const ties = vp ? tieContinuations(resolved.bars, vp) : new Map();
  const out = header(song, resolved, true);
  out.push("");
  for (const g of groupByInstance(resolved.bars)) {
    const label = instanceLabel(song, g.instance) + (g.pass > 1 ? ` (pass ${g.pass})` : "");
    const romans: string[] = [];
    for (const { b } of g.bars) romans.push(b.chords.map((c) => (c.symbol === "N.C." ? "N.C." : romanNumeral(parseChordSymbol(c.symbol)!, b.key) ?? "")).join(" "));
    out.push(`{comment: ${label} — ${romans.join(" | ")}}`);
    const words = vp ? lyr.get(g.instance)?.[vp] : undefined;
    if (!words) {
      out.push("| " + g.bars.map(({ b }) => b.chords.map((c) => c.symbol).join(" ")).join(" | ") + " |");
      out.push("");
      continue;
    }
    let line = "";
    let pending = false;
    const flush = () => {
      if (line.trim()) out.push(line.replace(/\s+$/, ""));
      line = "";
      pending = false;
    };
    for (const { b, bi } of g.bars) {
      // A chord change on a new bar starts the next line; one later in the same bar stays with the words it follows.
      if (pending) flush();
      const syl = alignSyllables(b.parts[vp!]?.events ?? [], words[b.sectionBar] ?? "", ties.get(bi) ?? new Set());
      const points = [
        ...b.chords.map((c) => ({ at: Frac.parse(c.at), kind: 0, chord: c.symbol })),
        ...syl.map((s) => ({ at: s.at, kind: 1, s })),
      ].sort((x, y) => x.at.cmp(y.at) || x.kind - y.kind);
      for (const pt of points) {
        if ("chord" in pt) line += `[${pt.chord}]`;
        else {
          const s = (pt as any).s as SyllableAt;
          if (pending) flush();
          if (s.text) line += s.text.endsWith("-") ? s.text.slice(0, -1) : s.text + " ";
          if (s.breakAfter === "line" || s.breakAfter === "stanza") pending = true;
        }
      }
    }
    flush();
    out.push("");
  }
  return { text: out.join("\n").replace(/\n+$/, "\n"), report: [] };
}

/** Lyric sheet: readable lines from syllables, `/` and `//`, with `note` annotations (§12.4, §22.4). */
export function lyricSheet(song: Song, resolved: Resolved, parts: string[]): TextExport {
  const lyr = instanceLyrics(song);
  const vp = lyricPart(song, parts, lyr);
  const out = header(song, resolved, false);
  out.push("");
  if (!vp) return { text: out.join("\n") + "\n", report: [{ path: "song", category: "omitted", explanation: "No selected vocal part has lyrics." }] };
  const ties = tieContinuations(resolved.bars, vp);
  for (const g of groupByInstance(resolved.bars)) {
    const words = lyr.get(g.instance)?.[vp];
    if (!words) continue;
    out.push(`[${instanceLabel(song, g.instance)}${g.pass > 1 ? ` — pass ${g.pass}` : ""}]`);
    const inst = (song.arrangement ?? []).find((i: any) => i.id === g.instance);
    for (const a of song.annotations ?? []) {
      if (a.kind === "note" && (a.target === g.instance || a.target === inst?.section)) out.push(`(${a.text})`);
    }
    let cur: string[] = [];
    const flush = () => {
      if (cur.length) out.push(joinSyllables(cur));
      cur = [];
    };
    for (const { b, bi } of g.bars) {
      for (const s of alignSyllables(b.parts[vp]?.events ?? [], words[b.sectionBar] ?? "", ties.get(bi) ?? new Set())) {
        if (s.text) cur.push(s.text);
        if (s.breakAfter === "line") flush();
        if (s.breakAfter === "stanza") {
          flush();
          out.push("");
        }
      }
    }
    flush();
    if (out[out.length - 1] !== "") out.push("");
  }
  return { text: out.join("\n").replace(/\n+$/, "\n"), report: [] };
}

/** ASCII tab for stringed parts with resolved fingering (§22.4). */
export function tabText(song: Song, resolved: Resolved, parts: string[]): TextExport {
  const report: ReportEntry[] = [];
  const out = header(song, resolved, false);
  out.push("");
  for (const p of song.parts ?? []) {
    if (!parts.includes(p.id)) continue;
    const strings = partStrings(song, p);
    if (!strings) continue;
    const names = [...strings.tuning].reverse().map((t) => t.replace(/-?[0-9]+$/, ""));
    const width = Math.max(...names.map((n) => n.length));
    out.push(`${p.name} — tuning ${strings.tuning.join(" ")}${strings.capo ? `, capo ${strings.capo}` : ""}`);
    const legend = new Set<string>();
    let rows: string[][] = names.map(() => []);
    let chordLine: string[] = [];
    let barsInLine = 0;
    const flushLine = () => {
      if (!barsInLine) return;
      out.push(" ".repeat(width + 1) + chordLine.join("").replace(/\s+$/, ""));
      rows.forEach((r, i) => out.push(names[i].padEnd(width) + "|" + r.join("")));
      out.push("");
      rows = names.map(() => []);
      chordLine = [];
      barsInLine = 0;
    };
    for (const b of resolved.bars) {
      const entry = b.parts[p.id];
      if (!entry) continue;
      const evs = (entry.events as Ev[]).filter((e) => e.type === "note" || e.type === "chord" || e.type === "symbol");
      const times = [...new Set(evs.map((e) => e.at))].sort((x, y) => Frac.parse(x).cmp(Frac.parse(y)));
      const cells: string[][] = names.map(() => []);
      const labels: string[] = [];
      if (times.length === 0) {
        cells.forEach((c) => c.push("--------"));
        labels.push("        ");
      }
      for (const t of times) {
        const col: string[] = names.map(() => "");
        let label = "";
        for (const e of evs.filter((x) => x.at === t)) {
          const marks = (m: any) => {
            let s = "";
            if (m?.bend !== undefined) {
              s += "b";
              legend.add("b bend");
            }
            if (m?.hammer) legend.add("h hammer-on");
            if (m?.pull) legend.add("p pull-off");
            if (m?.vib) {
              s += "~";
              legend.add("~ vibrato");
            }
            if (m?.letring) legend.add("(let ring)");
            if (m?.pm) {
              s += "pm";
              legend.add("pm palm mute");
            }
            if (m?.slide === true) {
              s += "/";
              legend.add("/ slide");
            }
            return s;
          };
          const pre = e.mods?.hammer ? "h" : e.mods?.pull ? "p" : "";
          const positions = e.type === "note" ? [e.position] : e.positions ?? [];
          if (e.type === "symbol") label = `${e.symbol}${e.voicing ? ` (${e.voicing})` : ""}`;
          positions.forEach((pos) => {
            if (!pos) return;
            const row = pos.string - 1;
            let cell = `${pre}${pos.fret}${marks(e.mods)}`;
            if (e.mods?.bend !== undefined) {
              const pts = Array.isArray(e.mods.bend) ? e.mods.bend : [e.mods.bend];
              cell = `${pre}${pos.fret}b${pos.fret + Number(pts[pts.length - 1] === 0 ? pts[1] ?? 0 : pts[pts.length - 1])}${e.mods.vib ? "~" : ""}`;
            }
            if (e.mods?.letring) cell += "(lr)";
            col[row] = cell;
          });
          if (positions.some((x) => !x)) report.push({ path: `${b.instance}/${p.id}/bar ${b.sectionBar}/@${e.at}`, category: "omitted", explanation: "A note without a position is left out of the tab." });
        }
        const w = Math.max(3, ...col.map((c) => c.length + 1), label.length + 1);
        col.forEach((c, i) => cells[i].push(c.padEnd(w, "-")));
        labels.push(label.padEnd(w));
      }
      cells.forEach((c, i) => rows[i].push("-" + c.join("") + "-|"));
      chordLine.push(" " + labels.join("") + "  ");
      barsInLine++;
      if (barsInLine === 4) flushLine();
    }
    flushLine();
    if (legend.size) out.push(`Legend: ${[...legend].join(", ")}`);
    if ((resolved.bars[0]?.parts[p.id]?.pattern)) out.push(`Chord-symbol events are shown as their voicing; the strum or pick pattern (${resolved.bars[0].parts[p.id].pattern}) is a render rule and is not written out.`);
    out.push("");
  }
  return { text: out.join("\n").replace(/\n+$/, "\n"), report };
}
