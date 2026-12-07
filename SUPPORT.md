# Feature support

This table records what each Song Stencil feature supports today, split into parsing, validation, playback, import and export, so readers can tell what is specified from what is implemented. Rows follow the v0.1 scope in [`spec/songstencil-0.1.md`](spec/songstencil-0.1.md); "§n" in a cell refers to a section of that spec.

Last updated: 2026-12-06 · Spec: v0.1 draft · Implementation: songstencil 0.1.0

The implementation is `songstencil` 0.1.0, the TypeScript reference library and CLI in [`packages/core`](packages/core/) (`validate`, `resolve`, `export`, `import`, `format`, `hash`, `apply`). CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) builds it, runs `node --test` on [`packages/core/test`](packages/core/test/) (every fixture under `fixtures/` plus the CLI test) and runs `npm run examples:check`, which regenerates the four examples and compares every deterministic output byte for byte, including decoded MIDI event lists.

Terms used in the notes:

- An **example** is a directory under [`examples/`](examples/README.md): `first-song`, `hold-the-line`, `final-chorus-edit` or `draft-export`.
- The **CLI test** is [`packages/core/test/cli.test.mjs`](packages/core/test/cli.test.mjs).
- **Untested**: no fixture, test or example input uses the feature, so the code exists but CI never runs it.
- **Untriggered**: the check runs on every fixture and example, but no test makes it report its code.

## Legend

| Status | Meaning |
| --- | --- |
| `supported` | Implemented and linked to a passing fixture under `fixtures/` that CI checks |
| `implemented` | Implemented in songstencil 0.1.0 and exercised by the tests or by an example that CI regenerates (named in the notes), but no conformance fixture yet |
| `partial` | Only part of the feature is implemented, or it is implemented but untested; the notes state the gap and link a fixture or example where one exists |
| `not started` | Specified in v0.1; no implementation |
| `proposed` | Not yet part of the settled spec (open question, exclusion, or later work) |
| `n/a` | The column does not apply to this feature |

Rule: a cell may say `supported` only when it links to a passing fixture under `fixtures/` and CI checks that claim. All 69 fixtures listed in [`fixtures/README.md`](fixtures/README.md) section 3 run in CI, and all pass: the 64 with an input song through `packages/core/test/fixtures.test.mjs`, the five MusicXML import fixtures through `packages/core/test/import.test.mjs`. Where a fixture checks the core of a row and an example covers the rest, the cell says `supported` and the notes name the example. A Validation cell says `implemented` when its check runs in CI but is untriggered.

## Columns

- **Parsing**: reads the syntax into the model, in both compact and expanded form. The expanded form is tracked in its own row; other Parsing cells refer to the compact form.
- **Validation**: the §18 rules for the feature are enforced with the right codes.
- **Playback**: the feature is resolved and rendered to MIDI events per §16 and §22.1.
- **Import**: reads the feature from MusicXML (§22.3) or MIDI (§22.2).
- **Export**: writes the feature to MusicXML, tab, chord chart, lyric sheet or MIDI file (§22).

Import and Export cover several formats. The importer reads MusicXML ([docs/musicxml-import.md](docs/musicxml-import.md)); MIDI import is not started, so an Import cell names MusicXML. Import cells say `implemented`: the fixtures in [`fixtures/musicxml-import/`](fixtures/musicxml-import/), checked by [`packages/core/test/import.test.mjs`](packages/core/test/import.test.mjs), each cover a whole score rather than one feature, so no Import cell claims `supported` yet. Export formats are MIDI, MusicXML, chart (ChordPro-style chord chart), lyrics (lyric sheet) and tab (ASCII tab); an Export cell lists per-format status where formats differ (for example `MIDI: supported; MusicXML: implemented`) and holds one status where they agree.

## Support table

### File and structure

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Song file encoding (UTF-8, no BOM, LF, NFC, RFC 8259, integers only) | §3.1 | partial | partial | n/a | n/a | n/a | Invalid JSON gives `E-SYNTAX`; a BOM is reported as a warning; no LF or NFC check; core integers enforced by the schema; untested. `x-` values may be any JSON number |
| Top-level keys and required set | §4 | supported | implemented | n/a | n/a | n/a | [`core/hold-the-line`](fixtures/core/hold-the-line/). Schema (ajv); `E-GLOBAL` [`validation/global-missing`](fixtures/validation/global-missing/), `E-ARRANGEMENT-EMPTY` [`validation/arrangement-empty`](fixtures/validation/arrangement-empty/). Formatter writes the ten keys in fixed order |
| `meta` (title, credits, seed, draft flag, timestamps) | §4.1 | supported | implemented | n/a | n/a | n/a | [`core/hold-the-line`](fixtures/core/hold-the-line/), [`drafts/selection-valid`](fixtures/drafts/selection-valid/). Timestamps excluded from songHash |
| `global` (key, meter, tempo, dynamics) | §4.2 | supported | implemented | supported | n/a | n/a | [`render/strum-em`](fixtures/render/strum-em/) (tempo, meter and key in track 0). `E-GLOBAL`: [`validation/global-missing`](fixtures/validation/global-missing/); global `dynamics` untested |
| `definitions` (patterns, voicings, techniques, instruments, range tags) | §4, §20.2 | partial | implemented | partial | n/a | n/a | Patterns and voicings: [`render/strum-em`](fixtures/render/strum-em/), [`render/pick-travis-g`](fixtures/render/pick-travis-g/). Custom articulations, techniques, instruments and range tags untested; `fallback` / `base` required by the schema |
| `annotations` (intent, performance, production, note) | §4.3 | supported | implemented | n/a | not started | lyrics: partial; MusicXML, chart: not started | [`core/hold-the-line`](fixtures/core/hold-the-line/). Target `E-REF` untriggered. Never affect rendering; `note` shown in lyric sheet (untested) |
| `locks` | §4.3, §15.4 | supported | implemented | n/a | n/a | n/a | [`operations/locked-edit-definition`](fixtures/operations/locked-edit-definition/). Target `E-REF` untriggered. Enforcement is under Operations |
| `provenance` | §4.3 | partial | partial | n/a | MusicXML: implemented | n/a | Schema and formatter only; untested. `author` may be `human`, `ai:...` or `import:<format>`; Import column: `import:midi` entries (see Proposed) |
| `x-` extension preservation | §20.1 | partial | supported | n/a | not started | not started | [`validation/extension-field`](fixtures/validation/extension-field/): `W-EXT-UNKNOWN` for every `x-<vendor>` field (this reader uses none) and for a newer minor version. Formatter keeps `x-` keys (untested); `x-musicxml` neither read nor written. Part, section, tag, pattern and voicing ids must not start with `x-` |
| Version marker, `E-VERSION`, unknown-field survival | §21.1 | supported | implemented | n/a | n/a | n/a | [`core/three-notes`](fixtures/core/three-notes/). `E-VERSION` for a newer major ([`validation/version-newer-major`](fixtures/validation/version-newer-major/)) and for conflicting old and new markers ([`validation/version-marker-conflict`](fixtures/validation/version-marker-conflict/), reported once); unknown fields survive formatting (untested) |
| Prototype `jxm` / `jxmPackage` migration | §3 | partial | partial | n/a | not started | n/a | `jxm` mapped to `songstencil` on read ([`validation/version-jxm-migrated`](fixtures/validation/version-jxm-migrated/)); `E-VERSION` for different values ([`validation/version-marker-conflict`](fixtures/validation/version-marker-conflict/)); equal values read the new one (untested). `jxmPackage` not handled (no packages). Source changes only with `format --write` |
| Package (`.songstencil.zip`, manifest, `exports/` hash) | §3.2 | proposed | proposed | n/a | n/a | proposed | Not implemented. Tracked individually; see Proposed table |
| Draft flag and full-song export refusal | §3.3, §18.5 | supported | supported | n/a | n/a | MIDI: supported; other formats: implemented | [`drafts/full-export-refused`](fixtures/drafts/full-export-refused/) (`E-DRAFT`), [`drafts/selection-valid`](fixtures/drafts/selection-valid/) (completeness codes as warnings). The refusal comes before any format (draft-export example) |
| Partial selection (named parts and instance bars) | §18.5 | supported | supported | implemented | n/a | MIDI: supported; MusicXML, chart: implemented; lyrics, tab: partial | [`drafts/selection-valid`](fixtures/drafts/selection-valid/), [`drafts/selection-cuts-tie`](fixtures/drafts/selection-cuts-tie/) (`E-SELECTION`), [`drafts/selection-invalid-bar`](fixtures/drafts/selection-invalid-bar/). CLI `--parts` / `--bars` (CLI test); partial MIDI compared in the draft-export and final-chorus-edit examples; lyrics and tab selections untested; report `partial: true` |

### Timing

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Exact fractions (reduce, reject decimals, 2^31 limit) | §5.1 | supported | implemented | n/a | n/a | n/a | [`core/three-notes`](fixtures/core/three-notes/). `E-FRACTION`: [`validation/fraction`](fixtures/validation/fraction/); the 2^31 limit untriggered |
| Meter and bar length | §5.2 | supported | implemented | supported | MusicXML: implemented | MIDI: supported; MusicXML: implemented | [`render/strum-em`](fixtures/render/strum-em/) (4/4 time signature). Only 4/4 appears in tests |
| Meter groups | §5.2 | partial | partial | not started | MusicXML: partial | not started | Accepted by the schema and kept by the formatter (untested); not used for beaming, accents or swing |
| Positions, offsets, song bar numbering | §5.3 | supported | implemented | supported | n/a | n/a | [`render/strum-em`](fixtures/render/strum-em/). Song bars computed, never stored; numbering shown by `resolve` (CLI test) |
| Tempo (integer or fraction bpm, beat unit) | §5.4 | supported | implemented | supported | MusicXML: implemented | MIDI: supported; MusicXML: implemented | [`render/strum-em`](fixtures/render/strum-em/) (92 bpm, 652174 µs per quarter). Fraction bpm and units other than 1/4 untested |
| Tempo ramps (linear) | §5.4 | supported | implemented | implemented | MusicXML: partial | MIDI: implemented; MusicXML: partial | [`core/hold-the-line`](fixtures/core/hold-the-line/). MIDI: one tempo event per 1/16 note (§22.1), reported, in the hold-the-line example. MusicXML writes "rit." or "accel." and the final tempo; the gradual change itself is not notated |
| Carry tempo, meter, key across instances | §5.4 | partial | partial | partial | n/a | n/a | Implemented; untested: no test changes meter, key or tempo before a later instance |
| Pickups (anacrusis) | §5.5 | partial | partial | partial | MusicXML: implemented | partial | `E-PICKUP-MISSING`; short bar with own time signature (MIDI), implicit measure (MusicXML); untested |
| Mid-section events (meter, key, tempo) | §8.2 | supported | partial | partial | MusicXML: implemented | partial | [`core/hold-the-line`](fixtures/core/hold-the-line/) (tempo event). `E-METER-OFFSET`: [`validation/meter-offset`](fixtures/validation/meter-offset/), and a meter change off the barline does not change bar lengths; two events of one kind at one position are an error, reported as `E-SCHEMA` because §18.3 names no code ([`validation/duplicate-section-event`](fixtures/validation/duplicate-section-event/), twin [`validation/section-events-distinct`](fixtures/validation/section-events-distinct/)). Tempo events play and export in the hold-the-line example; meter and key changes untested |
| Written timing vs feel separation | §5.6 | n/a | n/a | partial | n/a | n/a | `--no-feel` / `feel: false` skips swing, offset and humanize; untested. See Render rules |

### Pitch and harmony

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pitch spelling and MIDI number mapping | §6.1 | supported | implemented | supported | MusicXML: implemented | MIDI: supported; MusicXML: implemented | [`core/three-notes`](fixtures/core/three-notes/), [`render/bend-against-ringing-string`](fixtures/render/bend-against-ringing-string/). Spelling preserved (MusicXML `<step>` / `<alter>`); `B#3` = 60 |
| Pitch range (MIDI 0-127) | §6.1 | supported | supported | n/a | n/a | n/a | [`core/three-notes`](fixtures/core/three-notes/). `E-PITCH-RANGE`: [`validation/pitch-range`](fixtures/validation/pitch-range/) |
| Keys and modes (incl. `none`) | §6.2 | supported | implemented | n/a | MusicXML: implemented | MIDI: supported; MusicXML: implemented | [`render/strum-em`](fixtures/render/strum-em/) (MIDI key signature). MusicXML `<key>`; `none` and modes other than major and minor untested |
| Chord symbols (qualities, extensions, alterations, slash bass, `N.C.`) | §6.3 | supported | implemented | supported | MusicXML: implemented | MusicXML, chart: implemented | [`render/strum-em`](fixtures/render/strum-em/), [`fingering/equal-cost-tie`](fixtures/fingering/equal-cost-tie/) (`N.C.`). MusicXML `<harmony>`; extensions only in `kind text` (no `<degree>`) |
| Harmony track (`chords` per section) | §6.4, §8.1, §9.6 | supported | supported | n/a | MusicXML: implemented | MusicXML, chart: implemented | [`core/hold-the-line`](fixtures/core/hold-the-line/). Bar sums and counts checked; `W-HARMONY` at a chord-symbol event's onset, by pitch class ([`validation/harmony-mismatch`](fixtures/validation/harmony-mismatch/), twin [`validation/harmony-enharmonic`](fixtures/validation/harmony-enharmonic/)); `{ pickup, bars }` form untested |
| Computed Roman numerals | §6.5 | n/a | n/a | n/a | n/a | implemented | Chart only: `{comment}` line per instance (first-song and hold-the-line examples) |

### Parts and instruments

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Part object (id rules, name, role, range) | §7.1 | supported | implemented | n/a | MusicXML: implemented | MIDI: supported; MusicXML: implemented | [`render/strum-em`](fixtures/render/strum-em/) (track name). `W-RANGE`: [`validation/range`](fixtures/validation/range/); part order is score order; id must not start with `x-` or be `chords` / `lyrics` |
| Standard instruments and GM program mapping | §7.2 | supported | implemented | supported | MusicXML: implemented | MIDI: supported; MusicXML: implemented | [`render/strum-em`](fixtures/render/strum-em/) (program 25), [`render/bend-against-ringing-string`](fixtures/render/bend-against-ringing-string/) (27). About 100 instruments in eleven families, listed in §7.2 from `vocab.ts` by `scripts/sync-vocab.mjs`, each with range, written transposition, clef, strings and program. `W-POLYPHONY` for chords on a one-note instrument: [`validation/polyphony-single-line`](fixtures/validation/polyphony-single-line/). Import picks the instrument from the sound id, name, tuning or program (reported). `E-VOCAB` for an unknown instrument untriggered; voice parts get placeholder program 52, reported |
| Written transposition (guitar/bass octave) | §2, §7.2, §22.3 | n/a | n/a | n/a | MusicXML: implemented | MusicXML: partial | Export writes written pitch with `<transpose>` for transposing instruments (clarinet, saxophones, horn, trumpet, glockenspiel), and sounding pitch under an 8vb clef for instruments written an octave above where they sound (guitar, bass). Import reads both. Round trip of nine instruments in `import.test.mjs` |
| Strings, tuning, capo, fret count | §7.3 | partial | implemented | partial | MusicXML: implemented | MusicXML, tab: partial | Standard tuning without capo: [`render/pick-travis-g`](fixtures/render/pick-travis-g/) and the fingering fixtures. A part's own `strings` (tuning, capo, frets) untested. Fret numbers relative to capo; string 1 highest |
| Drum parts and drum names (GM map) | §7.4, §9.7 | partial | partial | partial | MusicXML: implemented | MusicXML: partial | Channel 10, GM notes, custom kit remap via the `drums` field of a custom instrument, MusicXML unpitched notes; untested |
| Custom instruments | §20.2 | partial | partial | partial | n/a | n/a | `base`, `strings`, `range`, `program` (0-127), `lyrics`, `drums` read; untested. Custom technique `render` is vendor-defined |

### Form

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Section object and required fields | §8.1 | supported | implemented | supported | MusicXML: implemented | MIDI: supported; MusicXML, chart, lyrics: implemented | [`core/hold-the-line`](fixtures/core/hold-the-line/); MIDI marker in [`render/strum-em`](fixtures/render/strum-em/). Names become rehearsal marks and chart headings; section id not `song` or `x-`-prefixed |
| Section completeness (`E-PART-MISSING`, `E-PART-UNKNOWN`, `E-BAR-COUNT`) | §8.1, §18.2 | n/a | supported | n/a | n/a | n/a | [`validation/part-missing`](fixtures/validation/part-missing/), [`validation/part-unknown`](fixtures/validation/part-unknown/), [`validation/bar-count`](fixtures/validation/bar-count/). Checked on definitions and on instances after overrides; the instance checks are untested |
| Tacet parts | §8.1 | supported | implemented | implemented | not started | implemented | [`core/hold-the-line`](fixtures/core/hold-the-line/). Whole-bar rests in the hold-the-line example (MIDI, MusicXML, tab) |
| Instances and ids (`E-INSTANCE-ID`) | §8.3 | supported | implemented | implemented | MusicXML: implemented | implemented | [`core/hold-the-line`](fixtures/core/hold-the-line/). `E-INSTANCE-ID`: [`validation/instance-id`](fixtures/validation/instance-id/); six instances played and exported in the hold-the-line example. No reorder tool |
| Instance `repeat` | §8.3 | partial | partial | partial | MusicXML: implemented | partial | Resolver plays each pass; exporters write every pass (no repeat signs); untested |
| Instance overrides | §8.3, §14.2 | supported | supported | implemented | n/a | n/a | [`overrides/dangling-target`](fixtures/overrides/dangling-target/), [`overrides/lyric-count`](fixtures/overrides/lyric-count/): `E-OVERRIDE` with zero-based index and cause. Played in the hold-the-line example (chorus 2). Stale anchors not reported |
| Inheritance cascade | §14.1, §14.3 | n/a | n/a | implemented | n/a | n/a | Part `render`, section `defaults`, then overrides; hold-the-line example (section dynamics, chorus 2 `set`). Precedence example is a candidate fixture |
| Unrolling to resolved song | §8.4 | n/a | n/a | implemented | MusicXML: implemented | implemented | `resolve` listing (CLI test, examples' `.resolved.txt`); every export is unrolled |
| Resolved form output | §10.4 | not started | n/a | supported | n/a | n/a | [`fingering/minimal-movement`](fixtures/fingering/minimal-movement/) and the other fingering fixtures compare `expected.resolved.json`. `resolve --json` / `--out`; no reader for resolved JSON (never a source file) |

### Music strings

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Token shape (body, duration, mods, position, tag) | §9.1 | supported | implemented | supported | not started | implemented | [`core/hold-the-line`](fixtures/core/hold-the-line/). `E-SYNTAX`: [`validation/syntax`](fixtures/validation/syntax/) |
| Notes | §9.2 | supported | implemented | supported | MusicXML: implemented | MIDI: supported; MusicXML, tab: implemented | [`core/three-notes`](fixtures/core/three-notes/), [`render/bend-against-ringing-string`](fixtures/render/bend-against-ringing-string/) |
| Chord sets (simultaneous notes) | §9.2 | supported | implemented | implemented | MusicXML: implemented | implemented | [`fingering/equal-cost-tie`](fixtures/fingering/equal-cost-tie/), [`drafts/selection-valid`](fixtures/drafts/selection-valid/). Played and exported in the draft-export example. Pitches low to high |
| Rests and whole-bar rest | §9.2 | supported | implemented | supported | MusicXML: implemented | implemented | [`render/bend-against-ringing-string`](fixtures/render/bend-against-ringing-string/) (`R:1/4`), [`core/hold-the-line`](fixtures/core/hold-the-line/) (`R`) |
| Chord-symbol events | §9.2 | supported | implemented | supported | not started | MIDI: supported; MusicXML, tab: implemented | [`render/strum-em`](fixtures/render/strum-em/), [`render/pick-travis-g`](fixtures/render/pick-travis-g/). Resolved to fingered notes; MusicXML and tab show the held voicing (reported). Keyboard block voicing untested |
| Explicit durations and bar-sum rule | §9.3 | supported | partial | supported | MusicXML: implemented | implemented | [`validation/bar-sum-incomplete`](fixtures/validation/bar-sum-incomplete/) (`E-BAR-SUM`). Tuplets via fractions: MusicXML `<time-modification>` untested; `W-TUPLET` when a run of non-power-of-two durations does not add up to a power-of-two length ([`validation/tuplet-incomplete`](fixtures/validation/tuplet-incomplete/), twin [`validation/tuplet-complete`](fixtures/validation/tuplet-complete/)) |
| Grace notes | §9.3, §16.3 | partial | partial | partial | MusicXML: implemented | partial | Excluded from bar sum; `grace` default 1/32, taken from the next note; MusicXML `<grace>`; untested |
| Ties | §9.4 | supported | supported | partial | MusicXML: implemented | partial | [`validation/tie-across-bar`](fixtures/validation/tie-across-bar/), [`validation/tie-dangling`](fixtures/validation/tie-dangling/) (`E-TIE-DANGLING`). Tied notes merge into one MIDI note and MusicXML writes `<tie>`, but no fixture or example compares that output |
| Voices (`//`) | §9.4 | supported | supported | supported | MusicXML: implemented | partial | [`render/bend-against-ringing-string`](fixtures/render/bend-against-ringing-string/), [`fingering/held-string`](fixtures/fingering/held-string/). `W-VOICE-OVERLAP` ([`validation/voice-overlap`](fixtures/validation/voice-overlap/), twin [`validation/voice-no-overlap`](fixtures/validation/voice-no-overlap/)); MusicXML voices untested |
| Drum hits and drum sets | §9.2, §9.7 | partial | partial | partial | MusicXML: implemented | partial | Untested; see Drum parts |
| `R` / `R*n` bar shorthands | §9.8 | partial | partial | partial | not started | partial | `R` throughout [`core/hold-the-line`](fixtures/core/hold-the-line/); `R*n` (counts as n bars) and formatter folding untested |
| `%` / `%*n` repeat-bar shorthands | §9.8 | partial | partial | partial | not started | partial | `E-REPEAT-START` (a pickup is not a previous bar); tags not copied; untested |
| Dynamics marks `!pp` ... `!fff`, `!sfz` | §9.9 | partial | partial | partial | MusicXML: implemented | partial | Zero-length tokens; velocity map, `sfz` on the next event, MusicXML `<dynamics>`; untested. Section `defaults.dynamics` play but are not written to MusicXML |
| Hairpins `!cresc` / `!dim` | §9.9 | partial | partial | partial | MusicXML: implemented | partial | Velocity interpolated; `E-HAIRPIN-OPEN`: [`validation/hairpin-open`](fixtures/validation/hairpin-open/); MusicXML wedge stops at the next dynamic mark or the song end; untested |
| Modifier list syntax and value types | §9.5 | supported | implemented | supported | not started | implemented | [`core/hold-the-line`](fixtures/core/hold-the-line/) (flags, point list `bend=0>2`, two modifiers), [`render/bend-against-ringing-string`](fixtures/render/bend-against-ringing-string/). Closed vocabulary; `E-VOCAB`: [`validation/vocab`](fixtures/validation/vocab/) |
| Position syntax `@s<n>f<n>` and `?` | §9.1, §10.3 | partial | implemented | supported | MusicXML: implemented | MusicXML, tab: implemented | `@s<n>f<n>`: [`render/pick-travis-g`](fixtures/render/pick-travis-g/), [`render/bend-against-ringing-string`](fixtures/render/bend-against-ringing-string/); `?` untested. See Fingering |
| Tag syntax `#slug` | §9.1, §13.2 | supported | implemented | n/a | n/a | n/a | [`core/hold-the-line`](fixtures/core/hold-the-line/) (`#hook-peak`). See Addressing |
| Expanded form (event objects) | §10.2 | partial | partial | partial | not started | partial | Read and checked for gaps and overlaps (`E-BAR-SUM`); untested. Chords use `positions` (null allowed per note); chord-symbol events carry no positions in source |
| Lossless compact to expanded and back | §10.3 | partial | partial | n/a | n/a | n/a | Formatter prints compact strings from events; no command writes the expanded form; no round-trip fixtures |

### Articulations

All of these are read, validated, rendered and (where noted) written to MusicXML, but no fixture, test or example uses them.

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `stac` | §11.1 | partial | partial | partial | MusicXML: implemented | MusicXML: partial | Untested. 50% length; MusicXML `<articulations>` |
| `stacc` | §11.1 | partial | partial | partial | MusicXML: implemented | MusicXML: partial | Untested. 25% length; MusicXML `<articulations>` |
| `ten` | §11.1 | partial | partial | partial | MusicXML: implemented | MusicXML: partial | Untested. 100%, vel +5; MusicXML `<articulations>` |
| `acc` | §11.1 | partial | partial | partial | MusicXML: implemented | MusicXML: partial | Untested. vel +20; MusicXML `<articulations>` |
| `marc` | §11.1 | partial | partial | partial | MusicXML: implemented | MusicXML: partial | Untested. vel +30, 75% length; MusicXML `<articulations>` |
| `legato` | §11.1 | partial | partial | partial | MusicXML: implemented | MusicXML: not started | Untested. 100% + 1/64 overlap; not written to MusicXML |
| `fermata` | §11.1 | partial | partial | partial | MusicXML: implemented | MusicXML: partial | Untested. Length × `render.fermata` (default 2); the tempo map is not paused (reported); MusicXML `<fermata>` |
| `ghost` | §11.1 | partial | partial | partial | MusicXML: implemented | MusicXML: not started | Untested. vel x0.5; not written to MusicXML (no parentheses) |

### Techniques

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `bend` | §11.2, §16.8 | supported | implemented | supported | MusicXML: implemented | MusicXML, tab: implemented | [`core/hold-the-line`](fixtures/core/hold-the-line/), [`render/bend-against-ringing-string`](fixtures/render/bend-against-ringing-string/) (curve, range +/-12, 9557). Single-number pre-bend untested; MusicXML `<bend>` in the hold-the-line example |
| `vib` | §11.2, §16.8 | supported | implemented | implemented | MusicXML: implemented | MusicXML: partial; tab: implemented | [`core/hold-the-line`](fixtures/core/hold-the-line/). 5.5 Hz sine in the hold-the-line example; `light` / `wide` untested. MusicXML writes the text "vib." (reported) |
| `slide` | §11.2, §16.8 | partial | partial | partial | MusicXML: implemented | MusicXML: not started; tab: partial | Untested. Glides and `E-LEGATO-STRING` implemented; MusicXML omits slides (reported); tab marks flag slides only |
| `hammer` | §11.2, §16.8 | partial | partial | partial | MusicXML: implemented | MusicXML, tab: partial | vel x0.7, previous note extended, untested; `E-LEGATO-STRING`: [`validation/legato-string`](fixtures/validation/legato-string/), twin [`validation/legato-same-string`](fixtures/validation/legato-same-string/); MusicXML `<hammer-on>` |
| `pull` | §11.2, §16.8 | supported | implemented | implemented | MusicXML: implemented | MusicXML, tab: implemented | [`core/hold-the-line`](fixtures/core/hold-the-line/). Played and written (`<pull-off>`) in the hold-the-line example; `E-LEGATO-STRING` under `hammer` |
| `tap` | §11.2, §16.8 | partial | partial | partial | n/a | n/a | Untested. vel x0.8 |
| `pm` | §11.2, §16.8 | partial | partial | partial | n/a | n/a | Untested. gate 50%, vel -15, optional keyswitch; MusicXML and tab also mark it |
| `dead` | §11.2, §16.8 | partial | partial | partial | n/a | n/a | Untested. 1/64 long, vel x0.6, optional keyswitch |
| `harm` | §11.2, §16.8 | partial | partial | partial | n/a | n/a | Untested. `natural` / `artificial` / `pinch`; sounding pitch; exempt from the `E-POSITION` pitch check |
| `letring` | §11.2, §16.8 | supported | implemented | supported | n/a | n/a | [`render/bend-against-ringing-string`](fixtures/render/bend-against-ringing-string/). Hold until string replayed or instance ends; MusicXML and tab mark it |
| `trem` | §11.2, §16.8 | partial | partial | partial | n/a | n/a | Untested. fraction subdivision; single notes only (chords are not repeated) |
| `arp` | §11.2, §16.8 | partial | partial | partial | n/a | n/a | Untested. `up` / `down` on a chord, notes 1/128 apart; MusicXML `<arpeggiate>` |

### Other modifiers

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `dyn` (per-event dynamic) | §11.3 | partial | partial | partial | not started | n/a | Untested; not written to MusicXML |
| `vel` (explicit velocity 1-127) | §11.3 | partial | partial | partial | n/a | n/a | Untested. Render hint |
| `pattern` and `voicing` on chord-symbol events | §11.3, §16.4, §16.5 | partial | implemented | partial | n/a | n/a | Part-level `render.pattern` / `voicing`: [`render/strum-em`](fixtures/render/strum-em/); per-event modifiers untested. `E-REF` untriggered |
| `cue` (printed, not rendered) | §11.3 | partial | partial | partial | n/a | MusicXML: not started; chart, lyrics: partial | Untested. Not played (reported); excluded from lyric onsets; MusicXML writes it as a normal note |
| Custom modifiers `x-<vendor>.<name>` | §11.3, §20.2 | partial | partial | not started | n/a | n/a | Names from `definitions` accepted; `fallback` required by the schema; untested. Rendering ignores them: `fallback` is not applied |

### Lyrics

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Syllable tokens and count rule | §12.2 | supported | supported | n/a | MusicXML: implemented | MusicXML, chart, lyrics: implemented | [`validation/lyric-count`](fixtures/validation/lyric-count/) (`E-LYRIC-COUNT`), [`core/hold-the-line`](fixtures/core/hold-the-line/). One-to-one with sung onsets (voice 1, no ties/rests/grace/cue; chord-symbol events and drum hits take no syllable) |
| Hyphenated words, cross-barline hyphen, melisma `_` | §12.2 | partial | partial | n/a | MusicXML: implemented | partial | Hyphenated words in the first-song example (MusicXML `<syllabic>`, chart, lyric sheet); cross-barline hyphen and `_` untested |
| Line (`/`) and stanza (`//`) breaks | §12.2 | supported | implemented | n/a | n/a | chart, lyrics: implemented | [`core/hold-the-line`](fixtures/core/hold-the-line/). Lyric sheet and chart lines in the first-song and hold-the-line examples |
| Quoted syllables | §12.2 | partial | partial | n/a | n/a | n/a | Untested |
| Lyric-eligible parts (`voice.*` or `lyrics: true`) | §12.1 | supported | implemented | n/a | n/a | n/a | [`core/hold-the-line`](fixtures/core/hold-the-line/) (`voice.lead`). `E-REF` for a non-vocal part untriggered; `lyrics: true` untested |
| Lyric overrides and combined melody+lyric validation | §12.3, §14.2 | supported | supported | n/a | n/a | n/a | [`overrides/lyric-count`](fixtures/overrides/lyric-count/): `E-LYRIC-COUNT` as the cause of `E-OVERRIDE` at the override's zero-based index; [`core/hold-the-line`](fixtures/core/hold-the-line/) |
| Unsung text as `note` annotation | §12.4 | partial | partial | n/a | n/a | lyrics: partial | Lyric sheet prints `note` annotations of the instance or section; untested |

### Addressing

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Paths (scope, part, bars, point, voice; reserved `chords`, `lyrics`) | §13.1 | supported | supported | n/a | n/a | n/a | [`overrides/dangling-target`](fixtures/overrides/dangling-target/) (`E-REF` as override cause), [`operations/locked-edit-instance`](fixtures/operations/locked-edit-instance/). `track` is a part id, `chords` or `lyrics/<part-id>` |
| Tags (unique, follow event, qualified in resolved song) | §13.2 | supported | implemented | partial | n/a | n/a | [`core/hold-the-line`](fixtures/core/hold-the-line/). `E-TAG-DUP`: [`validation/tag-dup`](fixtures/validation/tag-dup/); resolved events carry `slug@instance` (untested); edits through a `#tag` scope are refused with `E-REF` |
| Range tags | §13.2 | partial | partial | n/a | n/a | n/a | `definitions.tags` accepted; a `#name` target is only checked to exist, never resolved to a path; untested |
| Selectors and filters | §13.3 | partial | partial | n/a | n/a | n/a | Section selectors, part sets, `[role=]` / `[instrument=]` and event filters work in batches, `E-REF` when an edit matches nothing; `W-EMPTY-SELECTOR` for annotation and lock selectors that match nothing in the resolved song ([`validation/empty-selector`](fixtures/validation/empty-selector/), twin [`validation/selector-matches`](fixtures/validation/selector-matches/)); no CLI read command takes selectors |
| `song/bar n` read-only paths | §13.1 | partial | partial | n/a | n/a | n/a | Parsed; edits through `song` refused with `E-REF`; no read command takes a path; untested. Editing through them is open (see Proposed) |
| Definition vs instance edit routing | §13.4 | n/a | n/a | n/a | n/a | n/a | Section paths edit the definition, instance paths append an override; see [`operations/locked-edit-instance`](fixtures/operations/locked-edit-instance/) under Operations |

### Operations

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `replace` | §15.2 | supported | supported | n/a | n/a | n/a | [`operations/locked-edit-definition`](fixtures/operations/locked-edit-definition/), [`overrides/dangling-target`](fixtures/overrides/dangling-target/); applied in the final-chorus-edit example. Bar count must match |
| `set` | §15.2 | supported | implemented | n/a | n/a | n/a | [`core/hold-the-line`](fixtures/core/hold-the-line/) (override on chorus 2). dynamics, pattern, voicing, mods (merged into each targeted event), render, meter, key, tempo |
| `unset` | §15.2 | partial | partial | n/a | n/a | n/a | Untested. `keys` |
| `transpose` | §15.2 | partial | partial | n/a | n/a | n/a | Untested. `spelling`: key, sharps, flats, keep |
| `octave` | §15.2 | partial | partial | n/a | n/a | n/a | Untested. = transpose by 12n, keep spelling |
| `shift` | §15.2 | not started | not started | n/a | n/a | n/a | The op passes the schema, then fails with `E-SCHEMA` "not implemented". `spill` option |
| `scale` | §15.2 | not started | not started | n/a | n/a | n/a | The op passes the schema, then fails with `E-SCHEMA` "not implemented". whole bars; factor > 0 from target start; bar count fixed; rests fill or overflow must be rest; barline-crossing notes split into ties |
| `insert` | §15.2 | partial | partial | n/a | n/a | n/a | Untested. `events` only; target is a point path (no `at`); replaces equal span of rest |
| `delete` | §15.2 | partial | partial | n/a | n/a | n/a | Untested. events become rests |
| `tacet` | §15.2 | partial | partial | n/a | n/a | n/a | Untested. instance or section |
| `lyrics` | §15.2 | supported | implemented | n/a | n/a | n/a | [`core/hold-the-line`](fixtures/core/hold-the-line/) (overrides on verse 2 and chorus 2). replace lyric bars; optional `pickup` |
| `tag` / `untag` | §15.2 | partial | partial | n/a | n/a | n/a | Untested. add or remove tag; `name` has no `#` |
| `fingering` | §15.2 | partial | partial | n/a | n/a | n/a | Untested. set or clear (`null`) positions; note: one position, chord: array aligned with pitches |
| `invert` | §15.2 | partial | partial | n/a | n/a | n/a | Untested. `around` pitch |
| `retrograde` | §15.2 | partial | partial | n/a | n/a | n/a | Untested. whole bars |
| `humanize` | §15.2 | partial | partial | n/a | n/a | n/a | Untested. writes the preset name to the part's `defaults.humanize` only |
| Atomic batches with operation indexes | §15.3 | supported | supported | n/a | n/a | n/a | [`operations/locked-edit-definition`](fixtures/operations/locked-edit-definition/) (not applied, song unchanged, index 0). CLI `apply` (CLI test) |
| Proposals (`author`) and automatic provenance on accept | §15.3 | partial | partial | n/a | n/a | n/a | Library only: `applyBatch(song, batch, { modified })` adds provenance for a batch with `author`; CLI `apply` does not; no diff view; untested |
| Lock enforcement (`E-LOCKED`) | §15.4 | supported | supported | n/a | n/a | n/a | [`operations/locked-edit-definition`](fixtures/operations/locked-edit-definition/), [`operations/locked-edit-instance`](fixtures/operations/locked-edit-instance/); final-chorus-edit example. Reads ignore locks |
| Determinism (byte-identical canonical output) | §15.5 | n/a | implemented | n/a | n/a | n/a | No clock or randomness in operations; the final-chorus-edit example requires `apply` output to equal the committed file byte for byte |

### Render rules

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dynamics to velocity map | §16.2 | partial | implemented | supported | n/a | n/a | [`render/strum-em`](fixtures/render/strum-em/) (default mf = 80). Section dynamics in the hold-the-line example; custom `render.velocity` untested. Clamp 1-127 |
| Hairpin interpolation, `sfz` | §16.2 | partial | partial | partial | n/a | n/a | Untested |
| Gate and articulation length | §16.3 | partial | implemented | partial | n/a | n/a | Default 9/10 and `letring`: [`render/bend-against-ringing-string`](fixtures/render/bend-against-ringing-string/); `render.gate` and articulation lengths untested. Tied notes as one note |
| Strum patterns (grid, steps, spread, accent) | §16.4, §11.5 | supported | implemented | supported | n/a | n/a | [`render/strum-em`](fixtures/render/strum-em/); also the first-song and hold-the-line examples. Aligned to bar start; default `strum4` |
| Pick patterns | §16.4, §11.5 | supported | implemented | supported | n/a | n/a | [`render/pick-travis-g`](fixtures/render/pick-travis-g/). `B` and `1`-`6` steps |
| Voicings (definitions, selection order) | §16.5 | supported | implemented | supported | not started | n/a | [`render/strum-em`](fixtures/render/strum-em/) (named voicing). Choosing the lexicographically first playable ID: first-song and hold-the-line examples (reported as inferred). `E-REF` untriggered |
| Swing, offset, humanize | §16.6 | partial | partial | partial | n/a | n/a | Untested. Off by default; `humanize` object or preset `light` / `medium` / `heavy`; `feel: false` bypasses |
| Seeded randomness (SplitMix64 / SHA-256 derivation) | §16.7 | partial | partial | partial | n/a | n/a | Implemented for humanize; untested, so cross-implementation output is unchecked |
| Technique to MIDI mapping | §16.8 | n/a | n/a | partial | n/a | n/a | Bend curve: [`render/bend-against-ringing-string`](fixtures/render/bend-against-ringing-string/); vibrato and pull-off in the hold-the-line example; slides, `render.keyswitch` and the other techniques untested |
| MIDI channel modes (`single`, `per-string`) | §16.9 | partial | supported | supported | n/a | MIDI: supported | [`render/pick-travis-g`](fixtures/render/pick-travis-g/) (per-string, channels 1-6), [`midi/channel-limit`](fixtures/midi/channel-limit/) (`E-CHANNELS`). Skips channel 10; `render.midi.channelMode` / `channel` untested |

### Fingering

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fixed vs auto positions; `E-POSITION` | §17.1 | partial | implemented | supported | MusicXML: implemented | MusicXML, tab: implemented | Fixed: [`render/bend-against-ringing-string`](fixtures/render/bend-against-ringing-string/); auto: the fingering fixtures. `?` untested; `E-POSITION`: [`validation/position-wrong-pitch`](fixtures/validation/position-wrong-pitch/), twin [`validation/position-right-pitch`](fixtures/validation/position-right-pitch/). Open tuning + capo + fret = pitch; `harm`/`bend` exceptions |
| Resolver constraints and `E-UNPLAYABLE` | §17.3 | n/a | implemented | supported | n/a | n/a | [`fingering/held-string`](fixtures/fingering/held-string/). `E-UNPLAYABLE` for a chord symbol with no voicing: [`fingering/unvoiced-chord-symbol`](fixtures/fingering/unvoiced-chord-symbol/), twin [`fingering/voiced-chord-symbol`](fixtures/fingering/voiced-chord-symbol/); when no fingering satisfies the constraints: [`fingering/seven-note-chord`](fixtures/fingering/seven-note-chord/), twin [`fingering/four-note-chord`](fixtures/fingering/four-note-chord/). Reachability, distinct strings, span, same-string legato |
| Reference fingering profile (deterministic) | §17.4 | n/a | n/a | supported | n/a | MusicXML, tab: partial | [`fingering/minimal-movement`](fixtures/fingering/minimal-movement/), [`fingering/equal-cost-tie`](fixtures/fingering/equal-cost-tie/), [`fingering/held-string`](fixtures/fingering/held-string/). Profile `default-0.1`, named in reports; no example exports resolver-chosen positions |
| Chord-symbol voicing resolution | §17.5 | n/a | implemented | partial | n/a | n/a | Voicings from `definitions`: [`render/strum-em`](fixtures/render/strum-em/). The draft table [spec/voicings-0.1.json](spec/voicings-0.1.json) is used when no definition matches; untested. Fifth may be omitted from chords of four or more tones |
| Generated voicings for any fretted instrument and keyboard voicings | §16.5, §17.5 | n/a | n/a | supported | n/a | n/a | [`fingering/generated-voicings`](fixtures/fingering/generated-voicings/): ukulele, mandolin and bass chord symbols with no table entry get a generated shape (open position preferred, a bass plays the root). Keyboards and other non-fretted parts use `block`, `root` and `block<n>` pitch voicings |
| Preview leaves source bytes unchanged | §17.2 | n/a | n/a | partial | n/a | n/a | `songstencil resolve` never writes the source (listings in the first-song and hold-the-line examples); inferred positions print with `?`, untested |
| Explicit commit of fingering (`fingering` + definitions, one transaction) | §17.2 | not started | not started | not started | n/a | n/a | No command commits the resolver's choices or voicing definitions; the `fingering` operation (see Operations) sets positions by hand |
| `W-STRETCH` for fixed fingering | §17.3, §18.4 | n/a | supported | n/a | n/a | n/a | [`validation/stretch-fixed-chord`](fixtures/validation/stretch-fixed-chord/), twin [`validation/stretch-within-span`](fixtures/validation/stretch-within-span/). Checks the fixed positions sounding together at each onset, across voices; voicing definitions are not checked until used with positions |

### Canonical form and hash

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Canonical JSON layout (key order, defaults omitted) | §19.1 | implemented | implemented | n/a | n/a | n/a | `format`, `format --check` / `--write` (CLI test); the final-chorus-edit example compares `apply` output with the committed file byte for byte. No `expected.canonical.json` fixture yet |
| Canonical music strings (modifier order, `R*n` folding) | §19.2 | partial | partial | n/a | n/a | n/a | Bar printing and modifier order: final-chorus-edit example; `R*n` folding untested. `%` preserved, never introduced |
| `songHash` (SHA-256 of canonical form) | §19.3 | n/a | n/a | n/a | n/a | n/a | Implemented: `songstencil hash`; the CLI test checks that formatting does not change it; every conversion report carries it. Excludes created, modified, provenance |

### Validation infrastructure

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Stage 1-2: JSON and schema | §18.1 | supported | implemented | n/a | n/a | n/a | [`core/three-notes`](fixtures/core/three-notes/). Published schema run by ajv on every input; failures map to their own code or `E-SCHEMA` (§18.1). CLI test: `E-SCHEMA` for a malformed operation, exit 3 for an unreadable file; no fixture triggers a stage 1-2 code |
| Stage 3-4: grammar and references | §18.1 | supported | implemented | n/a | n/a | n/a | [`core/hold-the-line`](fixtures/core/hold-the-line/); `E-REF` as an override cause in [`overrides/dangling-target`](fixtures/overrides/dangling-target/). Stage 3 codes: the fixtures listed in [docs/spec-status.md](docs/spec-status.md) section 3.3 |
| Stage 5: completeness rules | §18.2 | n/a | supported | n/a | n/a | n/a | [`validation/bar-sum-incomplete`](fixtures/validation/bar-sum-incomplete/), [`validation/lyric-count`](fixtures/validation/lyric-count/), [`validation/tie-dangling`](fixtures/validation/tie-dangling/), [`overrides/lyric-count`](fixtures/overrides/lyric-count/). Other `E-*` completeness codes emitted but untriggered |
| Stage 6: musical sanity warnings | §18.1, §18.4 | n/a | partial | n/a | n/a | n/a | `W-STRETCH`, `W-HARMONY`, `W-VOICE-OVERLAP`, `W-TUPLET`, `W-EMPTY-SELECTOR` and `W-EXT-UNKNOWN` emitted, each with a fixture (see their rows); `W-RANGE` emitted but untriggered by a fixture; `W-STALE-EXPORT` not started (no package support) |
| Report every problem with code, path, message | §18.1, §18.6 | n/a | supported | n/a | n/a | n/a | Fixtures compare severity, code, path, index and cause, e.g. [`overrides/dangling-target`](fixtures/overrides/dangling-target/); `validate --json` (CLI test). Diagnostic object and path rules in §18.6 |

### Conversions

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MIDI export: Type 1, 960 PPQ, tick rounding | §22.1 | n/a | n/a | supported | n/a | supported | [`render/strum-em`](fixtures/render/strum-em/): the file bytes decode to the expected events, and two runs are byte-identical. Half-up tick rounding; tempo rounds to whole microseconds; same-tick event order fixed |
| MIDI track 0 (tempo map, time/key signatures, instance markers) | §22.1 | n/a | n/a | supported | n/a | supported | [`render/strum-em`](fixtures/render/strum-em/). Several markers and tempo changes in the hold-the-line example |
| MIDI part tracks, names, GM programs, drum map | §22.1 | n/a | n/a | partial | n/a | partial | [`render/pick-travis-g`](fixtures/render/pick-travis-g/) (name, program, per-string channels, string 1 on the first); [`midi/channel-limit`](fixtures/midi/channel-limit/) (`E-CHANNELS` on overflow). Drum map untested; programs 0-127 counted from 0 |
| MIDI `split: "parts"` | §22.1 | n/a | n/a | supported | n/a | supported | [`midi/channel-limit-split`](fixtures/midi/channel-limit-split/) (succeeds where one file fails). Per-part files of the hold-the-line example compared by CI; file names in the CLI test. Each file carries tempo map and markers and numbers channels from 1 |
| MIDI `feel: false` | §22.1 | n/a | n/a | partial | n/a | partial | `--no-feel`, written as `.written.mid`; untested |
| Conversion report (inferred, approximated, omitted, requires-setup) | §22 | n/a | n/a | n/a | MusicXML: implemented | MIDI: supported; other formats: implemented | [`drafts/selection-valid`](fixtures/drafts/selection-valid/) checks the report scope; full reports for every format compared in the examples. Empty list means no exceptions; fields in §22 |
| MusicXML import | §22.3 | n/a | n/a | n/a | MusicXML: implemented | n/a | Fixtures in [`fixtures/musicxml-import/`](fixtures/musicxml-import/), one a real MuseScore 3.2.3 export (`musescore-guitar-lick`, also as `.mxl`); [`packages/core/test/import.test.mjs`](packages/core/test/import.test.mjs) round-trips the examples and nine transposing instruments. Positions kept and never re-resolved; a mismatch makes a draft with `E-POSITION` (`musescore-mismatched-fret`). Rules in [docs/musicxml-import.md](docs/musicxml-import.md); no MuseScore Studio 4 export with a bend yet |
| MusicXML export | §22.3 | n/a | n/a | n/a | n/a | partial | MusicXML 3.1 in the first-song, hold-the-line and draft-export examples (rendered by MuseScore 3.2.3): tab staves, lyrics, harmony, tuplets. Gaps: guitar and bass at sounding pitch under an 8vb clef rather than `<transpose>`; slides omitted (reported); `legato`, `ghost`, `cue`, `dyn` not written; hairpins not closed |
| Tab export (resolved fingering) | §22.4 | n/a | n/a | n/a | n/a | implemented | ASCII tab in the first-song and hold-the-line examples. Notes without a position are left out and reported |
| Chord chart (ChordPro-style) | §22.4 | n/a | n/a | n/a | n/a | implemented | First-song, hold-the-line and draft-export examples. Lyrics aligned to chords |
| Lyric sheet | §22.4 | n/a | n/a | n/a | n/a | implemented | First-song and hold-the-line examples. Includes `note` annotations (untested) |

## Fixtures run by CI

These fixtures live under [`fixtures/`](fixtures/README.md) with hand-derived expected output. `packages/core/test/fixtures.test.mjs` runs every one in CI and all pass. The rows they support link them above.

| Fixtures | Rows they support |
| --- | --- |
| `core/three-notes`, `core/hold-the-line` | Top-level keys, music strings, form, overrides, lyrics (no diagnostics expected) |
| `validation/bar-sum-incomplete`, `validation/lyric-count`, `validation/tie-across-bar`, `validation/tie-dangling` | Stage 5 completeness: `E-BAR-SUM`, `E-LYRIC-COUNT`, `E-TIE-DANGLING` |
| `overrides/dangling-target`, `overrides/lyric-count` | Override semantics: `E-OVERRIDE` with index and cause |
| `operations/locked-edit-definition`, `operations/locked-edit-instance` | Locks: `E-LOCKED`, atomic batches |
| `fingering/minimal-movement`, `fingering/equal-cost-tie`, `fingering/held-string` | Reference fingering profile, resolved form output |
| `render/strum-em`, `render/pick-travis-g` | Strum and pick patterns, per-string channels, MIDI file layout and track 0 |
| `render/bend-against-ringing-string` | `bend`, `letring`, pitch-bend range and sampling, voices |
| `midi/channel-limit`, `midi/channel-limit-split` | Channel modes, `E-CHANNELS`, `split: "parts"` |
| `drafts/*` | Draft flag, partial selection, `E-SELECTION`, `E-DRAFT` |

## Proposed and later

Not settled in the v0.1 spec: open questions (§24.1), exclusions (§1.3), and later work from the repository checklist.

| Feature | Source | Status | Note |
| --- | --- | --- | --- |
| Reference voicing table and §17.4 tie-break fixtures | §24.1, §17.5 | `proposed` | Draft table and three tie-break fixtures published (§17.5, `fixtures/fingering/`); the fixtures now pass in CI. The table is not reviewed by a guitarist and no test uses it, so still open |
| Pass-specific repeats (lighter first/second ending syntax) | §24.1, §8.3 | `proposed` | Open; today requires separate instances |
| Mid-song tuning or capo changes | §24.1, §7.3 | `proposed` | Open; v0.1 requires a separate part |
| Editing through song-absolute paths (`song/bar 33`) | §24.1, §13.1 | `proposed` | Open; read-only in v0.1 |
| Per-beat groove templates (beyond pair-ratio swing) | §24.1, §16.6 | `proposed` | Open |
| Multiple lyric lines per part (backing vocals) | §24.1, §12 | `proposed` | Open; alternative is one part each |
| Production data from `x-songdeck` becoming core | §24.1 | `proposed` | Open; candidate for v0.2 |
| Mixing, effects, automation, mastering, sound design | §1.3 | `proposed` | Excluded; `x-` extensions only |
| Vocal synthesis details (phonemes, expression curves) | §1.3 | `proposed` | Excluded; `x-` extensions only |
| Audio, stems, recordings as musical content | §1.3, §3.2 | `proposed` | Excluded; may sit in package without musical meaning |
| Microtonal pitch, non-Western tuning, free (unmetered) time | §1.3 | `proposed` | Excluded |
| Notation layout (page breaks, beaming, stem directions) | §1.3 | `proposed` | Excluded |
| MIDI import (best-effort draft) | §22.2, checklist | `proposed` | Specified as draft-only; quantize grid, `import:midi` provenance; not implemented; tracked individually |
| Package support (`.songstencil.zip`, manifest, stale-export detection) | §3.2, checklist | `proposed` | Not implemented; tracked individually |
| Guitar Pro export | §22.4, checklist | `proposed` | Named in spec; specialized tab exports tracked individually |
| Other specialized tab exports | checklist | `proposed` | Tracked individually |
| Luthier adapter (import/export) | §22.5, checklist | `proposed` | Project import/export, linked sections, provenance, locks; not implemented |
| Song Deck adapter (import/export, `MusicContext`) | §22.6, checklist | `proposed` | Includes AI proposals as reviewable batches; not implemented |
| Additional DAW and notation-tool compatibility results | checklist | `proposed` | Sample inputs, versions, conversion reports, known losses. The examples record one result: MuseScore 3.2.3 and FluidSynth 2.3.4 (see [examples/README.md](examples/README.md)) |
| Media type `application/vnd.songstencil+json` | §3.1 | `proposed` | Marked proposed in the spec |
| PDF/score image rendered from MusicXML by a named tool | checklist | `proposed` | Release deliverable, not a format feature. The examples include MuseScore 3.2.3 PDFs and PNGs |

## How to update this table

1. Add a fixture under `fixtures/`: the input plus the expected canonical, diagnostic, resolved or MIDI-event output (§21.4).
2. Link the fixture path in the row's Fixture / notes cell.
3. Change the cell status (`supported`, `implemented` or `partial`) and state any gap.
4. Note the change in `CHANGELOG.md`.

See `CONTRIBUTING.md` for fixture commands and how to propose a language change.
