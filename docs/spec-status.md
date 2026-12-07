# Specification status audit

Audit date: 2026-12-06 · Specification: v0.1 draft, as amended the same day

This is a review of the [specification](../spec/songstencil-0.1.md) against everything else in the repository, updated for the first implementation, `songstencil` 0.1.0. It answers three questions: what has been implemented, what still has to be, and what was built outside the specification or differently from it.

## 1. Summary

- **`songstencil` 0.1.0 implements the specification except MIDI import.** The TypeScript library and CLI in [`packages/core`](../packages/core/README.md) parse, validate (stages 1 to 6), format, hash, resolve, finger, edit, export (MIDI, MusicXML, chord chart, lyric sheet, tab) and import MusicXML. Not implemented: MIDI import, the `shift` and `scale` operations, `.songstencil.zip` packages, and the Luthier and Song Deck adapters. [SUPPORT.md](../SUPPORT.md) is the feature-by-feature account.
- **All 69 conformance fixtures pass**, and CI runs them with the example check and a clean-install check. The expected outputs of the first 22 were derived by hand before the implementation existed, and none was changed to match it; the 13 stage 6 fixtures were written from the §18.4 rules together with the checks they test, and the 27 diagnostic fixtures that followed from §18.2 and §18.3 against the finished validator.
- **Where the specification left a detail open, the implementation's reading is in section 4.5.**
- **One handoff item cannot be done in this repository:** the Pro Tools session, which needs a person with that software. The MuseScore import fixture is a real MuseScore 3.2.3 export made with the command-line program; an export from MuseScore Studio 4 with a bend entered by hand is still wanted, because 3.2.3 does not export bends.
- The decisions the handoff documents first made on their own are now in the specification (section 4.1), and the JSON Schema and the specification agree (section 4.3). What still sits outside the specification is listed in sections 4.2, 4.4 and 4.5.

## 2. What has been implemented

| Artifact | What it covers | How it was checked |
| --- | --- | --- |
| [`spec/songstencil-0.1.schema.json`](../spec/songstencil-0.1.schema.json) | Stage 2 (§18.1): the shape of every object in §3 to §8, §10, §11.4, §12.1, §13.2, §15, §16 and §20, with unknown keys rejected and `x-` keys allowed everywhere | Both specification examples (§1.5, §23) and all 22 fixture inputs validate. An independent pass altered the §1.5 example to confirm each rule group rejects what it should; the 17 disagreements it found are reconciled (section 4.3) |
| [`spec/voicings-0.1.json`](../spec/voicings-0.1.json) | §17.5 default voicings: 279 shapes for six-string guitar, standard tuning | A script checked every entry for chord tones, bass note and fret span. Draft; not reviewed by a guitarist |
| [`fixtures/`](../fixtures/README.md), 62 fixtures | §8.2, §9.3, §9.4, §12.2, §13.3, §14.2, §15.4, §16.3, §16.4, §16.8, §16.9, §17.3, §17.4, §18.2, §18.3, §18.4, §18.5, §20.1, and the examples of §1.5 and §23 | Inputs pass the schema. Expected outputs are hand-derived; all 62 pass against 0.1.0 |
| [`packages/core`](../packages/core/README.md), `songstencil` 0.1.0 | The library and CLI: §3 to §19 and §22 export, except as listed in section 1 | The fixtures, the CLI tests and the four [examples](../examples/README.md), regenerated and compared by CI |
| [`spec/cheat-sheet.md`](../spec/cheat-sheet.md), [`spec/migration.md`](../spec/migration.md) | Non-normative summaries of §9 to §15 and §3 | Compared line by line with the specification in this audit |
| `docs/` | Contracts for the core, CLI, importer, renderer and exporter; the acceptance procedure | Compared with the specification in this audit |

What the schema enforces, by section: integer-only numbers and closed objects (§3.1, §20.1); the ten top-level keys and required set (§4); fraction, meter, tempo and ramp shapes (§5); pitch, pitch class and the eleven modes (§6.1, §6.2); part fields, id rules and roles (§7); section fields, the `chords` array or object form, instance ids and `repeat` (§8); the seven expanded event types (§10.2); dynamic levels, lyric shape and tag slugs (§11.4, §12.1, §13.2); all seventeen operations and the batch object (§15); every render key (§16); custom vocabulary prefixes, `fallback` and `base` (§20.2).

## 3. What still needs to be implemented

### 3.1 By build step (§24.2)

| Step | State | What exists toward it |
| --- | --- | --- |
| 0. Conformance fixtures | Written; all pass | 62 fixtures, run by `npm test` and CI |
| 1. Core library: fractions, pitches, chords, music-string parser and printer, expanded ↔ compact | Done | `packages/core/src` |
| 2. JSON Schema and validator with every §18 code | Done | 29 of 29 error codes and 7 of 8 warning codes have a fixture (section 3.3) |
| 3. Canonical formatter and `songHash` | Done | No `expected.canonical.json` exists; `format --check` runs on the example sources in CI |
| 4. Resolver: cascade, overrides, unrolling, resolved form | Done | Three small `expected.resolved.json` |
| 5. Fingering resolver | Done | Three fixtures; the voicing table awaits a guitarist's review |
| 6. MIDI renderer | Done | Three one-bar fixtures with full event lists; the examples' decoded events |
| 7. MusicXML importer | Done | Five fixtures in `fixtures/musicxml-import/`, one a real MuseScore 3.2.3 export ([musicxml-import.md](musicxml-import.md) section 7); export → import → export round trips of the examples and of nine transposing instruments. No MuseScore Studio 4 export with a bend |
| 7a. MusicXML export, PDF, chord-and-lyric chart | Done | [examples/](../examples/README.md): MusicXML rendered to PDF by MuseScore 3.2.3, charts, lyric sheets, tab |
| 8. Luthier and Song Deck import/export | Not started | Mapping tables in §22.5, §22.6 only |
| 9. Public release | Prepared | Examples, support table, CLI and library usage, release workflow. Not tagged or published |

### 3.2 By specification section

"Schema" means the stage 2 shape check exists. This table was written before the implementation; for each section's state in 0.1.0 see [SUPPORT.md](../SUPPORT.md), which supersedes the "still to build" column.

| Section | Specified behaviour still to build | Exists today |
| --- | --- | --- |
| §3 File and package | UTF-8, BOM, LF and NFC checks; `jxm` migration; package manifest, stale-export detection | Schema for the song file; `jxm` migration and conflict fixtures. No schema for `manifest.json` |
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
| §17 Fingering | Constraints, reference profile, voicing lookup, preview and commit | Table and three fixtures. Fixtures for `E-POSITION`, `E-LEGATO-STRING` and both kinds of `E-UNPLAYABLE` (no voicing; no fingering). No fixture for a capo or a commit |
| §18 Validation | Stages 1 and 3 to 6; diagnostics; drafts | Stage 2; fixtures in section 3.3 |
| §19 Canonical form | Formatter, modifier ordering, `songHash` | Nothing |
| §20 Extensions | Preservation of unknown fields, custom vocabulary with `fallback`, promotion | Schema |
| §21 Versioning | Version dispatch, `E-VERSION`, lowest-version writing, frozen fixtures per release | `E-VERSION` fixtures for a newer major and for conflicting markers; `jxm` migration fixture |
| §22 Conversions | MIDI export, MIDI import, MusicXML import and export, tab, chord chart, lyric sheet, Luthier, Song Deck, conversion report | Fixtures for one-bar MIDI output and export refusals |
| §24.3 First milestone | MuseScore → MusicXML → Song Stencil → per-part MIDI → Pro Tools | Procedure in [studio-acceptance.md](studio-acceptance.md); not run |

### 3.3 Diagnostic codes with and without a fixture

| | Codes |
| --- | --- |
| Have a fixture | `E-BAR-SUM`, `E-TIE-DANGLING`, `E-LYRIC-COUNT`, `E-OVERRIDE`, `E-REF` (as a cause), `E-LOCKED`, `E-CHANNELS`, `E-SELECTION`, `E-DRAFT`, `E-SCHEMA` (duplicate section events), `E-PART-MISSING`, `E-PART-UNKNOWN`, `E-BAR-COUNT`, `E-PICKUP-MISSING`, `E-HAIRPIN-OPEN`, `E-GLOBAL`, `E-ARRANGEMENT-EMPTY`, `E-INSTANCE-ID`, `E-SYNTAX`, `E-FRACTION`, `E-PITCH-RANGE`, `E-VOCAB`, `E-POSITION`, `E-LEGATO-STRING`, `E-UNPLAYABLE` (no voicing; no fingering), `E-TAG-DUP`, `E-REPEAT-START`, `E-METER-OFFSET`, `E-VERSION` (newer major; conflicting markers), `W-STRETCH`, `W-HARMONY`, `W-VOICE-OVERLAP`, `W-TUPLET`, `W-EMPTY-SELECTOR`, `W-EXT-UNKNOWN`, `W-RANGE` |
| No fixture | `W-STALE-EXPORT`, which needs package (`.songstencil.zip`) support |

### 3.4 Checklist, "First working studio handoff"

| Item | State in 0.1.0 | Missing |
| --- | --- | --- |
| Shared TypeScript core | Implemented | Package support, and with it `W-STALE-EXPORT` (section 3.3) |
| CLI | Implemented, documented in [cli.md](cli.md) | Nothing |
| MusicXML import | Implemented, with a real MuseScore 3.2.3 export and four hand-written fixtures | A MuseScore Studio 4 export with a bend entered by hand |
| Reference guitar renderer | Implemented; voicing table, tie-break rule, six fixtures pass | A dedicated preview-and-commit fixture; a guitarist's review |
| MIDI export | Implemented, with split files and reports | A fixture for the full §23 export (the example's decoded events are compared by CI instead) |
| Conformance tests | All seven named cases have passing fixtures; every §18 code but one has a fixture | `W-STALE-EXPORT` (section 3.3) |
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
| [musicxml-import.md](musicxml-import.md) | Reading compressed `.mxl`; keeping the first 8 points of a longer bend and reporting it as `approximated`; how sections are cut and named; which verse of lyrics each pass takes; reading `<slur>` on one string as a hammer-on or pull-off |
| [studio-acceptance.md](studio-acceptance.md) | The pass, pass-with-setup and fail outcomes |
| `spec/voicings-0.1.json` | Its id scheme (`-open`, `-e<fret>`, `-a<fret>`, `-over-`), flat spelling of roots, and which chords it covers |

### 4.3 JSON Schema and specification, reconciled

An independent pass ran the schema against altered copies of the §1.5 example and found 17 places where the two disagreed. All are now reconciled. Each change was re-tested with an accepting and a rejecting example, and both specification examples, the README example and all 22 fixture inputs still validate.

The specification was changed where the schema's reading was the better one:

| Was | Now |
| --- | --- |
| A draft's completeness issues were "warnings" (§18.5), yet the schema rejects a draft with no arrangement or `global` | §18.5: a draft must pass stages 1 to 4. Seven stage 5 codes are relaxed to warning severity and keep their codes; `E-GLOBAL`, `E-ARRANGEMENT-EMPTY`, `E-INSTANCE-ID`, `E-PART-UNKNOWN` and the form of `chords` stay errors |
| Grammar was "stage 3", yet the schema checks fractions, pitches and instance ids | §18.1: a stage 2 failure that has its own code is reported under that code. New code `E-SCHEMA` for the rest |
| §8.2 did not say an event carries one change | §8.2: exactly one of `meter`, `key`, `tempo` per event |
| No text allowed an event in the pickup | §5.3, §8.2: the pickup is section bar 0 in position objects |
| A custom modifier's value was "any" (§11.3) | §11.3: flag, integer, string, or a list of integers and strings, because it must be writable in a music string |
| Zero values were not mentioned | §5.2, §5.4, §5.5, §16.2, §16.6: beats and groups ≥ 1; bpm, unit, pickup, swing unit and ratio > 0; velocities 1–127 |
| Pattern definitions had no required fields, and `block` looked like a pattern kind | §16.4: `kind`, `grid`, `steps` required; `strum4` and `block` are built-in ids that a file must not define |
| `insert` took a "music string" | §15.2: music string or expanded bar |
| `set` took "any of" its fields | §15.2: at least one |
| The `jxm` key had no place in validation | §18.1: migration runs before stage 2 |

The schema was changed where the specification was already clear:

| Rule | Schema change |
| --- | --- |
| Signed fractions use `-` only (§5.1) | A leading `+` is rejected |
| A missing `pickup` string is a completeness issue (§18.2) | The object form of `chords` no longer requires `pickup`, matching part entries. The array form is still rejected when the section declares a pickup |
| Custom instrument names are `x-<vendor>.<name>` (§20.2) | Other keys in `definitions.instruments` are rejected |
| `fingering` writes fixed positions (§15.2) | `auto: true` is rejected in that operation |
| Instruments are the §7.2 list or a custom name (§7.1, §20.2) | `part.instrument` and a custom instrument's `base` are checked |
| Drum names are the §9.7 list | Checked in `drum` and `drumset` events |
| Timestamps are RFC 3339 (§4.1) | A pattern checks the shape, since most validators do not assert `format` |
| Keyswitch keys are technique names (§16.8) | `pm`, `dead`, `harm` or a custom technique name |
| `set` sets at least one value (§15.2) | An empty `set` is rejected |
| `strum4` and `block` are built in (§16.4) | They cannot be keys of `definitions.patterns` |

Not in the schema, by design: `manifest.json` (§3.2). Packages are still proposed, and the manifest gets its own schema when they are built.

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
| `render/*` | A guitar part whose only positions come from a voicing renders in `per-string` mode | §16.9 "whose notes have positions", confirmed by §23.3 |
| `render/bend-against-ringing-string` | A `letring` note in the last bar ends at the end of the song | §16.8 "until its string sounds again or the instance ends" |
| `fingering/held-string` | Two notes sounding together across voices must use different strings even when the first began earlier | §17.3 rule 2 |
| §16.4 additions | The stroke rules match Luthier's MIDI export | §22.5 names Luthier as the reference. Its code was not available and was not compared |
| [musicxml-import.md](musicxml-import.md) section 3 | Palm mute and let ring are read from words (P.M., let ring) with dashes; vibrato from `<wavy-line>`, `<vibrato>` or "vib." | MuseScore 3.2.3 writes a TAB duplicate staff and slurs, not `<pull-off>`, and no bends; how other programs write these was not examined. `<vibrato>` is not a MusicXML 4.0 element, so the importer also reads the wavy line |
| [midi-export.md](midi-export.md) | A fermata becomes tempo events | §16.3 "pauses the tempo map". The exact events are not specified. **0.1.0 differs:** it lengthens the note but writes no tempo events, and the MIDI report says so |
| 0.1.0 renderer | The built-in `strum4` has no spread; `arp` spreads notes 1/128 apart | §16.4 gives no spread for `strum4`; §11.1 none for `arp` |
| 0.1.0 renderer | A ramp's 1/16 steps each carry the tempo reached at the next step, so the last step lands on the target | §22.1 "one tempo event per 1/16 note" |
| 0.1.0 renderer | A guitar part renders in `per-string` mode when it has positions or chord-symbol events | §16.9, §23.3 |
| `validation/meter-offset` | A meter event off the barline is reported once and changes no bar length, so the bars are checked against the meter already in effect | §8.2 makes it an error but says nothing of its effect; reporting `E-BAR-SUM` in every part as well would point away from the cause |
| `fingering/unvoiced-chord-symbol` | A chord symbol with no file or default-table voicing is `E-UNPLAYABLE`, raised at export, not by validation | §17.3, §16.5. Validation does not resolve voicings, so the song itself has no diagnostics |
| `validation/pitch-range`, `validation/vocab` | Both are reported at the event's path, not the bar's | §18.6: the narrowest path that names the problem |
| 0.1.0 MusicXML export | Octave-up instruments use an 8vb clef at sounding pitch instead of `<transpose>`; vibrato is the text technique "vib."; slides are omitted and reported | §2 rule 3 and §22.3 leave the notation choice open. MuseScore 3.2.3 misreads a part-wide octave `<transpose>` on TAB staves and rejects a one-note wavy line |
| 0.1.0 validator, §8.2 | Two section events of one kind at one position are reported as `E-SCHEMA` at the section | §8.2 calls it an error but §18.3 names no code; `E-SCHEMA` is the code for a rule with no more specific one |
| 0.1.0 validator, `W-STRETCH` | Checks the fixed (non-`?`) positions sounding together at each onset within a bar, across voices, against §17.3 rule 3. Voicing definitions and ties into the next bar are not checked | §18.4 "a fixed fingering wider than the span limit" |
| 0.1.0 validator, `W-HARMONY` | Compares a chord-symbol event with the harmony chord sounding at its onset, by root, quality and bass pitch class (`F#m` matches `Gbm`); a later harmony change under the same event is not compared | §18.4, §17.5 matching rule |
| 0.1.0 validator, `W-VOICE-OVERLAP` | Two notes or chords in different voices of one part whose sounding times overlap within a bar and share a MIDI pitch; reported at the later one | §18.4 |
| 0.1.0 validator, `W-TUPLET` | A maximal run of consecutive events in a voice whose durations are not powers of two must add up to a power-of-two length; reported at the run's first event | §18.4 "does not complete a beat", read as "cannot be bracketed as a whole tuplet group" so it does not depend on the meter's beat |
| 0.1.0 validator, `W-EMPTY-SELECTOR` | Annotation and lock targets are the reads in a song file; a selector target is matched against the resolved song, only when stages 1 to 5 found no error | §13.3 |
| 0.1.0 validator, `W-EXT-UNKNOWN` | Every `x-<vendor>` field warns, since this reader uses none; custom vocabulary names (`x-<vendor>.<name>`) are not fields and do not warn | §18.4, §20.1 |
| 0.1.0 chart and lyric sheet | Lyrics are read per instance after overrides, outside the §10.4 resolved layout | §10.4 does not place lyrics in the resolved form |

## 5. Open questions in the specification (§24.1)

| Question | State |
| --- | --- |
| Name | Settled |
| Reference voicings | Draft table and fixtures published; open until reviewed by a guitarist and run |
| Pass-specific repeats, mid-song tuning or capo changes, song-absolute editing, swing grid detail, lyric alignment across voices, production data | Open; nothing built depends on them yet |

The four questions this audit first raised (drafts and stage 2, `E-` codes at warning severity, events in the pickup, `block` as a pattern kind) are settled in section 4.3.
