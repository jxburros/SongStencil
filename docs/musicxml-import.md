# MusicXML import

MusicXML is how a part written in MuseScore gets into Song Stencil (§22.3): export MusicXML from MuseScore, import it, and the result is a song file with the same notes, the same string and fret positions and the same techniques. This document says what the importer must preserve, what it must report, and what the fixture that proves it has to contain.

> **Status: planned.** No importer exists, and the MuseScore fixture is not checked in: it has to be exported from MuseScore by a person. MuseScore could not be installed in the environment these documents were written in, and a hand-written stand-in would not test what MuseScore really writes. Section references (§n) point to the [specification](../spec/songstencil-0.1.md).

## 1. The command

```bash
songstencil import lick.musicxml
```

This writes `lick.songstencil.json` and `lick.import.report.json` next to the input ([cli.md](cli.md)). Uncompressed `.musicxml` and `.xml` files are read; compressed `.mxl` is read by unpacking its root file.

The result is one of:

- a complete song that validates, or
- a draft (`meta.draft: true`) with every missing piece listed, when the source cannot be made complete without guessing music (§22).

The importer never returns a file that claims to be complete and is not.

## 2. Rules

### Preserve what was supplied

- **Positions.** Every `<string>` and `<fret>` pair under `<notations><technical>` becomes a fixed position on its note (`@s1f15`, `"auto": false`). The importer never changes, re-resolves or drops a supplied position, even when another fingering would be easier (§17.1).
- **Notes without a position stay without one.** The importer does not run the fingering resolver. Fingering is resolved later, in a derived model, when an export needs it (§17.2).
- **Pitch spelling.** `<step>`, `<alter>` and `<octave>` are kept as written, then moved to sounding pitch by the part's `<transpose>` (§2 rule 3). A guitar part written an octave up is stored an octave down, with the same letter names.
- **Durations.** `<duration>` ÷ (`<divisions>` × 4) is taken as an exact fraction. Tuplets arrive as their real fractions (`1/12`), never as rounded values.
- **Tuning and capo.** The tab staff's `<staff-tuning>` and `<capo>` become the part's `strings` (§7.3).
- **Everything unmapped.** An element with no Song Stencil meaning is kept in `x-musicxml` on the nearest object so a round trip can restore it (§22.3), and reported as `omitted`.

### Check, do not repair

- A supplied position that does not produce the note's pitch with the imported tuning and capo is kept as written. The song fails validation with `E-POSITION` at that note, and the import is a draft. Usual cause: the tab staff's tuning or capo was not exported or was changed after the notes were entered.
- A bar with fewer notes than the meter is padded with rests and reported (§22.3). A bar with more is not truncated: it fails with `E-BAR-SUM` and the import is a draft.

### Mapping

The element table is in §22.3. For the handoff the importer must handle at least:

| MusicXML | Song Stencil |
| --- | --- |
| `<part>`, `<part-name>`, instrument sound | part `id`, `name`, `instrument` |
| `<divisions>`, `<duration>`, `<time-modification>` | exact fractions |
| `<time>`, `<key>`, `<sound tempo>` / `<metronome>` | `global`, then section events for changes |
| `<pitch>`, `<transpose>`, `<rest>`, `<chord/>` | notes at sounding pitch, rests, chords |
| `<tie>` | `tie` |
| `<voice>`, `<backup>`, `<forward>` | voices |
| `<technical>`: `<string>`, `<fret>` | fixed positions |
| `<technical>`: `<bend>` with `<bend-alter>`, `<pre-bend/>`, `<release/>` | `bend` point list in semitones |
| `<technical>`: `<hammer-on>`, `<pull-off>` | `hammer`, `pull` on the destination note |
| `<slide>` | `slide` |
| Palm mute, let ring, vibrato | `pm`, `letring`, `vib`. How MuseScore writes each of these must be read from the fixture export, not assumed |
| `<harmony>` | harmony track |
| `<lyric>`, `<syllabic>`, `<text>` | lyric syllables |
| `<rehearsal>`, `<repeat>`, `<ending>` | sections and instances |

Bends: consecutive `<bend>` elements on one note become one point list, starting from 0 unless the first is a pre-bend. `<bend-alter>2</bend-alter>` is `bend=0>2`; that followed by a release is `bend=0>2>0`; a pre-bend of 2 held is `bend=2`. More than 8 points cannot be written (§11.2); the note keeps its first 8 and the entry is reported as `approximated`.

## 3. What the report lists

The conversion report (§22, [cli.md](cli.md) section 5) has one entry for each inference and each omission. Nothing the importer decided on its own is left out.

| Category | The importer reports |
| --- | --- |
| `inferred` | The instrument id chosen for each part. The key's mode when `<mode>` is absent. The tempo when the file has none (120 is used). Section boundaries and names when there are no rehearsal marks (one section named from the part or title). Sections merged because their bars were identical. Bars padded with rests. Harmony bars filled with `N.C.` because the file has no `<harmony>` there |
| `approximated` | A bend with more than 8 points. A technique mapped to the nearest Song Stencil technique |
| `omitted` | Every element kept in `x-musicxml` and not used: layout, beaming, stems, fingering numbers, text directions, ornaments with no v0.1 name |
| `requires-setup` | Not used by import |

Each inferred value in the song also gets a `provenance` entry with `"author": "import:musicxml"` (§4.3), so a later reader can tell a guess from something the composer wrote.

Supplied positions are not reported: they are preserved, which is the absence of an exception. The report does state how many notes carried positions and how many did not, in a `summary` object, so the fixture can assert that none was lost:

```json
"summary": { "notes": 5, "positionsSupplied": 5, "positionsPreserved": 5, "techniques": { "bend": 1, "pull": 1, "vib": 1 } }
```

## 4. The MuseScore fixture

Directory: `fixtures/musicxml-import/musescore-guitar-lick/`.

| File | Content |
| --- | --- |
| `source.mscz` | The MuseScore score the export was made from |
| `input.musicxml` | The uncompressed MusicXML export, unedited |
| `SOURCE.md` | MuseScore version and build, operating system, export date, the menu path used, and the rights statement for the music |
| `expected.songstencil.json` | The imported song, canonical form |
| `expected.report.json` | The conversion report |
| `expected.diagnostics.json` | Validation result of the imported song (no errors) |

### What the score must contain

Keep it to two bars so a person can check every element by eye. The lead lick from §23 is the model:

```
bar 1   R
bar 2   E5:1/4@s1f12 G5:1/4(bend=0>2)@s1f15 E5:1/8@s1f12 D5:1/8(pull)@s1f10 B4:1/4(vib)@s2f12
```

Requirements:

1. One electric guitar part with a standard staff linked to a tab staff, standard tuning, no capo.
2. Every note entered on the tab staff, so the export carries `<string>` and `<fret>` for each one.
3. At least one bend (a full-step bend on the G5) and one other technique (the pull-off to D5). Vibrato on the last note is wanted but may be dropped if MuseScore does not export it.
4. Key signature E minor, 4/4, tempo 92.
5. Original music, cleared under the terms in [LICENSING.md](../LICENSING.md). The §23 lick is the project's own.

### How to produce it

1. Create the score in MuseScore Studio with the requirements above.
2. Save it as `source.mscz`.
3. File → Export → MusicXML, uncompressed (`.musicxml`). Do not open or edit the result.
4. Record the MuseScore version (Help → About) and the other facts in `SOURCE.md`.
5. Check by eye that `input.musicxml` contains a `<string>` and `<fret>` for each of the five notes and a `<bend>` on the G5. If MuseScore wrote a technique differently from the table in section 2, note it in `SOURCE.md` and update this document.

### What the fixture asserts

- All five supplied positions arrive unchanged and fixed: `s1f12`, `s1f15`, `s1f12`, `s1f10`, `s2f12`.
- The guitar's written pitches (an octave above sounding) arrive as the sounding pitches E5, G5, E5, D5, B4.
- The bend is `bend=0>2` on the G5 and the pull-off is on the D5.
- The imported song validates with no errors.
- The report lists each inference (at least the section name and the instrument id) and each omitted element, and its `summary` shows 5 positions supplied and 5 preserved.
- Importing twice gives byte-identical output.

A second, small fixture covers the failure side: the same file with one `<fret>` edited so it no longer matches its pitch. Expected: the position is kept as written, the song is a draft, and validation reports `E-POSITION` at that note.

## 5. What the specification fixes and what is left open

Specified in §22.3: supplied positions are fixed and never changed; import does not run the fingering resolver; a position that contradicts its pitch is kept and makes a draft; an overfull bar makes a draft; tempo 120 and `N.C.` as reported defaults; `import:musicxml` as the provenance author. The report's optional `summary` object is in §22.

Still open:

- **The fixture itself.** Section 4 says how to make it. Until a real export is checked in, the mapping of palm mute, let ring and vibrato in section 2 is unverified, and the checklist item stays open.
- **How sections are found** when a score has repeats and no rehearsal marks. §22.3 gives the principle (unroll, then merge identical stretches) and no tie-break for where a stretch starts.
