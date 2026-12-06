# songstencil

The reference library and command-line tool for [Song Stencil](https://github.com/jxburros/SongStencil), a JSON format for writing a song once and getting every deliverable from it: MIDI, an editable score, tab, a chord chart and a lyric sheet.

Version 0.1.0 implements Song Stencil specification v0.1 (draft). What is and is not supported, feature by feature, is in the [support table](https://github.com/jxburros/SongStencil/blob/main/SUPPORT.md).

Requires Node.js 20 or later.

## Command line

```bash
npm install -g songstencil
songstencil --version                      # songstencil 0.1.0
```

| Command | Does |
| --- | --- |
| `songstencil validate song.songstencil.json` | Every validation stage (§18); lists errors and warnings with code and path |
| `songstencil resolve song.songstencil.json` | The resolved song, bar by bar (`--json` for the resolved form, `--out <dir>` to write it) |
| `songstencil export song.songstencil.json --to midi` | MIDI (add `--split parts` for one file per part, `--no-feel` for written timing) |
| `songstencil export song.songstencil.json --to musicxml` | An editable score, with TAB staves for fretted parts |
| `songstencil export song.songstencil.json --to chart` | A chord-and-lyric chart (ChordPro) |
| `songstencil export song.songstencil.json --to lyrics` | A lyric sheet |
| `songstencil export song.songstencil.json --to tab` | Text tab for the fretted parts |
| `songstencil format song.songstencil.json` | The canonical form (§19); `--write` to replace the file, `--check` to test it |
| `songstencil hash song.songstencil.json` | The `songHash` |
| `songstencil apply song.songstencil.json batch.json` | Applies an operation batch atomically (§15.3); `--write` to save |

Every export writes a conversion report next to its output (`song.midi.report.json`) listing what was inferred, approximated, omitted or needs setup in the receiving program; the last line on standard error names it.

Partial exports take named parts and a bar range, and are how a draft is previewed:

```bash
songstencil export sketch.songstencil.json --to midi --parts vox,gtr --bars "verse.1..chorus.1" --show-gaps
```

Exit codes: `0` success, `1` errors in the song, batch or selection, `2` usage, `3` a file could not be read or written, `4` refused (a full export of a draft, or an existing output without `--force`), `70` internal error. Every option, the file naming rules and the report format are in [docs/cli.md](https://github.com/jxburros/SongStencil/blob/main/docs/cli.md).

`songstencil import` (MusicXML to Song Stencil) is not in 0.1.0.

## Library

TypeScript callers can import `Song`, `Batch`, and the discriminated union `Operation`. Use `isSong(value)` to check the document shape and narrow unknown JSON. Use `validate(value)` for musical diagnostics.

```js
import { readFileSync, writeFileSync } from "node:fs";
import { parseSong, isSong, validate, resolve, songHash, format, applyBatch, exportSong, decodeMidi } from "songstencil";

const { song, diagnostics } = parseSong(readFileSync("hold-the-line.songstencil.json", "utf8"));
const problems = [...diagnostics, ...validate(song)];   // [] for a valid song
for (const d of problems) console.log(d.severity, d.code, d.path, d.message);

if (!isSong(song) || problems.some((d) => d.severity === "error")) throw new Error("Invalid song");

const { resolved } = resolve(song, { fingering: true });  // the resolved form (§10.4)
console.log(resolved.bars.length, songHash(song));

const midi = exportSong(song, { to: "midi", name: "hold-the-line" });
if (midi.ok) for (const f of midi.files) writeFileSync(f.name, f.bytes);
console.log(midi.report.entries);                       // the conversion report
console.log(decodeMidi(midi.files[0].bytes).tracks.map((t) => t.name));

const edit = applyBatch(song, { batch: [{ op: "replace", target: "chorus/vox/bar 1/@1/2", with: "B4:1/2" }] });
if (edit.applied) writeFileSync("hold-the-line.songstencil.json", format(edit.song));
```

| Export | Purpose |
| --- | --- |
| `parseSong(text)` | Reads JSON, migrates prototype `jxm` files; returns `{ song, diagnostics }` |
| `validate(song)` | Diagnostics for validation stages 2–6 (§18.6 shape: `severity`, `code`, `path`, `index`, `cause`, `message`, `hint`) |
| `format(song)`, `songHash(song)`, `canonicalObject(song)` | Canonical form and hash (§19) |
| `resolve(song, { selection, fingering })` | Unrolled, override-applied, optionally fingered song (§10.4, §17) |
| `applyBatch(song, batch)` | Atomic operations with locks (§15); `{ applied, song, diagnostics }` |
| `exportSong(song, { to, split, feel, selection, showGaps, name })` | MIDI, MusicXML, chart, lyrics or tab, with the conversion report |
| `renderMidi`, `writeMidi`, `decodeMidi` | The MIDI renderer (§16) and file codec |
| `toMusicXml`, `chordChart`, `lyricSheet`, `tabText` | The individual exporters |
| `Frac`, `parseBar`, `printBar`, `parsePath`, `parseChordSymbol`, `midiOf`, … | Fractions, music strings, paths, pitches and chords |
| `VERSION` | `"0.1.0"` |

The library has no file or network access; the CLI is a thin shell over it. Type declarations are included.

## Licence

MIT. See [LICENSE](LICENSE).
