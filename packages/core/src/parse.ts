// Stage 1: reading a song file (§3.1, §18.1) and the prototype `jxm` migration (§3).
import { type Diagnostic, diag } from "./diagnostics.js";

/** Maps the prototype `jxm` version key to `songstencil` (§3). Returns a new object. */
export function migrate(song: any): { song: any; migrated: boolean; diagnostics: Diagnostic[] } {
  if (!song || typeof song !== "object" || Array.isArray(song) || song.jxm === undefined) return { song, migrated: false, diagnostics: [] };
  if (song.songstencil !== undefined && song.songstencil !== song.jxm)
    return { song, migrated: false, diagnostics: [diag("E-VERSION", "song", "The file carries both jxm and songstencil markers with different values.", { stage: 1 })] };
  const out: any = { songstencil: song.songstencil ?? song.jxm };
  for (const [k, v] of Object.entries(song)) if (k !== "jxm" && k !== "songstencil") out[k] = v;
  return { song: out, migrated: true, diagnostics: [] };
}

/** Parses the UTF-8 text of a song file. `song` is absent when stage 1 fails. */
export function parseSong(text: string): { song?: any; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  if (text.charCodeAt(0) === 0xfeff) diagnostics.push(diag("E-SCHEMA", "song", "The file starts with a byte-order mark (§3.1).", { stage: 1, severity: "warning" }));
  let song: any;
  try {
    song = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch (e) {
    return { diagnostics: [diag("E-SYNTAX", "song", `The file is not valid JSON: ${(e as Error).message}`, { stage: 1 })] };
  }
  if (!song || typeof song !== "object" || Array.isArray(song)) return { diagnostics: [diag("E-SCHEMA", "song", "The file must hold one JSON object.", { stage: 1 })] };
  const m = migrate(song);
  diagnostics.push(...m.diagnostics);
  if (m.diagnostics.length) return { song, diagnostics };
  return { song: m.song, diagnostics };
}
