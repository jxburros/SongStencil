# MusicXML import

MusicXML is how music written in MuseScore, Sibelius, Finale, Dorico or Guitar Pro gets into Song Stencil (§22.3). Export MusicXML from the notation program, import it, and the result is a song file with the same notes, the same string and fret positions, the same techniques and the song's form as sections and instances. This document says what the importer preserves, what it decides on its own, what it reports, and which fixtures prove it.

> **Status: implemented in `songstencil` 0.1.0** (`songstencil import`, `importMusicXml` in the library). The fixtures under [`fixtures/musicxml-import/`](../fixtures/musicxml-import/) include a real MuseScore 3.2.3 export; a MuseScore Studio 4 export with a bend entered by hand is still wanted (section 8). Section references (§n) point to the [specification](../spec/songstencil-0.1.md).

## 1. The command

```bash
songstencil import lick.musicxml
```

This writes `lick.songstencil.json` and `lick.import.report.json` next to the input ([cli.md](cli.md)). Uncompressed `.musicxml` and `.xml` files are read, and compressed `.mxl` files by unpacking the score their `META-INF/container.xml` names. Both partwise and timewise scores are read.

The result is one of:

- a complete song that validates (exit code `0`, or `0` with warnings), or
- a draft (`meta.draft: true`) when the source cannot be made complete without guessing music. The song is still written, its diagnostics are printed, and the exit code is `1` when an error remains (§18.5).

The importer never writes a file that claims to be complete and is not. From the library:

```js
import { importMusicXml, readMxl } from "songstencil";
const { ok, song, text, diagnostics, report } = importMusicXml(xmlText, { source: "lick.musicxml" });
```

## 2. What is preserved

- **Positions.** Every `<string>` and `<fret>` pair becomes a fixed position on its note (`@s1f15`). The importer never changes, re-resolves or drops a supplied position (§17.1).
- **Notes without a position stay without one.** The importer does not run the fingering resolver; fingering is resolved later, when an export needs it (§17.2).
- **TAB staves.** MuseScore writes a guitar as a standard staff and a linked TAB staff, with every note on both. The TAB staff's string and fret numbers, and any techniques written only there, are joined to the standard staff's notes by onset and pitch, and the TAB copies are not imported. A TAB note with no partner on the standard staff is reported as `omitted`. A part with only a TAB staff is read from it directly.
- **Pitch spelling.** `<step>`, `<alter>` and `<octave>` are kept as written, then moved to sounding pitch by the part's `<transpose>`: a B-flat clarinet's written D5 is stored as C5, and a guitar written an octave up is stored an octave down with the same letter names. A key signature is read from a part at concert pitch when there is one.
- **Durations.** `<duration>` ÷ (`<divisions>` × 4) as an exact fraction. Tuplets arrive as their real fractions (`1/12`), never rounded.
- **Tuning and capo.** The TAB staff's `<staff-tuning>` and `<capo>` become the part's `strings` when they differ from the instrument's default (§7.3).
- **Voices.** Each (staff, voice) pair of the score is one song voice, numbered in staff then voice order for the whole part. On a two-staff part (a piano), a lower-staff voice joins the upper-staff voice it keeps time with, so a left-hand chord and a right-hand chord struck together are one chord; when the rhythms differ, the hands stay separate voices.

## 3. Mapping

| MusicXML | Song Stencil |
| --- | --- |
| `<part>`, `<part-name>`, `<instrument-sound>`, `<midi-program>` | part `id` (a slug of the name), `name`, `instrument` (section 4) |
| `<divisions>`, `<duration>`, `<backup>`, `<forward>`, `<chord/>` | exact fractions, voices, chords |
| `<time>`, `<key>` | `global`, then meter and key changes |
| `<metronome>`, `<sound tempo>` | `global.tempo`, then tempo changes. A metronome mark wins over `<sound tempo>`; a `<sound tempo>` alone that is within 0.01 of a whole number (MuseScore writes 91.9998 for 92) is rounded and reported |
| rit., rall., accel. words followed by a tempo | a tempo ramp reaching the new tempo at the end of that bar (inferred) |
| `<pitch>`, `<transpose>`, `<rest>` | notes at sounding pitch, rests |
| `<unpitched>` with `<instrument>` | a drum name from that instrument's `<midi-unpitched>` (counted from 1, so 37 is MIDI note 36, `kick`), else from the note's staff position |
| `<tie>`, `<tied>` | `tie` |
| `<technical>`: `<string>`, `<fret>` | fixed position |
| `<technical>`: `<bend>` with `<bend-alter>`, `<pre-bend/>`, `<release/>` | `bend` point list in semitones |
| `<technical>`: `<hammer-on>`, `<pull-off>` | `hammer`, `pull` on the destination note |
| `<slur>` | on a stringed part, between two notes on one string: `hammer` (fret goes up) or `pull` (fret goes down) on the second note, reported as inferred. Otherwise `legato` on every note but the last |
| `<slide>`, `<glissando>` | `slide` on the first note |
| `<technical>`: `<harmonic>`, `<tap>`; x notehead; parenthesised notehead | `harm=natural` or `harm=artificial`, `tap`, `dead`, `ghost` |
| P.M. or palm mute words (with dashes until their stop); let ring words | `pm`, `letring` on the notes they cover |
| `<wavy-line>`, `<vibrato>`, "vib." | `vib` |
| `<articulations>`: staccato, staccatissimo, tenuto, accent, strong accent | `stac`, `stacc`, `ten`, `acc`, `marc` |
| `<fermata>`, `<arpeggiate>`, single-note `<tremolo>`, `<cue/>` | `fermata`, `arp`, `trem`, `cue` |
| `<dynamics>`, `<wedge>` | dynamic marks and hairpins at the next onset of voice 1 (section 5) |
| `<harmony>` | harmony track (section 5) |
| `<lyric>` with `<syllabic>`, `<text>`, `<extend>` | lyric syllables (`begin`/`middle` → trailing `-`) |
| `<repeat>`, `<ending>`, `<segno>`, `<coda>`, D.C., D.S., To Coda, Fine, `<rehearsal>` | unrolled into sections and instances (section 5) |
| `<work-title>`, `<movement-title>`, `<creator>`, `<rights>` | `meta.title`, `composers`, `lyricists`, `copyright` |

Bends: consecutive `<bend>` elements on one note become one point list, starting from 0 unless the first is a pre-bend. `<bend-alter>2</bend-alter>` is `bend=0>2`; that followed by a release is `bend=0>2>0`; a pre-bend of 1 held is `bend=1`. A quarter-tone bend is rounded and more than 8 points are cut to 8; both are reported as `approximated`.

## 4. Choosing each part's instrument

In order, the first that gives an answer:

1. The `<instrument-sound>` id, matched exactly against the instrument list (§7.2).
2. The part name, abbreviation and instrument names, matched against each instrument's names (the longest match wins: "Alto Sax" is `sax.alto`, not `sax.soprano`).
3. A sound id that names an instrument family (`pluck.guitar.steel` is a guitar).
4. The TAB staff's tuning: an exact match with an instrument's tuning, else the number of strings and the lowest string (a low string below C2 is a bass).
5. The General MIDI program.
6. A percussion clef or unpitched notes give `drums.kit` (`percussion` when the name says so); a part with lyrics is a voice; anything else is a `piano`.

A part with lyrics only ever becomes a voice, a part with a TAB staff only a stringed instrument, and a percussion part only a kit. The choice and its reason are reported as `inferred` and recorded in `provenance` at `*/<part>`.

## 5. What the importer decides

- **Playing order.** Repeats and voltas are unrolled, then D.C., D.S., To Coda and Fine (from `<sound>` attributes or from the words). After a jump, repeats are not taken again and only the last ending of each repeat plays.
- **Sections.** The unrolled bars are cut where a rehearsal mark, repeat sign, volta, segno, coda, double bar, To Coda or Fine, or a jump begins or ends a stretch. A pickup opens its section with the bar after it, and a D.C. back to the start plays it as the pickup again (§5.5). A tie or hairpin that runs on into the next bar keeps a rehearsal mark or double bar from cutting there; at a repeat sign the cut is made and the tie is left off. Identical stretches become one section with several instances, and consecutive identical instances one instance with `repeat`.
- **Variations of a section.** Lyrics that differ between passes become a `lyrics` override on the later instance. A stretch whose rehearsal mark numbers it ("Chorus 2" after "Chorus 1", as Song Stencil's own MusicXML export writes them) and that differs only in some part bars becomes an instance of the first with `replace` overrides; its section is named "Chorus". Any other stretch that differs is a section of its own, named after its rehearsal mark with a number added when the name is taken ("Verse (2)").
- **Names.** Rehearsal marks name sections. A stretch without one is named `Section A`, `Section B` and so on, and reported.
- **Meter, key and tempo.** A change on a section's first beat is set on the instance that brings it (§8.3), so a section reached again after a jump is still the same section. A change inside a section is a section event.
- **Harmony.** A chord symbol lasts until the next one: a bar without `<harmony>` keeps the chord in effect, and bars before the first chord symbol are `N.C.`. Each `<harmony>` is spelled as the Song Stencil chord with the same chord tones, worked out from its `<kind>` and `<degree>` elements (MusicXML numbers degrees from the dominant chord: degree 7 is the minor seventh). MuseScore's "7sus" (suspended fourth with an added 7) is `C7sus4`. A chord with no exact spelling becomes the nearest one and is reported as `approximated`.
- **Lyrics.** Lyrics are read from voice 1. On the second pass of a repeat the importer takes `<lyric number="2">`, and so on; when that verse does not exist it takes the first. A sung note without a syllable (a melisma or a note left without words) gets `_`.
- **Dynamics.** A mark lands on the next onset of voice 1 in the bar; one that falls between onsets is reported. A `<wedge>` that stops with no dynamic gets the next level up (crescendo) or down (diminuendo) as its target, reported as inferred. Levels outside `pp`…`fff` map to the nearest (`pppp` → `pp`, `fp` → `f`, `sfp` → `sfz`) and are reported as `approximated`.
- **Completion.** A voice that ends early is completed with rests and reported. A tie that does not reach a note of the same pitch at the start of the next bar played, in the same voice, is left off; so is a hairpin with no ending dynamic within its section. Both are reported as `omitted`.
- **Tempo.** When the file gives none, 120 quarter notes per minute is used, reported and recorded in `provenance`.

The importer then validates the song. If an error remains, the song is saved with `meta.draft: true`, and the report says so.

### Check, do not repair

- A supplied position that does not produce the note's pitch with the imported tuning and capo is kept as written. The song fails validation with `E-POSITION` at that note, and the import is a draft. Usual cause: the TAB staff's tuning or capo was not exported, or was changed after the notes were entered.
- A bar with more notes than the meter is not truncated: it fails with `E-BAR-SUM` and the import is a draft.

## 6. What the report lists

The conversion report (§22, [cli.md](cli.md) section 5) has `"direction": "import"` and one entry for each kind of inference and omission, grouped by path. Paths name the source: `measure 12/lead` for a bar of a part, `*/lead` for a whole part, `song` for the score.

| Category | The importer reports |
| --- | --- |
| `inferred` | Each part's instrument and why. Repeats unrolled. Section names made up. Sections reused through a numbered rehearsal mark. A TAB staff joined to its standard staff, lower-staff voices joined to upper ones. Slurs read as hammer-ons or pull-offs. Voices completed with rests. Hairpin targets. Rit. and accel. as ramps. The tempo when there is none. How harmony was carried. A draft |
| `approximated` | Rounded `<sound tempo>`. Chord symbols with no exact spelling. Dynamics outside `pp`…`fff`. Quarter-tone pitches and bends. Bends of more than 8 points. A compound meter such as 3+2/8. A dynamic placed at the next onset |
| `omitted` | Each kind of element not imported, once, with a count: pedal marks, fingering numbers, ornaments other than tremolo and vibrato, `<play>`, layout. TAB notes with no partner. Ties and hairpins left off. Techniques written on an instrument without strings |

Supplied positions are not reported: they are preserved, which is the absence of an exception. The `summary` object counts them so a reader can see none was lost:

```json
"summary": { "parts": 1, "sections": 1, "instances": 1, "bars": 2, "notes": 5, "positionsSupplied": 5, "positionsPreserved": 5, "techniques": { "pull": 1 } }
```

Each inferred value also has a `provenance` entry with `"author": "import:musicxml"` (§4.3).

## 7. Fixtures

Each directory under [`fixtures/musicxml-import/`](../fixtures/musicxml-import/) holds `input.musicxml` and the importer's expected song, report and validation result (`expected.songstencil.json`, `expected.report.json`, `expected.diagnostics.json`). `node scripts/import-fixtures.mjs` regenerates the expected files and `--check` compares them; [`packages/core/test/import.test.mjs`](../packages/core/test/import.test.mjs) runs every fixture, imports each twice to prove the output is byte-identical, and checks the points below.

| Fixture | What it proves |
| --- | --- |
| `musescore-guitar-lick` | A real MuseScore 3.2.3 export of the §23 lick, with `source.mscz` and the compressed `input.mxl`; [SOURCE.md](../fixtures/musicxml-import/musescore-guitar-lick/SOURCE.md) says exactly how it was made. The five positions arrive unchanged (`s1f12`, `s1f15`, `s1f12`, `s1f10`, `s2f12`); the written pitches arrive as the sounding E5 G5 E5 D5 B4; the slur becomes a pull-off on the D5; the `.mxl` gives the same song; `summary` shows 5 positions supplied and 5 preserved |
| `musescore-mismatched-fret` | The same export with the D5's fret changed to 11: the position is kept, the song is a draft, and validation reports `E-POSITION` at that note |
| `guitar-techniques` | Hand-written: a bend and release, a held pre-bend, hammer-on, pull-off, vibrato, palm mute with dashes, slide, natural harmonic, dead note, an accented chord let ring |
| `song-form` | Hand-written: a pickup, a repeat with first and second endings, two verses of lyrics, Fine and D.C. al Fine, a key, meter and tempo change, a hairpin, chord symbols including a slash chord and a 7sus |
| `band-score` | Hand-written: a B-flat clarinet, a bass written an octave up, a two-staff piano with two right-hand voices, a drum kit of unpitched notes |

The tests also export every example to MusicXML, import it and export again, and require the second MusicXML to equal the first; and they export a set of transposing and octave instruments (trumpet, alto sax, horn, mandola, glockenspiel, double bass, clarinet, viola) and require each to come back as the same instrument with the same sounding pitches.

## 8. Known limits

- **MuseScore 3.2.3 does not export bends.** The bend in the fixture's score is lost before the importer sees it; bends are proved by the hand-written fixture. A MuseScore Studio 4 export with a bend entered in the window is still wanted.
- **Positions the resolver chose come back fixed.** Song Stencil's MusicXML export writes a TAB staff with the resolver's positions; MusicXML cannot say a position was automatic, so an export → import round trip fixes them.
- **Lyric line breaks** (`/`, `//`) are not in MusicXML and are not recovered.
- **A section's pickup plays on every instance** (§5.5). When a repeat goes back to a bar that had a pickup the first time, the importer cannot put the pickup on the repeated pass (in the score it is the last beat of the bar before); that pass becomes a section of its own.
- **Ties into a volta** are left off at the repeat sign, because the bar after the tie depends on the pass.
- **Not read:** trills and other ornaments, pedal marks, fingering numbers, figured bass, and the difference between slashed and unslashed grace notes (both become `grace`). Each is counted under `omitted`. Octave lines need nothing: MusicXML pitches already sound where they are written.
