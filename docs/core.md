# Shared TypeScript core

The core is one library that every Song Stencil tool calls: the CLI, Luthier, Song Deck and the test runner. It parses, validates, formats, hashes, resolves and edits songs. Anything two tools must agree on lives here and nowhere else.

> **Status: implemented in `songstencil` 0.1.0** ([packages/core](../packages/core/README.md)). The behaviour below is what the package does. The function names in section 2 were proposals; the package exports `parseSong`, `validate`, `format`, `songHash`, `resolve`, `applyBatch`, `parsePath` and `printPath` as named, while `parseBar(text, kind, barLength)` and `printBar(events, barLength)` take the bar length explicitly and `resolve(song, { selection, fingering })` takes an options object. Section references (§n) point to the [specification](../spec/songstencil-0.1.md).

## 1. Scope and constraints

- Package `songstencil`, source in `packages/core/`, written in TypeScript, published as ES modules with type declarations.
- **Pure.** No file, network, clock or random access. Callers pass text or objects in and get objects back. This is what makes operations deterministic (§15.5).
- **No floating point in musical values.** Durations, offsets, tempos and bend points that are fractions stay exact from parse to output (§2 rule 2).
- **Nothing is fixed silently.** The core never respells a pitch, re-fingers a note, pads a bar or drops a field unless an operation asks for it.
- Renderers and converters (MIDI, MusicXML) sit on top of the core and read only the resolved form (§10.4). They are described in [midi-export.md](midi-export.md), [guitar-renderer.md](guitar-renderer.md) and [musicxml-import.md](musicxml-import.md).

## 2. Functions

Names are proposals; the behaviour is the contract.

| Function | Input | Output | Spec |
| --- | --- | --- | --- |
| `parseSong(text)` | UTF-8 text of a song file | `{ song, diagnostics }`. `song` is absent when stage 1 fails | §3.1, §18.1 |
| `parseBar(string, kind)` | One music string; `kind` is `part`, `chords` or `lyrics` | Expanded events (§10.2) or diagnostics | §9, §10.3 |
| `printBar(events)` | Expanded events | The canonical music string, or a diagnostic if the bar has gaps or overlaps | §10.3, §19.2 |
| `validate(song)` | A parsed song | Every diagnostic from stages 2 to 6 | §18 |
| `format(song)` | A parsed song | Canonical text | §19 |
| `songHash(song)` | A parsed song | Lowercase hex SHA-256 | §19.3 |
| `resolve(song, selection?)` | A song and an optional partial selection | `{ resolved, diagnostics }` | §8.4, §10.4, §18.5 |
| `applyBatch(song, batch)` | A song and a batch (§15.3) | `{ applied, song, diagnostics }` | §15 |
| `parsePath(text)` / `printPath(path)` | A path or selector | Its parts | §13 |

`parseBar` and `printBar` are inverses: `printBar(parseBar(s))` is the canonical spelling of `s`, and `parseBar(printBar(e))` equals `e`. Compact and expanded bars go through the same event model, so a file that mixes forms bar by bar (§10.1) needs no special handling.

## 3. Exact values

### Fractions

- Stored as a pair of integers, numerator and denominator, always reduced. Use `bigint` or a checked 64-bit pair.
- Readers accept unreduced input (`"2/4"`) and reduce it. Decimals, signs where none is allowed and zero denominators are `E-FRACTION` (§5.1, §18.3).
- A result whose reduced denominator exceeds 2^31 is rejected with `E-FRACTION` at the path of the event that produced it (§5.1).
- Printing always gives the canonical string: reduced, denominator omitted when 1.
- The only conversion to an integer grid is the tick rounding in MIDI export (§22.1). The core has no function that returns a fraction as a float.

### Pitches

- Stored as letter, accidental and octave, exactly as written. `F#4` and `Gb4` are different values with the same MIDI number (§6.1).
- `n` (courtesy natural) is kept as written and equals no accidental for pitch.
- The MIDI number is computed on demand: 12 × (octave + 1) + pitch class + accidental offset. `B#3` is 60 and `Cb4` is 59.
- Only `transpose`, `octave` and `invert` change spelling, and only as their `spelling` field says (§15.2).

### Unknown and extension fields

`x-` fields and fields from a newer minor version are kept in the model and written back unchanged, in canonical position (§19.1, §20.1, §21.1). The model therefore stores every object's extra keys, not only the keys the core understands.

## 4. Diagnostics

Every problem is one diagnostic object (§18.6). Validators report all of them, never only the first (§18.1).

```json
{
  "severity": "error",
  "code": "E-OVERRIDE",
  "path": "chorus.2",
  "index": 1,
  "message": "Override 1 (replace) leaves bar 2 of vox with 2 sung notes and 1 syllable.",
  "cause": { "code": "E-LYRIC-COUNT", "path": "chorus.2/lyrics/vox/bar 2" }
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `severity` | yes | `error` or `warning` |
| `code` | yes | A code from §18.2, §18.3 or §18.4 |
| `path` | yes | The narrowest path (§13.1) that names the problem. `song` when no narrower path exists |
| `message` | yes | One sentence for a person. Wording is not part of the contract |
| `index` | when it applies | Zero-based index of the override in its instance (§14.2) or of the operation in its batch (§15.3) |
| `cause` | `E-OVERRIDE` only | The underlying `code` and `path` |
| `hint` | no | A suggested fix, such as the range for `E-SELECTION` |
| `stage` | no | Validation stage 1 to 6 (§18.1) |

### Which path a diagnostic carries

"Path-specific" means a person or an AI can go straight from the diagnostic to the thing to fix.

| Problem | Path form | Example |
| --- | --- | --- |
| A bar: `E-BAR-SUM`, `E-REPEAT-START`, a grammar error in a music string | part bar | `intro/keys/bar 1` |
| A voice other than voice 1 in that bar | part bar and voice | `chorus/gtr/bar 2/v2` |
| An event: `E-TIE-DANGLING`, `E-POSITION`, `E-VOCAB` on a modifier, `E-PITCH-RANGE`, `E-UNPLAYABLE`, `W-RANGE` | event point | `intro/keys/bar 1/@1/2` |
| A lyric bar: `E-LYRIC-COUNT` | lyric bar | `verse/lyrics/vox/bar 1` |
| The harmony track | chords bar | `verse/chords/bar 2` |
| A whole part entry: `E-PART-MISSING`, `E-BAR-COUNT`, `E-PICKUP-MISSING` | section and part | `verse/gtr` |
| An override: `E-OVERRIDE` | instance id, with `index` and `cause` | `chorus.2` |
| A batch operation: `E-LOCKED`, `E-REF` | the operation's target, with `index` | `chorus/lead/bar 2` |
| A file-level problem: `E-GLOBAL`, `E-VERSION`, `E-ARRANGEMENT-EMPTY`, `E-DRAFT` | `song` | `song` |
| A part across the whole song: `E-CHANNELS` | `*/<part>` | `*/gtr3` |

Rules:

- A problem in a section definition is reported once, at the definition path. It is not repeated for each instance that inherits the same content unchanged.
- A problem that exists only in an instance after its overrides is reported as `E-OVERRIDE` against the first override that introduced it (§14.2).
- Diagnostics are returned in a fixed order: by stage, then by position in the file, so two runs give the same list.
- A string that fails stage 3 (grammar) is not checked by later stages; everything else still is.

## 5. Canonical form and hash

`format` writes the one spelling of §19: key order, two-space indentation, compact music strings, reduced fractions, canonical modifier order, defaults omitted. `%` is preserved and never introduced; consecutive whole-bar rests become `R*n`.

`songHash` is the SHA-256 of that text with `meta.created`, `meta.modified` and `provenance` removed (§19.3). Two files with the same meaning have the same hash, so the hash is how tools detect a stale export (§3.2) and how the renderer fixtures prove a preview left the source alone ([guitar-renderer.md](guitar-renderer.md), section 6).

## 6. Resolving

`resolve` walks the arrangement (§8.4): copy each section, run its overrides in order, expand repeats, apply the cascade (§14.1), number song bars and qualify tags by instance (`#hook-peak@chorus.2`). The result is the resolved form (§10.4), a tool output that is never saved as a source file.

Shape of the resolved form (§10.4):

```json
{
  "songstencil": "0.1",
  "songHash": "…",
  "partial": false,
  "bars": [
    {
      "songBar": 9, "instance": "chorus.2", "sectionBar": 2, "pass": 1,
      "meter": { "sig": "4/4" }, "key": { "tonic": "E", "mode": "minor" },
      "tempo": { "bpm": 92, "unit": "1/4" },
      "chords": [ { "at": "0", "dur": "1/2", "symbol": "D" }, { "at": "1/2", "dur": "1/2", "symbol": "Em" } ],
      "parts": {
        "vox": { "dynamics": "mf", "events": [ ] },
        "gtr": { "dynamics": "ff", "pattern": "strum8", "events": [ ] }
      }
    }
  ]
}
```

- Events are in expanded form (§10.2) with every inherited value filled in.
- A pickup bar carries `"partial": true` on the bar (§8.4).
- Fingering and voicings chosen by the resolver are added only when a caller asks for them (§17.2). Chosen positions carry `"auto": true` and a chosen voicing `"voicingAuto": true`. See [guitar-renderer.md](guitar-renderer.md).
- With a `selection`, only the selected parts and bars are present, the top-level `partial` is `true`, and the selection is validated at error severity (§18.5). The selection object is `{ "parts": [ids], "from": { "instance", "bar" }, "to": { "instance", "bar" } }` (§18.5); the CLI spelling is in [cli.md](cli.md).

## 7. Operations

`applyBatch` implements §15:

1. Copy the song.
2. Check every operation's target against `locks`. A target that overlaps a lock fails with `E-LOCKED`; a lock on a section path also covers every instance of that section (§15.4).
3. Run the operations in order. A section path edits the definition; an instance path appends an override to that instance (§13.4).
4. Validate the result. Lyric counts and bar sums are checked once, after the whole batch (§12.3).
5. If anything failed, return `applied: false`, the original song and every diagnostic with its operation `index`. Otherwise return `applied: true` and the new song.

The same engine runs instance overrides during `resolve`, so an override and an edit can never behave differently.

`applyBatch` never reads the clock. An accepted authored batch adds a provenance entry for each operation (§15.3). Callers can pass `{ modified }` to set the timestamp.

## 8. What the specification fixes and what is left to the core

The diagnostic object and its paths (§18.6), the resolved form (§10.4) and the selection object (§18.5) are specified. They were first proposed in this document and moved into the specification on 2026-12-06.

Left to the implementation: the function names in section 2, and whether fractions use `bigint` or a checked 64-bit pair.
