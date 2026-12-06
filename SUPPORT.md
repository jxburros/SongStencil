# Feature support

This table records what each Song Stencil feature supports today, split into parsing, validation, playback, import and export, so readers can tell what is specified from what is implemented. Rows follow the v0.1 scope in [`spec/songstencil-0.1.md`](spec/songstencil-0.1.md); "§n" in a cell refers to a section of that spec.

Last updated: 2026-12-06 · Spec: v0.1 draft · Implementation: none yet

No implementation exists yet and the repository holds only documents, so no cell below says `supported`.

## Legend

| Status | Meaning |
| --- | --- |
| `supported` | Implemented and linked to a passing fixture under `fixtures/` that CI checks |
| `partial` | Some of the feature works; links a fixture and states the gap in the notes |
| `not started` | Specified in v0.1; no implementation |
| `proposed` | Not yet part of the settled spec (open question, exclusion, or later work) |
| `n/a` | The column does not apply to this feature |

Rule: a cell may say `supported` only when it links to a passing fixture under `fixtures/` and CI checks that claim. The fixtures that exist today have never been run, so they support no claim yet. A feature described in the spec still needs an implementation and a reproducible example before it counts.

## Columns

- **Parsing**: reads the syntax into the model, in both compact and expanded form.
- **Validation**: the §18 rules for the feature are enforced with the right codes.
- **Playback**: the feature is resolved and rendered to MIDI events per §16 and §22.1.
- **Import**: reads the feature from MusicXML (§22.3) or MIDI (§22.2).
- **Export**: writes the feature to MusicXML, tab, chord chart, lyric sheet or MIDI file (§22).

Import and Export cover several formats. While none exists the cell holds one status; once any format is implemented, the cell lists per-format status (for example `MusicXML: supported; MIDI: not started`).

## Support table

### File and structure

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Song file encoding (UTF-8, no BOM, LF, NFC, RFC 8259, integers only) | §3.1 | not started | not started | n/a | n/a | n/a | none yet. Stage 1 JSON checks; core numbers are integers, `x-` values may be any JSON number |
| Top-level keys and required set | §4 | not started | not started | n/a | n/a | n/a | none yet. Ten keys, fixed order |
| `meta` (title, credits, seed, draft flag, timestamps) | §4.1 | not started | not started | n/a | n/a | n/a | none yet. Timestamps excluded from songHash |
| `global` (key, meter, tempo, dynamics) | §4.2 | not started | not started | not started | n/a | n/a | none yet. `E-GLOBAL` |
| `definitions` (patterns, voicings, techniques, instruments, range tags) | §4, §20.2 | not started | not started | not started | n/a | n/a | none yet. Custom vocabulary needs `fallback` / `base` |
| `annotations` (intent, performance, production, note) | §4.3 | not started | not started | n/a | not started | not started | none yet. Never affect rendering; `note` shown in lyric sheet |
| `locks` | §4.3, §15.4 | not started | not started | n/a | n/a | n/a | none yet. Enforcement is under Operations |
| `provenance` | §4.3 | not started | not started | n/a | not started | n/a | none yet. `author` may be `human`, `ai:...` or `import:<format>`; Import column: `import:midi` entries (see Proposed) |
| `x-` extension preservation | §20.1 | not started | not started | n/a | not started | not started | none yet. `W-EXT-UNKNOWN`; `x-musicxml` round trip; part, section, tag, pattern and voicing ids must not start with `x-` |
| Version marker, `E-VERSION`, unknown-field survival | §21.1 | not started | not started | n/a | n/a | n/a | none yet. Newer major refused; also conflicting old and new markers |
| Prototype `jxm` / `jxmPackage` migration | §3 | not started | not started | n/a | not started | n/a | none yet. `E-VERSION` for old and new markers with different values (equal values read the new one); preserves original file |
| Package (`.songstencil.zip`, manifest, `exports/` hash) | §3.2 | proposed | proposed | n/a | n/a | proposed | none yet. Tracked individually; see Proposed table |
| Draft flag and full-song export refusal | §3.3, §18.5 | not started | not started | n/a | n/a | not started | none yet. Full export must refuse drafts |
| Partial selection (named parts and instance bars) | §18.5 | not started | not started | not started | n/a | not started | none run. Selection object in §18.5, CLI spelling in [docs/cli.md](docs/cli.md); `E-SELECTION`, `E-DRAFT`; report `partial: true` |

### Timing

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Exact fractions (reduce, reject decimals, 2^31 limit) | §5.1 | not started | not started | n/a | n/a | n/a | none yet. `E-FRACTION` |
| Meter and bar length | §5.2 | not started | not started | not started | not started | not started | none yet. Import/export: MusicXML `<time>`; MIDI time signature |
| Meter groups | §5.2 | not started | not started | not started | not started | not started | none yet. Guides beaming, accents, swing |
| Positions, offsets, song bar numbering | §5.3 | not started | not started | not started | n/a | n/a | none yet. Song bars computed, never stored |
| Tempo (integer or fraction bpm, beat unit) | §5.4 | not started | not started | not started | not started | not started | none yet. MusicXML `<sound tempo>` / `<metronome>`; MIDI tempo map |
| Tempo ramps (linear) | §5.4 | not started | not started | not started | not started | not started | none yet. MIDI: one tempo event per 1/16 note (§22.1) |
| Carry tempo, meter, key across instances | §5.4 | not started | not started | not started | n/a | n/a | none yet |
| Pickups (anacrusis) | §5.5 | not started | not started | not started | not started | not started | none yet. `E-PICKUP-MISSING`; short bar with own time signature |
| Mid-section events (meter, key, tempo) | §8.2 | not started | not started | not started | not started | not started | none yet. `E-METER-OFFSET`; duplicate same-position events are errors |
| Written timing vs feel separation | §5.6 | n/a | n/a | not started | n/a | n/a | none yet. See Render rules |

### Pitch and harmony

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pitch spelling and MIDI number mapping | §6.1 | not started | not started | not started | not started | not started | none yet. Spelling preserved; `B#3` = 60 |
| Pitch range (MIDI 0-127) | §6.1 | not started | not started | n/a | n/a | n/a | none yet. `E-PITCH-RANGE` |
| Keys and modes (incl. `none`) | §6.2 | not started | not started | n/a | not started | not started | none yet. MusicXML `<key>`; MIDI key signature |
| Chord symbols (qualities, extensions, alterations, slash bass, `N.C.`) | §6.3 | not started | not started | not started | not started | not started | none yet. `E-VOCAB` for unknown quality; MusicXML `<harmony>` |
| Harmony track (`chords` per section) | §6.4, §8.1, §9.6 | not started | not started | n/a | not started | not started | none yet. `W-HARMONY` when a chord-symbol event differs; array, or `{ pickup, bars }` object when the section declares a pickup |
| Computed Roman numerals | §6.5 | n/a | n/a | n/a | n/a | not started | none yet. Computed only; export via chord chart (optional) |

### Parts and instruments

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Part object (id rules, name, role, range) | §7.1 | not started | not started | n/a | not started | not started | none yet. `W-RANGE`; part order is score order; id must not start with `x-` or be `chords` / `lyrics` |
| Standard instruments and GM program mapping | §7.2 | not started | not started | not started | not started | not started | none yet. `E-VOCAB` for unknown instrument |
| Written transposition (guitar/bass octave) | §2, §7.2, §22.3 | n/a | n/a | n/a | not started | not started | none yet. Import subtracts `<transpose>`; export adds it |
| Strings, tuning, capo, fret count | §7.3 | not started | not started | not started | not started | not started | none yet. Fret numbers relative to capo; string 1 highest |
| Drum parts and drum names (GM map) | §7.4, §9.7 | not started | not started | not started | not started | not started | none yet. Channel 10; custom kits remap names via the `drums` field of a custom instrument |
| Custom instruments | §20.2 | not started | not started | not started | n/a | n/a | none yet. Requires `base`; may override `strings`, `range`, `program` (0-127), `lyrics`, `drums`; custom technique `render` is vendor-defined |

### Form

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Section object and required fields | §8.1 | not started | not started | not started | not started | not started | none yet. Rehearsal marks name sections on import; section id not `song` or `x-`-prefixed; `chords` is an array, or `{ pickup, bars }` when a pickup is declared |
| Section completeness (`E-PART-MISSING`, `E-PART-UNKNOWN`, `E-BAR-COUNT`) | §8.1, §18.2 | n/a | not started | n/a | n/a | n/a | none yet. Checked on definitions and on instances after overrides |
| Tacet parts | §8.1 | not started | not started | not started | not started | not started | none yet. Resolver treats as whole-bar rests |
| Instances and ids (`E-INSTANCE-ID`) | §8.3 | not started | not started | not started | not started | not started | none yet. Tools renumber on reorder |
| Instance `repeat` | §8.3 | not started | not started | not started | not started | not started | none yet. Exporters may collapse to repeat signs |
| Instance overrides | §8.3, §14.2 | not started | not started | not started | n/a | n/a | none yet. `E-OVERRIDE` with zero-based index and underlying code as cause; stale anchors reported |
| Inheritance cascade | §14.1, §14.3 | n/a | n/a | not started | n/a | n/a | none yet. Precedence example is a candidate fixture |
| Unrolling to resolved song | §8.4 | n/a | n/a | not started | not started | not started | none yet. MusicXML import unrolls repeats into instances |
| Resolved form output | §10.4 | not started | n/a | not started | n/a | n/a | none yet. JSON tool output, never a source file |

### Music strings

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Token shape (body, duration, mods, position, tag) | §9.1 | not started | not started | not started | not started | not started | none yet. `E-SYNTAX` |
| Notes | §9.2 | not started | not started | not started | not started | not started | none yet |
| Chord sets (simultaneous notes) | §9.2 | not started | not started | not started | not started | not started | none yet. Pitches low to high |
| Rests and whole-bar rest | §9.2 | not started | not started | not started | not started | not started | none yet |
| Chord-symbol events | §9.2 | not started | not started | not started | not started | not started | none yet. Resolved to fingered notes |
| Explicit durations and bar-sum rule | §9.3 | not started | not started | not started | not started | not started | none yet. `E-BAR-SUM`; tuplets via fractions, `W-TUPLET` |
| Grace notes | §9.3, §16.3 | not started | not started | not started | not started | not started | none yet. Excluded from bar sum; `grace` default 1/32 |
| Ties | §9.4 | not started | not started | not started | not started | not started | none yet. `E-TIE-DANGLING`; ties across bars |
| Voices (`//`) | §9.4 | not started | not started | not started | not started | not started | none yet. `W-VOICE-OVERLAP` |
| Drum hits and drum sets | §9.2, §9.7 | not started | not started | not started | not started | not started | none yet |
| `R` / `R*n` bar shorthands | §9.8 | not started | not started | not started | not started | not started | none yet. Count as n bars; formatter folds identical rests |
| `%` / `%*n` repeat-bar shorthands | §9.8 | not started | not started | not started | not started | not started | none yet. Not first bar (`E-REPEAT-START`; a pickup is not a previous bar); tags not copied |
| Dynamics marks `!pp` ... `!fff`, `!sfz` | §9.9 | not started | not started | not started | not started | not started | none yet. Zero-length tokens |
| Hairpins `!cresc` / `!dim` | §9.9 | not started | not started | not started | not started | not started | none yet. `E-HAIRPIN-OPEN` |
| Modifier list syntax and value types | §9.5 | not started | not started | not started | not started | not started | none yet. Closed vocabulary; `E-VOCAB` |
| Position syntax `@s<n>f<n>` and `?` | §9.1, §10.3 | not started | not started | not started | not started | not started | none yet. See Fingering |
| Tag syntax `#slug` | §9.1, §13.2 | not started | not started | n/a | n/a | n/a | none yet. See Addressing |
| Expanded form (event objects) | §10.2 | not started | not started | not started | not started | not started | none yet. Normative meaning; chords use `positions` (null allowed per note); chord-symbol events carry no positions in source |
| Lossless compact to expanded and back | §10.3 | not started | not started | n/a | n/a | n/a | none yet. Gaps/overlaps invalid; round-trip fixtures |

### Articulations

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `stac` | §11.1 | not started | not started | not started | not started | not started | none yet. 50% length; MusicXML `<articulations>` |
| `stacc` | §11.1 | not started | not started | not started | not started | not started | none yet. 25% length; MusicXML `<articulations>` |
| `ten` | §11.1 | not started | not started | not started | not started | not started | none yet. 100%, vel +5; MusicXML `<articulations>` |
| `acc` | §11.1 | not started | not started | not started | not started | not started | none yet. vel +20; MusicXML `<articulations>` |
| `marc` | §11.1 | not started | not started | not started | not started | not started | none yet. vel +30, 75% length; MusicXML `<articulations>` |
| `legato` | §11.1 | not started | not started | not started | not started | not started | none yet. 100% + 1/64 overlap |
| `fermata` | §11.1 | not started | not started | not started | not started | not started | none yet. length x2, tempo pause; MusicXML `<articulations>` |
| `ghost` | §11.1 | not started | not started | not started | not started | not started | none yet. vel x0.5 |

### Techniques

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `bend` | §11.2, §16.8 | not started | not started | not started | not started | not started | none yet. single number (pre-bend) or point list of 2-8 values; pitch-bend curve, range +/-12; MusicXML import/export |
| `vib` | §11.2, §16.8 | not started | not started | not started | not started | not started | none yet. `light` / `wide`; 5.5 Hz sine; MusicXML import/export |
| `slide` | §11.2, §16.8 | not started | not started | not started | not started | not started | none yet. flag or `in-below` etc.; same string for flag; MusicXML import/export |
| `hammer` | §11.2, §16.8 | not started | not started | not started | not started | not started | none yet. same string, higher fret; `E-LEGATO-STRING`; MusicXML import/export |
| `pull` | §11.2, §16.8 | not started | not started | not started | not started | not started | none yet. same string, lower fret; `E-LEGATO-STRING`; MusicXML import/export |
| `tap` | §11.2, §16.8 | not started | not started | not started | n/a | n/a | none yet. vel x0.8 |
| `pm` | §11.2, §16.8 | not started | not started | not started | n/a | n/a | none yet. gate 50%, vel -15, optional keyswitch |
| `dead` | §11.2, §16.8 | not started | not started | not started | n/a | n/a | none yet. 1/64 long, optional keyswitch |
| `harm` | §11.2, §16.8 | not started | not started | not started | n/a | n/a | none yet. `natural` / `artificial` / `pinch`; sounding pitch |
| `letring` | §11.2, §16.8 | not started | not started | not started | n/a | n/a | none yet. hold until string replayed or instance ends |
| `trem` | §11.2, §16.8 | not started | not started | not started | n/a | n/a | none yet. fraction subdivision |
| `arp` | §11.2, §16.8 | not started | not started | not started | n/a | n/a | none yet. `up` / `down` on a chord |

### Other modifiers

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `dyn` (per-event dynamic) | §11.3 | not started | not started | not started | not started | n/a | none yet |
| `vel` (explicit velocity 1-127) | §11.3 | not started | not started | not started | n/a | n/a | none yet. Render hint |
| `pattern` and `voicing` on chord-symbol events | §11.3, §16.4, §16.5 | not started | not started | not started | n/a | n/a | none yet. `E-REF` when unresolved |
| `cue` (printed, not rendered) | §11.3 | not started | not started | not started | n/a | not started | none yet. Excluded from lyric onsets |
| Custom modifiers `x-<vendor>.<name>` | §11.3, §20.2 | not started | not started | not started | n/a | n/a | none yet. `fallback` required |

### Lyrics

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Syllable tokens and count rule | §12.2 | not started | not started | n/a | not started | not started | none yet. `E-LYRIC-COUNT`; one-to-one with sung onsets (voice 1, no ties/rests/grace/cue; chord-symbol events and drum hits take no syllable) |
| Hyphenated words, cross-barline hyphen, melisma `_` | §12.2 | not started | not started | n/a | not started | not started | none yet. MusicXML `<syllabic>` |
| Line (`/`) and stanza (`//`) breaks | §12.2 | not started | not started | n/a | n/a | not started | none yet. Lyric sheet builds readable lines |
| Quoted syllables | §12.2 | not started | not started | n/a | n/a | n/a | none yet |
| Lyric-eligible parts (`voice.*` or `lyrics: true`) | §12.1 | not started | not started | n/a | n/a | n/a | none yet |
| Lyric overrides and combined melody+lyric validation | §12.3, §14.2 | not started | not started | n/a | n/a | n/a | none yet. `E-LYRIC-COUNT` as the cause of `E-OVERRIDE` at the override's zero-based index |
| Unsung text as `note` annotation | §12.4 | not started | not started | n/a | n/a | not started | none yet. Included in lyric sheet only |

### Addressing

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Paths (scope, part, bars, point, voice; reserved `chords`, `lyrics`) | §13.1 | not started | not started | n/a | n/a | n/a | none yet. `E-REF`; `@` fraction parsing note; `track` is a part id, `chords` or `lyrics/<part-id>` |
| Tags (unique, follow event, qualified in resolved song) | §13.2 | not started | not started | not started | n/a | n/a | none yet. `E-TAG-DUP`; dangling reference errors; slug excludes `#` and must not start with `x-` |
| Range tags | §13.2 | not started | not started | n/a | n/a | n/a | none yet. Resolved to path on use |
| Selectors and filters | §13.3 | not started | not started | n/a | n/a | n/a | none yet. `W-EMPTY-SELECTOR` (read), `E-REF` (edit) |
| `song/bar n` read-only paths | §13.1 | not started | not started | n/a | n/a | n/a | none yet. Editing through them is open (see Proposed) |
| Definition vs instance edit routing | §13.4 | n/a | n/a | n/a | n/a | n/a | none yet. Behavior is under Operations; tracked as a fixture there |

### Operations

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `replace` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. bar count must match |
| `set` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. dynamics, pattern, voicing, mods (merged into each targeted event), render, meter, key, tempo |
| `unset` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. `keys` |
| `transpose` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. `spelling`: key, sharps, flats, keep |
| `octave` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. = transpose by 12n, keep spelling |
| `shift` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. `spill` option |
| `scale` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. whole bars; factor > 0 from target start; bar count fixed; rests fill or overflow must be rest; barline-crossing notes split into ties |
| `insert` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. `events` only; target is a point path (no `at`); replaces equal span of rest |
| `delete` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. events become rests |
| `tacet` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. instance or section |
| `lyrics` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. replace lyric bars; optional `pickup` |
| `tag` / `untag` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. add or remove tag; `name` has no `#` |
| `fingering` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. set or clear (`null`) positions; note: one position, chord: array aligned with pitches |
| `invert` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. `around` pitch |
| `retrograde` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. whole bars |
| `humanize` | §15.2 | not started | not started | n/a | n/a | n/a | none yet. writes the preset name to `render.humanize` only |
| Atomic batches with operation indexes | §15.3 | not started | not started | n/a | n/a | n/a | none yet. Zero-based indexes; copy, apply, validate, all-or-nothing |
| Proposals (`author`) and automatic provenance on accept | §15.3 | not started | not started | n/a | n/a | n/a | none yet. Diff shown before accept; AI emits batches only |
| Lock enforcement (`E-LOCKED`) | §15.4 | not started | not started | n/a | n/a | n/a | none yet. Reads ignore locks |
| Determinism (byte-identical canonical output) | §15.5 | n/a | not started | n/a | n/a | n/a | none yet. No clock or randomness in operations |

### Render rules

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dynamics to velocity map | §16.2 | not started | not started | not started | n/a | n/a | none yet. Defaults pp 33 ... fff 124; clamp 1-127 |
| Hairpin interpolation, `sfz` | §16.2 | not started | not started | not started | n/a | n/a | none yet |
| Gate and articulation length | §16.3 | not started | not started | not started | n/a | n/a | none yet. Default 9/10; tied notes as one note |
| Strum patterns (grid, steps, spread, accent) | §16.4, §11.5 | not started | not started | not started | n/a | n/a | none yet. Aligned to bar start; default `strum4` |
| Pick patterns | §16.4, §11.5 | not started | not started | not started | n/a | n/a | none yet. `B` and `1`-`6` steps |
| Voicings (definitions, selection order) | §16.5 | not started | not started | not started | not started | n/a | none yet. Lexicographically first playable ID; `E-REF` |
| Swing, offset, humanize | §16.6 | not started | not started | not started | n/a | n/a | none yet. Off by default; `humanize` object or preset `light` / `medium` / `heavy`; `feel: false` bypasses |
| Seeded randomness (SplitMix64 / SHA-256 derivation) | §16.7 | not started | not started | not started | n/a | n/a | none yet. Cross-implementation identical output |
| Technique to MIDI mapping | §16.8 | n/a | n/a | not started | n/a | n/a | none yet. Bend curves, vibrato, slides, `render.keyswitch` (technique to MIDI note) |
| MIDI channel modes (`single`, `per-string`) | §16.9 | not started | not started | not started | n/a | not started | none yet. Skips channel 10; channels numbered 1-16 |

### Fingering

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fixed vs auto positions; `E-POSITION` | §17.1 | not started | not started | not started | not started | not started | none yet. Open tuning + capo + fret = pitch; `harm`/`bend` exceptions |
| Resolver constraints and `E-UNPLAYABLE` | §17.3 | n/a | not started | not started | n/a | n/a | none yet. Reachability, distinct strings, span, same-string legato |
| Reference fingering profile (deterministic) | §17.4 | n/a | n/a | not started | n/a | not started | none run. Cost starts the hand at the nut; three tie-break fixtures written |
| Chord-symbol voicing resolution | §17.5 | n/a | not started | not started | n/a | n/a | none run. Draft table [spec/voicings-0.1.json](spec/voicings-0.1.json); fifth may be omitted from chords of four or more tones |
| Preview leaves source bytes unchanged | §17.2 | n/a | n/a | not started | n/a | n/a | none yet. Inferred positions labeled in preview |
| Explicit commit of fingering (`fingering` + definitions, one transaction) | §17.2 | not started | not started | not started | n/a | n/a | none yet. Survives save/reload; respects scope and locks |
| `W-STRETCH` for fixed fingering | §17.3, §18.4 | n/a | not started | n/a | n/a | n/a | none yet |

### Canonical form and hash

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Canonical JSON layout (key order, defaults omitted) | §19.1 | not started | not started | n/a | n/a | n/a | none yet. Formatter; byte-identical output |
| Canonical music strings (modifier order, `R*n` folding) | §19.2 | not started | not started | n/a | n/a | n/a | none yet. `%` preserved, never introduced |
| `songHash` (SHA-256 of canonical form) | §19.3 | n/a | n/a | n/a | n/a | n/a | none yet. Excludes created, modified, provenance |

### Validation infrastructure

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Stage 1-2: JSON and schema | §18.1 | not started | not started | n/a | n/a | n/a | none yet. Schema published and reconciled with the spec; failures map to their own code or `E-SCHEMA` (§18.1) |
| Stage 3-4: grammar and references | §18.1 | not started | not started | n/a | n/a | n/a | none yet |
| Stage 5: completeness rules | §18.2 | n/a | not started | n/a | n/a | n/a | none yet. All `E-*` completeness codes |
| Stage 6: musical sanity warnings | §18.1, §18.4 | n/a | not started | n/a | n/a | n/a | none yet. All `W-*` codes |
| Report every problem with code, path, message | §18.1, §18.6 | n/a | not started | n/a | n/a | n/a | none run. Diagnostic object and path rules in §18.6 |

### Conversions

| Feature | Spec | Parsing | Validation | Playback | Import | Export | Fixture / notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MIDI export: Type 1, 960 PPQ, tick rounding | §22.1 | n/a | n/a | not started | n/a | not started | none run. Half-up tick rounding; tempo rounds to whole microseconds; same-tick event order fixed |
| MIDI track 0 (tempo map, time/key signatures, instance markers) | §22.1 | n/a | n/a | not started | n/a | not started | none yet |
| MIDI part tracks, names, GM programs, drum map | §22.1 | n/a | n/a | not started | n/a | not started | none run. Per-string channels, string 1 on the first; `E-CHANNELS` on overflow; programs 0-127 counted from 0 |
| MIDI `split: "parts"` | §22.1 | n/a | n/a | not started | n/a | not started | none run. Each file carries tempo map and markers, covers the full length and numbers channels from 1 |
| MIDI `feel: false` | §22.1 | n/a | n/a | not started | n/a | not started | none yet |
| Conversion report (inferred, approximated, omitted, requires-setup) | §22 | n/a | n/a | n/a | not started | not started | none yet. Every conversion; empty list means no exceptions; fields in §22 |
| MusicXML import | §22.3 | n/a | n/a | n/a | not started | n/a | none yet. Positions fixed and never re-resolved; mismatches kept and reported; `x-musicxml`. MuseScore fixture not made |
| MusicXML export | §22.3 | n/a | n/a | n/a | n/a | not started | none yet. Written pitch, tuplets, tab staves, lyrics |
| Tab export (resolved fingering) | §22.4 | n/a | n/a | n/a | n/a | not started | none yet. Requires resolver; report approximations |
| Chord chart (ChordPro-style) | §22.4 | n/a | n/a | n/a | n/a | not started | none yet. Lyrics aligned to chords |
| Lyric sheet | §22.4 | n/a | n/a | n/a | n/a | not started | none yet. Includes `note` annotations |

## Fixtures written, not yet run

These fixtures exist under [`fixtures/`](fixtures/README.md) with hand-derived expected output. No implementation has run them, so they change no status above. When one passes, link it from its row and change the cell.

| Fixtures | Rows they will support |
| --- | --- |
| `core/three-notes`, `core/hold-the-line` | Top-level keys, music strings, form, overrides, lyrics (no diagnostics expected) |
| `validation/bar-sum-incomplete`, `validation/lyric-count`, `validation/tie-across-bar`, `validation/tie-dangling` | Stage 5 completeness: `E-BAR-SUM`, `E-LYRIC-COUNT`, `E-TIE-DANGLING` |
| `overrides/dangling-target`, `overrides/lyric-count` | Override semantics: `E-OVERRIDE` with index and cause |
| `operations/locked-edit-definition`, `operations/locked-edit-instance` | Locks: `E-LOCKED`, atomic batches |
| `fingering/minimal-movement`, `fingering/equal-cost-tie`, `fingering/held-string` | Reference fingering profile |
| `render/strum-em`, `render/pick-travis-g` | Strum and pick patterns, per-string channels |
| `render/bend-against-ringing-string` | `bend`, `letring`, pitch-bend range and sampling |
| `midi/channel-limit`, `midi/channel-limit-split` | Channel modes, `E-CHANNELS`, `split: "parts"` |
| `drafts/*` | Draft flag, partial selection, `E-SELECTION`, `E-DRAFT` |

## Proposed and later

Not settled in the v0.1 spec: open questions (§24.1), exclusions (§1.3), and later work from the repository checklist.

| Feature | Source | Status | Note |
| --- | --- | --- | --- |
| Reference voicing table and §17.4 tie-break fixtures | §24.1, §17.5 | `proposed` | Draft table and three tie-break fixtures published (§17.5, `fixtures/fingering/`). Not reviewed by a guitarist and no fixture run, so still open |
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
| MIDI import (best-effort draft) | §22.2, checklist | `proposed` | Specified as draft-only; quantize grid, `import:midi` provenance; tracked individually |
| Package support (`.songstencil.zip`, manifest, stale-export detection) | §3.2, checklist | `proposed` | Tracked individually |
| Guitar Pro export | §22.4, checklist | `proposed` | Named in spec; specialized tab exports tracked individually |
| Other specialized tab exports | checklist | `proposed` | Tracked individually |
| Luthier adapter (import/export) | §22.5, checklist | `proposed` | Project import/export, linked sections, provenance, locks |
| Song Deck adapter (import/export, `MusicContext`) | §22.6, checklist | `proposed` | Includes AI proposals as reviewable batches |
| Additional DAW and notation-tool compatibility results | checklist | `proposed` | Sample inputs, versions, conversion reports, known losses |
| Media type `application/vnd.songstencil+json` | §3.1 | `proposed` | Marked proposed in the spec |
| PDF/score image rendered from MusicXML by a named tool | checklist | `proposed` | Release deliverable, not a format feature |

## How to update this table

1. Add a fixture under `fixtures/`: the input plus the expected canonical, diagnostic, resolved or MIDI-event output (§21.4).
2. Link the fixture path in the row's Fixture / notes cell.
3. Change the cell status (`partial` or `supported`) and state any gap.
4. Note the change in `CHANGELOG.md`.

See `CONTRIBUTING.md` for fixture commands and how to propose a language change.
