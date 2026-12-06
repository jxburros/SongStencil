# Command-line interface

The `songstencil` command validates a song, prints its resolved form and exports it. It is a thin shell over the [shared core](core.md): the CLI reads and writes files and formats messages, and the core does everything else, so the CLI and the apps cannot disagree about a song.

> **Status: implemented in `songstencil` 0.1.0.** Install with `npm install -g songstencil`; `songstencil --help` prints the usage summary. Every command below is exercised by `packages/core/test/cli.test.mjs` and by the transcripts in [`examples/*/generated/commands.txt`](../examples/). Section references (§n) point to the [specification](../spec/songstencil-0.1.md).

## 1. Commands

| Command | Does | Writes |
| --- | --- | --- |
| `songstencil validate <file>` | Runs every validation stage (§18.1) and lists all errors and warnings | Nothing |
| `songstencil resolve <file>` | Prints the resolved song (§10.4) in a readable bar-by-bar listing | Nothing, unless `--out` is given |
| `songstencil export <file> --to <format>` | Exports the song or a selection as `midi`, `musicxml`, `chart`, `lyrics` or `tab` | The export and its conversion report |
| `songstencil import <file.musicxml>` | Converts a MusicXML score (`.musicxml`, `.xml` or compressed `.mxl`) to a song file ([musicxml-import.md](musicxml-import.md)) | The song file and its conversion report |
| `songstencil format <file>` | Prints the canonical form (§19). `--write` replaces the file; `--check` only reports | Nothing, unless `--write` is given |
| `songstencil hash <file>` | Prints the `songHash` (§19.3) | Nothing |
| `songstencil apply <file> <batch.json>` | Applies an operation batch atomically (§15.3) and prints the new canonical form. `--write` replaces the file | Nothing, unless `--write` is given |

`<file>` may be `-` to read the song from standard input.

### Options shared by all commands

| Option | Meaning |
| --- | --- |
| `--json` | Print machine-readable JSON on standard output instead of text |
| `--strict` | Treat warnings as errors for the exit code |
| `--quiet` | Print nothing on success |
| `--name <name>` | The output stem when the song is read from standard input |
| `--version`, `--help` | Version and usage |

### Output streams

- Results (resolved listing, canonical text, hash, JSON) go to standard output.
- Diagnostics and progress lines go to standard error, one diagnostic per line:

```
error E-BAR-SUM intro/keys/bar 1: Voice 1 sums to 3/4; the bar length is 1.
warning W-RANGE verse/vox/bar 3/@1/4: D6 is above the part's range (C3–C6).
1 error, 1 warning
```

- With `--json`, standard output holds one object: `{ "ok": false, "diagnostics": [ … ] }`, using the diagnostic shape in [core.md](core.md), plus `outputs` and `report` paths for commands that write files.

## 2. Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Success. Warnings may have been printed |
| `1` | The song, the batch or the selection has errors (including `E-SELECTION` and `E-CHANNELS`). Diagnostics were printed and nothing was written |
| `2` | Usage error: unknown command or option, malformed selection, missing argument |
| `3` | A file could not be read or written |
| `4` | Refused: a full-song export of a draft (`E-DRAFT`, §18.5), or an existing output file without `--force` |
| `70` | Internal error. This is a bug; the message asks for a report |

Rules:

- A command never writes a partial set of outputs. If the exit code is not `0`, no output file was created or changed, with one exception: `import` saves a score it cannot make complete as a draft (`meta.draft: true`) with its report, prints the errors and exits `1` ([musicxml-import.md](musicxml-import.md) section 1). A score that cannot be read at all writes nothing.
- `--strict` turns a run with warnings and no errors into exit code `1`.
- `validate` exits `0` for a draft whose only problems are completeness issues, and says the file is a draft. A draft's completeness issues are shown as warnings (§18.5).
- Scripts should test for `0` and treat everything else as failure; codes `1` to `4` exist so a person can tell what kind.

## 3. File naming

A song file is `<name>.songstencil.json` (§3). `<name>` is the stem used for everything generated from it.

| Output | File name |
| --- | --- |
| Resolved song, with `resolve --out` | `<name>.resolved.json` |
| MIDI, whole song, all parts | `<name>.mid` |
| MIDI, one file per part (`--split parts`) | `<name>.<part-id>.mid` |
| MIDI with written timing only (`--no-feel`) | `<name>.written.mid`, `<name>.<part-id>.written.mid` |
| Partial MIDI (any `--parts` or `--bars`) | `<name>.partial.mid`, `<name>.partial.<part-id>.mid` |
| MusicXML score (`--to musicxml`) | `<name>.musicxml` |
| Chord-and-lyric chart in ChordPro form (`--to chart`) | `<name>.chart.txt` |
| Lyric sheet (`--to lyrics`) | `<name>.lyrics.txt` |
| Tab for the fretted parts (`--to tab`) | `<name>.tab.txt` |
| Conversion report for an export | `<name>.<format>.report.json`, for example `<name>.midi.report.json` or `<name>.partial.chart.report.json` |
| Song imported from `score.musicxml` | `score.songstencil.json` |
| Conversion report for that import | `score.import.report.json` |

Rules:

- Outputs are written next to the song file. `--out <dir>` chooses another directory; the file names stay the same.
- `<part-id>` is the part's `id` (§7.1), not its display name, so names are stable and safe on every file system. The display name is the track name inside the file ([midi-export.md](midi-export.md)).
- Suffixes combine in this order: `partial`, part id, `written`. Example: `hold-the-line.partial.gtr.written.mid`.
- An existing file is not overwritten unless `--force` is given (exit code `4`). Exports are caches and may always be regenerated (§3.2), so `--force` is safe for them; it is required so that an import never replaces a song someone has edited.
- A song read from standard input needs `--name <name>` for any command that writes files.

## 4. Partial selection

A partial export or preview needs an explicit choice of parts and bars (§18.5). The CLI takes them as two options.

```
--parts <part-id>[,<part-id>…]
--bars  <position>[..<position>]
position = instance-id [ "/bar " n [ "-" m ] | "/pickup" ]
```

| Example | Selects |
| --- | --- |
| `--parts gtr --bars chorus.2` | The guitar for all of the second chorus |
| `--parts gtr,lead --bars "chorus.2/bar 2"` | Two parts, one bar |
| `--parts vox --bars "verse.1/bar 1-2"` | Bars 1 to 2 of the first verse |
| `--parts vox,gtr --bars "verse.2..chorus.2"` | From the start of verse 2 to the end of chorus 2 |
| `--parts gtr --bars "verse.2/bar 2..chorus.2/bar 1"` | From bar 2 of verse 2 to bar 1 of chorus 2 |
| `--parts lead` | The lead part for the whole song |

Rules:

- Positions use the path spelling of §13.1: instance ids and section bar numbers. Because `bar 2` contains a space, quote the value in a shell.
- Parts are named by id. Wildcards and role filters are not accepted: §18.5 requires the caller to name the parts.
- `a..b` is one contiguous run in arrangement order, from the first selected bar of `a` to the last selected bar of `b`. `b` must not come before `a`. Disjoint selections are separate exports.
- An instance with `repeat` greater than 1 is selected with all its passes.
- `--bars` without `--parts` is a usage error (exit code `2`). `--parts` without `--bars` selects the whole song for those parts.
- Either option makes the export partial, for a draft or for a finished song.
- The two options are the command-line spelling of the selection object in §18.5: `--parts` is its `parts`, the left side of `--bars` its `from`, the right side its `to`. A bar range `n-m` on a single position sets both.

What happens to a selection (§18.5):

1. Everything the selected bars depend on is resolved first: the tempo, meter, key and dynamics in effect, overrides, harmony, tuning and definitions, including values set before the selection starts.
2. The selection is validated at error severity. An incomplete bar, a wrong lyric count or a missing reference inside it fails with exit code `1`, draft or not.
3. If a boundary cuts a tie, a tempo ramp, a hairpin or a legato technique (`hammer`, `pull`, flag `slide`, `letring`), the selection is rejected with `E-SELECTION` at the cut element, and the diagnostic's `hint` gives the range that would include it:

```
error E-SELECTION chorus.1/vox/bar 1/@1/2: the selection ends inside a tie. Use --bars "chorus.1/bar 1-2".
```

4. Unfinished material outside the selection does not block the export and is not listed, unless `--show-gaps` is given, in which case it is listed separately under its own heading and in the report's `gaps` array.
5. The source file and its `meta.draft` flag are not changed.

A partial export is labelled three ways: `.partial` in the file name, `(partial)` after the title in the MIDI sequence name, and `"partial": true` with the source ranges in the report.

Without a selection, exporting a draft is refused with `E-DRAFT` (exit code `4`) and the outstanding completeness issues are listed.

## 5. The conversion report

Every `export` and `import` writes a conversion report (§22) next to its output. To find it:

- It has the output's stem and ends in `.report.json` (section 3). One report covers all the files of a `--split parts` export.
- The last line on standard error names it: `report: hold-the-line.midi.report.json (3 entries)`.
- With `--json`, the `report` field holds its path.
- `--report <path>` writes it somewhere else. `--report -` prints it on standard output and writes no report file.

The report is written on every successful conversion, including when it has no entries. An empty `entries` list means the converter found no exceptions for the requested output (§22). A failed conversion writes no report; its diagnostics are the output.

```json
{
  "songstencilReport": 1,
  "tool": "songstencil 0.1.0",
  "format": "midi",
  "direction": "export",
  "source": "hold-the-line.songstencil.json",
  "songHash": "…",
  "outputs": ["hold-the-line.vox.mid", "hold-the-line.lead.mid", "hold-the-line.gtr.mid"],
  "scope": { "partial": false, "parts": ["vox", "lead", "gtr"] },
  "resolverProfile": "default-0.1",
  "entries": [
    { "path": "*/lead", "category": "requires-setup",
      "explanation": "Bends use pitch-bend range ±12 semitones on channels 2–7. The receiving instrument must use the same range." },
    { "path": "*/gtr", "category": "inferred",
      "explanation": "Voicings were chosen from definitions: Em-open, C-open, G-open, D-open." }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `format`, `direction` | What was converted, and whether it was an export or an import |
| `source`, `songHash` | The input file and the hash of the song that was converted |
| `outputs` | Every file written |
| `scope` | The parts covered; for a partial export, `"partial": true` and `selection`, the selection object of §18.5 |
| `resolverProfile` | The fingering profile, when the resolver ran (§17.4). Absent otherwise |
| `entries` | One per exception: `path`, `category` (`inferred`, `approximated`, `omitted`, `requires-setup`) and `explanation`. Repeated issues are grouped by path range |
| `gaps` | Only with `--show-gaps`: unfinished material outside the selection |

What each converter puts in `entries` is listed in [midi-export.md](midi-export.md) and [musicxml-import.md](musicxml-import.md).

## 6. Importing MusicXML

```
songstencil import <file.musicxml|.xml|.mxl> [--out <dir>] [--force] [--report <path>|-] [--name <name>] [--json]
```

- A file that starts with the ZIP signature is read as compressed MusicXML (`.mxl`), whatever its extension; anything else as an XML text file in UTF-8 or UTF-16.
- The song is written as `<stem>.songstencil.json` and the report as `<stem>.import.report.json` (section 3), next to the score or in `--out`. `--report <path>` puts the report elsewhere; `--report -` prints it on standard output instead of writing it.
- Neither file is replaced without `--force` (exit code `4`), so an import never overwrites a song someone has edited.
- The diagnostics of the imported song are printed like those of `validate`. Exit code `0` means a complete song; `1` means a draft was written and its errors listed; a file that is not a MusicXML score fails with `E-SYNTAX` and writes nothing.
- `--json` prints `{ "ok", "draft", "diagnostics", "output", "report", "summary" }`, where `summary` counts parts, sections, bars, notes and supplied and preserved positions.

```
$ songstencil import lick.musicxml
wrote lick.songstencil.json
report: lick.import.report.json (4 entries)
```

## 7. Examples

Validate, then read what the renderer will see:

```bash
songstencil validate hold-the-line.songstencil.json
```

```bash
songstencil resolve hold-the-line.songstencil.json
```

The resolved listing is meant to be read by a person: one block per song bar, with the instance, the harmony and each part's bar as a music string with every inherited value shown. An excerpt of the real output (the full listing is [examples/hold-the-line/generated/hold-the-line.resolved.txt](../examples/hold-the-line/generated/hold-the-line.resolved.txt)):

```
Hold the Line (spec example) · E minor · 4/4 · 92 bpm · 10 bars

bar 8   chorus.2 bar 1   C
  vox   mf   G4:1/2 A4:1/2                                Let go /   (override 1, 2)
  lead  mf   R
  gtr   ff   {C}:1                                        strum8, C-open   (override 0)

bar 9   chorus.2 bar 2   D | Em
  vox   mf   B4:1/2 D5:1/4 R:1/4                          right now //   (override 1, 2)
  lead  mf   E5:1/4@s1f12 G5:1/4(bend=0>2)@s1f15#hook-peak E5:1/8@s1f12 D5:1/8(pull)@s1f10 B4:1/4(vib)@s2f12
  gtr   ff   {D}:1/2 {Em}:1/2                             strum8, D-open, Em-open   (override 0)
```

`resolve --json` prints the full resolved form instead ([core.md](core.md), section 6).

Export one MIDI file per part for a DAW session:

```bash
songstencil export hold-the-line.songstencil.json --to midi --split parts
```

Export only the guitar for the second chorus from an unfinished arrangement:

```bash
songstencil export sketch.songstencil.json --to midi --parts gtr --bars chorus.2
```

### Export options

| Option | Meaning | Spec |
| --- | --- | --- |
| `--to midi\|musicxml\|chart\|lyrics\|tab` | Output format | §22.1, §22.3, §22.4 |
| `--split parts` | One file per part, each with the tempo map and markers (MIDI only) | §22.1 |
| `--no-feel` | Written timing only: no swing, offset or humanize | §22.1 |
| `--parts`, `--bars` | Partial selection (section 4) | §18.5 |
| `--show-gaps` | Also list unfinished material outside the selection | §18.5 |
| `--out <dir>`, `--force`, `--report <path>` | Where outputs go | |

## 8. What the specification fixes and what is left to the CLI

Specified: the selection object and its rules (§18.5), the codes `E-SELECTION`, `E-DRAFT` and `E-CHANNELS` (§18.3), the diagnostic object (§18.6) and the conversion report's fields (§22).

The specification describes a file format, so it does not cover the command line. These are defined here and can change without a specification version:

- the exit codes;
- the output file names, the suffix order, and writing next to the source by default;
- the `--parts` and `--bars` spelling of a selection;
- the report's file name;
- the commands beyond `validate`, `resolve` and `export`.
