# Specification status audit

Audit date: 2026-12-06 · Specification: v0.1 draft, as amended the same day

This is a review of the [specification](../spec/songstencil-0.1.md) against everything else in the repository. It answers three questions: what has been implemented, what still has to be, and what was built outside the specification or differently from it.

## 1. Summary

- **No part of the specification is implemented in code.** There is no parser, validator, formatter, resolver, renderer, importer, exporter, CLI, test runner or CI. Nothing has been released.
- **What exists is the specification and four kinds of artifact built from it:** the JSON Schema, the default voicing table, 22 conformance fixtures, and the documents. Only the schema is executable, and it covers validation stage 2 of six.
- **Every expected output in `fixtures/` was derived by hand or by a throwaway script.** None has been produced or checked by a Song Stencil implementation.
- **Two handoff items cannot be done in this repository:** the MuseScore export and the Pro Tools session. Both need a person with that software.
- The decisions the handoff documents first made on their own are now in the specification (section 4.1). What still differs is listed in sections 4.2 to 4.5.

## 2. What has been implemented

| Artifact | What it covers | How it was checked |
| --- | --- | --- |
| [`spec/songstencil-0.1.schema.json`](../spec/songstencil-0.1.schema.json) | Stage 2 (§18.1): the shape of every object in §3 to §8, §10, §11.4, §12.1, §13.2, §15, §16 and §20, with unknown keys rejected and `x-` keys allowed everywhere | Both specification examples (§1.5, §23) and all 22 fixture inputs validate. An independent pass mutated the §1.5 example to confirm each rule group rejects what it should |
| [`spec/voicings-0.1.json`](../spec/voicings-0.1.json) | §17.5 default voicings: 279 shapes for six-string guitar, standard tuning | A script checked every entry for chord tones, bass note and fret span. Draft; not reviewed by a guitarist |
| [`fixtures/`](../fixtures/README.md), 22 fixtures | §9.4, §12.2, §14.2, §15.4, §16.3, §16.4, §16.8, §16.9, §17.4, §18.2, §18.3, §18.5, and the examples of §1.5 and §23 | Inputs pass the schema. Expected outputs are hand-derived and unverified |
| [`spec/cheat-sheet.md`](../spec/cheat-sheet.md), [`spec/migration.md`](../spec/migration.md) | Non-normative summaries of §9 to §15 and §3 | Compared line by line with the specification in this audit |
| `docs/` | Contracts for the core, CLI, importer, renderer and exporter; the acceptance procedure | Compared with the specification in this audit |

What the schema enforces, by section: integer-only numbers and closed objects (§3.1, §20.1); the ten top-level keys and required set (§4); fraction, meter, tempo and ramp shapes (§5); pitch, pitch class and the eleven modes (§6.1, §6.2); part fields, id rules and roles (§7); section fields, the `chords` array or object form, instance ids and `repeat` (§8); the seven expanded event types (§10.2); dynamic levels, lyric shape and tag slugs (§11.4, §12.1, §13.2); all seventeen operations and the batch object (§15); every render key (§16); custom vocabulary prefixes, `fallback` and `base` (§20.2).

## 3. What still needs to be implemented

### 3.1 By build step (§24.2)

| Step | State | What exists toward it |
| --- | --- | --- |
| 0. Conformance fixtures | Partly written, never run | 22 fixtures. No test runner |
| 1. Core library: fractions, pitches, chords, music-string parser and printer, expanded ↔ compact | Not started | Contract in [core.md](core.md) |
| 2. JSON Schema and validator with every §18 code | Schema done; validator not started | 9 of 28 error codes and 0 of 8 warning codes have a fixture (section 3.3) |
| 3. Canonical formatter and `songHash` | Not started | No `expected.canonical.json` exists |
| 4. Resolver: cascade, overrides, unrolling, resolved form | Not started | Layout in §10.4; three small `expected.resolved.json` |
| 5. Fingering resolver | Not started | Rule in §17.4, table, three fixtures |
| 6. MIDI renderer | Not started | Rules in §16 and §22.1; three one-bar fixtures with full event lists |
| 7. MusicXML importer | Not started | Rules in §22.3 and [musicxml-import.md](musicxml-import.md). No MuseScore file |
| 7a. MusicXML export, PDF, chord-and-lyric chart | Not started | Nothing beyond the specification |
| 8. Luthier and Song Deck import/export | Not started | Mapping tables in §22.5, §22.6 only |
| 9. Public release | Not started | README, support table and changelog are in place |

### 3.2 By specification section

"Schema" means the stage 2 shape check exists. Every row still needs code.

| Section | Specified behaviour still to build | Exists today |
| --- | --- | --- |
| §3 File and package | UTF-8, BOM, LF and NFC checks; `jxm` migration; package manifest, stale-export detection | Schema for the song file. No schema for `manifest.json` |
| §4 Top-level structure | Annotations, locks and provenance handling | Schema |
| §5 Timing | Exact fraction arithmetic and the 2^31 limit; bar length; tempo map and ramps; pickups; carrying tempo, meter and key across instances | Schema; `E-BAR-SUM` fixture |
| §6 Pitch, key, harmony | MIDI numbers, spelling preservation, chord-symbol parser, Roman numerals | Schema for pitch and key. Chord symbols are unchecked strings |
| §7 Parts and instruments | Instrument defaults (range, transposition, GM program), capo and tuning arithmetic, drum map | Schema |
| §8 Form | Unrolling, repeats, instance renumbering on reorder, section events | Schema; §23 fixture |
| §9 Music strings | The whole grammar: tokens, modifiers, positions, tags, voices, shorthands, dynamics marks | Nothing. Music strings are unchecked strings at stage 2 |
| §10 Expanded and resolved form | Compact ↔ expanded conversion; the resolver | Schema for expanded events; resolved layout specified |
| §11 Vocabularies | Closed-list checks (`E-VOCAB`) for modifiers and drums | Schema for dynamics only |
| §12 Lyrics | Syllable parser, sung-onset counting, readable lines | Two `E-LYRIC-COUNT` fixtures |
| §13 Addressing | Path and selector parser, tag resolution and uniqueness, range tags | Nothing beyond a schema string type |
| §14 Inheritance and overrides | The cascade; running overrides; `E-OVERRIDE` attribution | Two fixtures |
| §15 Operations | All seventeen operations, atomic batches, proposals, locks, determinism | Schema; two `E-LOCKED` fixtures. No fixture applies an operation successfully |
| §16 Render rules | Velocity, gate, articulations, patterns, voicings, swing, offset, humanize, seeded randomness, techniques, channel modes | Strum, pick, bend and channel-limit fixtures. Nothing for swing, humanize, seed, articulations, vibrato, slide, hammer, pull, palm mute, keyswitch, grace, fermata, tremolo |
| §17 Fingering | Constraints, reference profile, voicing lookup, preview and commit | Table and three fixtures. No fixture for a table lookup, a capo, `E-UNPLAYABLE`, `E-POSITION` or a commit |
| §18 Validation | Stages 1 and 3 to 6; diagnostics; drafts | Stage 2; fixtures in section 3.3 |
| §19 Canonical form | Formatter, modifier ordering, `songHash` | Nothing |
| §20 Extensions | Preservation of unknown fields, custom vocabulary with `fallback`, promotion | Schema |
| §21 Versioning | Version dispatch, `E-VERSION`, lowest-version writing, frozen fixtures per release | Nothing |
| §22 Conversions | MIDI export, MIDI import, MusicXML import and export, tab, chord chart, lyric sheet, Luthier, Song Deck, conversion report | Fixtures for one-bar MIDI output and export refusals |
| §24.3 First milestone | MuseScore → MusicXML → Song Stencil → per-part MIDI → Pro Tools | Procedure in [studio-acceptance.md](studio-acceptance.md); not run |

### 3.3 Diagnostic codes with and without a fixture

| | Codes |
| --- | --- |
| Have a fixture | `E-BAR-SUM`, `E-TIE-DANGLING`, `E-LYRIC-COUNT`, `E-OVERRIDE`, `E-REF` (as a cause), `E-LOCKED`, `E-CHANNELS`, `E-SELECTION`, `E-DRAFT` |
| No fixture | `E-PART-MISSING`, `E-PART-UNKNOWN`, `E-BAR-COUNT`, `E-PICKUP-MISSING`, `E-HAIRPIN-OPEN`, `E-GLOBAL`, `E-ARRANGEMENT-EMPTY`, `E-INSTANCE-ID`, `E-SYNTAX`, `E-FRACTION`, `E-PITCH-RANGE`, `E-VOCAB`, `E-POSITION`, `E-LEGATO-STRING`, `E-UNPLAYABLE`, `E-TAG-DUP`, `E-REPEAT-START`, `E-METER-OFFSET`, `E-VERSION`, and all eight `W-` codes |

### 3.4 Checklist, "First working studio handoff"

No box can be ticked: each needs an implementation and a reproducible example.

| Item | Documents and fixtures | Missing |
| --- | --- | --- |
| Shared TypeScript core | Contract, diagnostics specified, 10 validation and operation fixtures | The code |
| CLI | Reference with exit codes, naming, selection, report | The code |
| MusicXML import | Rules, fixture specification | The code and the MuseScore export |
| Reference guitar renderer | Voicing table, tie-break rule, six fixtures | The code; the preview and commit checks; a guitarist's review |
| MIDI export | Rules, channel-limit fixtures | The code; a fixture for the full §23 export |
| Conformance tests | All seven named cases have fixtures | A runner; the 27 codes in section 3.3 |
| Studio acceptance | Procedure and record | The session |

## 4. Outside the specification, or different from it

### 4.1 Reconciled on 2026-12-06

These were decided in the handoff documents without a basis in the specification. Each is now specified, so the documents and fixtures no longer go beyond it.

| Was only in the documents | Now in |
| --- | --- |
| Diagnostic object, its paths, one report per definition problem, ordering | §18.6 |
| Resolved-form JSON layout | §10.4 |
| Partial selection object | §18.5 |
| Codes for channel overflow, a rejected selection and a refused draft export | §18.3 (`E-CHANNELS`, `E-SELECTION`, `E-DRAFT`) |
| Strum spread anchor, how long struck strings sound, `d`/`u` strings, pick steps on unused strings | §16.4 |
| Pitch-bend range message, value formula, sampling, reset | §16.8 |
| String-to-channel order, the channel limit, no merging of strings | §16.9 |
| Voicing table format, matching by pitch class, capo handling | §17.5 |
| Marker text, track 0 name, tacet tracks, tempo and key encoding, same-tick event order, split-file rules, report contents | §22.1 |
| Conversion report fields, profile name `default-0.1` | §22 |
| Import keeps positions, never runs the resolver, saves a draft instead of repairing | §22.3 |

Two things were changed, not just added:

- **§17.4 fingering cost.** The original rule sent `A3 D4` to seventh position. The hand now starts each instance at the nut, which puts it at `s3f2`, `s2f3`.
- **Voicing table rule.** The table first required every chord tone, which excluded the usual open C7. §17.5 now lets a chord of four or more tones omit its perfect fifth.

### 4.2 Defined outside the specification on purpose

The specification is a file format. These belong to tools and tests and are not in it.

| Where | What |
| --- | --- |
| [cli.md](cli.md) | Exit codes; output file names and suffix order; `--parts` and `--bars` spelling; report file name; the commands `import`, `format`, `hash`, `apply`; `--strict`, `--show-gaps`, `--force` |
| [core.md](core.md) | Function names |
| [fixtures/README.md](../fixtures/README.md) | Fixture file names and comparison rules, including `expected.export.json` and `input.export.json` |
| [midi-export.md](midi-export.md) section 5 | The decoded MIDI event list format |
| [musicxml-import.md](musicxml-import.md) | Reading compressed `.mxl`; keeping the first 8 points of a longer bend and reporting it as `approximated` |
| [studio-acceptance.md](studio-acceptance.md) | The pass, pass-with-setup and fail outcomes |
| `spec/voicings-0.1.json` | Its id scheme (`-open`, `-e<fret>`, `-a<fret>`, `-over-`), flat spelling of roots, and which chords it covers |

### 4.3 Where the JSON Schema differs from the specification

Found by running the schema against altered copies of the §1.5 example. None is fixed yet; each needs a decision on which side is right.

Stricter than, or different from, the specification:

| Schema | Specification | Effect |
| --- | --- | --- |
| Root `required`, `arrangement` and `sections` `minItems: 1`, `global` `required`, and the pickup branch for `chords` apply always | §18.5 says a draft's completeness issues are warnings; §18.2 lists `E-GLOBAL`, `E-ARRANGEMENT-EMPTY` and `E-PICKUP-MISSING` as completeness rules | An incomplete draft fails stage 2 with a schema error, not a warning. §4's "at least one" supports the schema, so the specification is in tension with itself |
| `sectionEvent` accepts exactly one of meter, key or tempo | §8.2 does not say an event carries only one | `{ "at", "key", "tempo" }` is rejected |
| Custom modifier values are `true`, an integer, a string or an array of those | §11.3 gives the value of `x-<vendor>.<name>` as "any" | An object value is rejected |
| Fraction and pitch patterns and the instance-id shape are checked at stage 2 | §18.1 puts grammar at stage 3; §18.3 names `E-FRACTION`, `E-SYNTAX`, `E-INSTANCE-ID` | These surface as schema failures unless the validator maps them to their codes |
| `signedFraction` accepts a leading `+` | §5.1, §15.2 show unsigned and `-` forms only | `"+1/8"` is accepted |
| `sectionPosition.bar` allows 0, "the pickup bar" | §5.3 numbers section bars from 1; §13.1 addresses a pickup as `pickup` | No text allows an event at bar 0. §10.4 and §18.5 now use 0 for the pickup in tool output and selections, which fits the schema; §8.2 should say whether events may sit there |
| `patternDef` requires `kind`, `grid`, `steps`, with `kind` `strum` or `pick` | §16.4 states no required set and names a default `block` pattern | `block` cannot be written as a definition |
| `op_insert.events` accepts an expanded bar | §15.2 says "music string" | Looser; consistent with §10.1 |
| Zero is rejected for `bpm`, meter beats and groups, `pickup`, swing `unit` and `ratio`; velocity-map entries are 1–127 | Not stated | Sensible, unstated |

Looser than the specification, although a schema could check it:

| Rule | Specification | Schema |
| --- | --- | --- |
| Custom instrument names are `x-<vendor>.`-prefixed | §20.2 | Any key is accepted in `definitions.instruments` |
| A `fingering` operation's `auto`, if present, is `false` | §15.2 | Any boolean |
| A part entry needs `pickup` when the section declares one | §8.1, `E-PICKUP-MISSING` | Enforced for `chords` only |
| `base` is a standard instrument; a part's `instrument` is standard or custom | §20.2, §7.2 | Any string |
| Drum names are the closed list of §9.7 | §9.7 | Any string in `drum` and `drums` events |
| Timestamps are RFC 3339 | §4.1 | `format: date-time`, which most validators do not enforce by default |
| Keyswitch keys are technique names | §16.8 | Any key |
| `set` sets at least one value | §15.2 implies it | An empty `set` passes |

The schema has no rule for the legacy `jxm` key (§3) or for `manifest.json` (§3.2). That is consistent with migration running before stage 2 and with packages being proposed, and both are gaps to close when those features are built.

### 4.4 Companion documents

Corrected in this audit:

- Cheat sheet: section ids may not be `chords` or `lyrics` either (§8.1); the error-code table cites §18.4 as well, since it lists warnings; a chord symbol includes extensions (§6.3); a lyric `pickup` string is optional (§12.1); a replacement at an event "may" span the original duration (§14.2). The three new codes were added.
- Specification §4.2 cited §6.1 for key changes; it is §6.2.

Not changed:

- [`spec/migration.md`](../spec/migration.md) says an importer "must not drop or rewrite data beyond the renamed key" and that the `songHash` always changes after the rename. §3 says only to preserve content and to regenerate exports "whose hashes changed". Both statements are stronger than the specification.

### 4.5 Interpretations and unverified claims

Places where a fixture or document depends on a reading of the specification that an implementer could dispute.

| Where | Reading taken | Basis |
| --- | --- | --- |
| `drafts/full-export-refused`, `drafts/*/expected.diagnostics.json` | A draft's incomplete bar is reported with code `E-BAR-SUM` and severity `warning` | §18.5 "display completeness issues as warnings". The specification does not say an `E-` code may carry warning severity |
| `render/*` | A guitar part whose only positions come from a voicing renders in `per-string` mode | §16.9 "whose notes have positions", confirmed by §23.3 |
| `render/bend-against-ringing-string` | A `letring` note in the last bar ends at the end of the song | §16.8 "until its string sounds again or the instance ends" |
| `fingering/held-string` | Two notes sounding together across voices must use different strings even when the first began earlier | §17.3 rule 2 |
| §16.4 additions | The stroke rules match Luthier's MIDI export | §22.5 names Luthier as the reference. Its code was not available and was not compared |
| [musicxml-import.md](musicxml-import.md) section 2 | How MuseScore writes palm mute, let ring and vibrato | Unknown until a real export is examined. §22.3 lists a `<vibrato>` element; that name should be checked against an export too |
| [midi-export.md](midi-export.md) | A fermata becomes tempo events | §16.3 "pauses the tempo map". The exact events are not specified |

## 5. Open questions in the specification (§24.1)

| Question | State |
| --- | --- |
| Name | Settled |
| Reference voicings | Draft table and fixtures published; open until reviewed by a guitarist and run |
| Pass-specific repeats, mid-song tuning or capo changes, song-absolute editing, swing grid detail, lyric alignment across voices, production data | Open; nothing built depends on them yet |

New questions raised by this audit:

1. Should a draft be able to pass stage 2 when it lacks an arrangement, a global setting or a pickup string (section 4.3, first row)?
2. May an `E-` code be reported at warning severity in a draft, or do drafts need their own presentation rule?
3. May a section event sit in the pickup bar, and is it addressed as bar 0?
4. Should `block` be a pattern `kind`?
