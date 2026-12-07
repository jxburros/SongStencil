# Song Stencil

Song Stencil is a JSON format for writing a song once and getting every deliverable from it. One `.songstencil.json` file holds the form, harmony, notes, lyrics and performance instructions, with timing as exact fractions so a machine can prove that every bar adds up and every part covers the whole song. Tools resolve that file into what each person needs: MIDI a producer can drop into a DAW, a score and tab for players, a chord chart and lyric sheet for singers. Sections are linked rather than copied, so a fix to the chorus reaches every chorus, and every edit by a person, an app or an AI is a named operation on an addressable bar, note or tag.

> **Status: specification v0.1 draft, first implementation 0.1.0.** The [specification](spec/songstencil-0.1.md) and its [JSON Schema](spec/songstencil-0.1.schema.json) are drafts open for review. The reference library and CLI, [`songstencil` 0.1.0](packages/core/), pass every [conformance fixture](fixtures/README.md); the [support table](SUPPORT.md) says feature by feature what works. MusicXML import works ([docs/musicxml-import.md](docs/musicxml-import.md)); MIDI import is not written yet. Progress is tracked in the [repository checklist](Song-Stencil-Repo-Checklist.md).

## Four bars

Voice and strummed acoustic guitar, in G major at 84 bpm.

```json
{
  "songstencil": "0.1",
  "meta": { "title": "Morning Light" },
  "global": {
    "key": { "tonic": "G", "mode": "major" },
    "meter": { "sig": "4/4" },
    "tempo": { "bpm": 84, "unit": "1/4" }
  },
  "definitions": {
    "patterns": {
      "strum8": { "kind": "strum", "grid": "1/8", "steps": "D - D U - U D U", "spread": "1/128", "accent": [1] }
    },
    "voicings": {
      "C-open":  { "chord": "C",  "positions": ["s5f3", "s4f2", "s3f0", "s2f1", "s1f0"] },
      "D-open":  { "chord": "D",  "positions": ["s4f0", "s3f2", "s2f3", "s1f2"] },
      "Em-open": { "chord": "Em", "positions": ["s6f0", "s5f2", "s4f2", "s3f0", "s2f0", "s1f0"] },
      "G-open":  { "chord": "G",  "positions": ["s6f3", "s5f2", "s4f0", "s3f0", "s2f0", "s1f3"] }
    }
  },
  "parts": [
    { "id": "vox", "name": "Vocals", "instrument": "voice.lead", "role": "vocal-lead" },
    { "id": "gtr", "name": "Acoustic", "instrument": "guitar.acoustic", "role": "rhythm",
      "render": { "pattern": "strum8" } }
  ],
  "sections": [
    {
      "id": "verse", "name": "Verse", "bars": 4,
      "chords": ["G:1", "Em:1", "C:1", "D:1"],
      "parts": {
        "vox": { "bars": [
          "R:1/4 D4:1/4 G4:1/4 B4:1/4",
          "B4:1/2 A4:1/4 G4:1/4",
          "E4:1/4 G4:1/4 G4:1/2",
          "A4:3/4 R:1/4"
        ] },
        "gtr": { "bars": ["{G}:1", "{Em}:1", "{C}:1", "{D}:1"] }
      },
      "lyrics": { "vox": { "bars": [
        "Morn- ing light",
        "on the wall /",
        "paints it- self",
        "gold //"
      ] } }
    }
  ],
  "arrangement": [{ "id": "verse.1", "section": "verse" }]
}
```

How to read it:

- Each string in `bars` is one bar. `D4:1/4` is the D above middle C for a quarter note; `R` is a rest. Durations are fractions of a whole note, and each bar must sum to the meter (`1/4 + 1/4 + 1/4 + 1/4 = 1` in 4/4).
- `{G}:1` asks the guitar to play a G chord for a whole bar using the part's `strum8` pattern and the `G-open` voicing. The strum timing is a render rule; it is never baked into the notes.
- Lyric syllables line up one-to-one with sung notes: bar 1 has three notes after the rest and three syllables. `/` ends a line and `//` ends a stanza.

**Score and audio.** Generated from this source by `songstencil export --to musicxml` and `--to midi`, rendered by MuseScore 3.2.3 and FluidSynth ([how](examples/README.md#regenerating)):

![Score of Morning Light: four bars of melody with lyrics over strummed G, Em, C and D chords, with guitar tab](examples/first-song/generated/morning-light.png)

[Listen to the four bars (MP3, 15 s)](examples/first-song/generated/morning-light.mp3) · [PDF](examples/first-song/generated/morning-light.pdf) · [MusicXML](examples/first-song/generated/morning-light.musicxml) · [MIDI](examples/first-song/generated/morning-light.mid) · [chord chart](examples/first-song/generated/morning-light.chart.txt) · [all files](examples/first-song/)

## Install and use

Requires Node.js 20 or later. Install the `songstencil` command and library:

```bash
npm install -g songstencil
```

Until 0.1.0 is published to npm, install it from a clone of this repository instead: `npm ci && npm run build && npm install -g ./packages/core`.

Save the four bars above as `morning-light.songstencil.json` (or use [the copy in examples/](examples/first-song/morning-light.songstencil.json)).

Validate it and list every error and warning with its code and path:

```bash
songstencil validate morning-light.songstencil.json
```

Resolve it into the unrolled, override-applied, fingered form that renderers read, printed bar by bar:

```bash
songstencil resolve morning-light.songstencil.json
```

Export it:

```bash
songstencil export morning-light.songstencil.json --to midi
```

`--to` also takes `musicxml`, `chart`, `lyrics` and `tab`. Each export writes a conversion report next to the output (`morning-light.midi.report.json`) listing what was inferred, approximated or needs setup in the receiving program. Exit codes, file names and partial exports are in [docs/cli.md](docs/cli.md); library usage is in the [package README](packages/core/README.md).

More examples: the [complete §23 song](examples/hold-the-line/) with listening notes, an [edit that reaches both choruses](examples/final-chorus-edit/), and a [partial export from a draft](examples/draft-export/).

To work on the implementation itself, see [CONTRIBUTING.md](CONTRIBUTING.md): `npm ci && npm test` runs the fixtures.

## Documentation

| Document | What it is |
| --- | --- |
| [spec/songstencil-0.1.md](spec/songstencil-0.1.md) | The full v0.1 specification (draft). Normative. |
| [spec/songstencil-0.1.schema.json](spec/songstencil-0.1.schema.json) | JSON Schema for the song file |
| [spec/cheat-sheet.md](spec/cheat-sheet.md) | Compact syntax, paths and operations on a few pages |
| [spec/migration.md](spec/migration.md) | Migration notes for prototype files |
| [spec/voicings-0.1.json](spec/voicings-0.1.json) | Default guitar voicing table (draft) |
| [docs/](docs/README.md) | Studio handoff documents: core, CLI, MusicXML import, guitar renderer, MIDI export, studio acceptance |
| [fixtures/](fixtures/README.md) | Conformance fixtures: inputs and expected results |
| [packages/core/](packages/core/README.md) | The `songstencil` library and CLI: usage |
| [examples/](examples/README.md) | Example songs with every generated deliverable, and how to regenerate them |
| [docs/spec-status.md](docs/spec-status.md) | Audit: what exists, what is still to build, what differs from the specification |
| [SUPPORT.md](SUPPORT.md) | Feature-support table: parsing, validation, playback, import, export |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Setup, fixtures, proposing a language change, compatibility policy |
| [CHANGELOG.md](CHANGELOG.md) | Release notes |
| [LICENSING.md](LICENSING.md) | Terms for the code, the specification and the example music |
| [Song-Stencil-Repo-Checklist.md](Song-Stencil-Repo-Checklist.md) | What has to exist before each milestone |

## License

Code is under the [MIT License](LICENSE). The specification and the example music have their own terms; see [LICENSING.md](LICENSING.md).
