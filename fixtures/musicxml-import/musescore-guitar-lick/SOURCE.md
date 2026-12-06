# Source of this fixture

| | |
| --- | --- |
| Program | MuseScore 3.2.3 (`mscore3`, package 3.2.3+dfsg2-16build5, build d2d863f) |
| Operating system | Ubuntu 24.04.5 LTS, amd64, headless (`QT_QPA_PLATFORM=offscreen`) |
| Date | 2026-12-06 |
| How it was exported | `mscore3 -o input.musicxml source.mscz` (the command-line equivalent of File → Export → MusicXML, uncompressed) |
| Music | The lead lick of §23, the project's own material (see [LICENSING.md](../../../LICENSING.md)) |

## How the score was made

This is not a score a person entered in the MuseScore window, which [docs/musicxml-import.md](../../../docs/musicxml-import.md) section 4 asks for. It was made in a cloud session that had MuseScore but no screen:

1. The §23 lick was exported with `songstencil export --to musicxml` and opened in MuseScore 3.2.3, which saved it as a score with a standard staff and a linked TAB staff.
2. Three edits were made to the score's `.mscx` text, because they could not be entered without the window: a full-step `Bend` on the G5, a slur from the E5 to the D5 (how MuseScore 3 enters a pull-off), and the B4 moved to string 2, fret 12. The result is `source.mscz`.
3. MuseScore exported `input.musicxml` from `source.mscz` with the command above, and `input.mxl` (compressed) with `mscore3 -o input.mxl source.mscz`. Neither file is edited. Both must import to the same song.

## What MuseScore 3.2.3 wrote

- Two staves: staff 1 standard notation (voice 1, no positions) and staff 2 TAB (voice 5) with `<string>` and `<fret>` on every note. Every note appears on both staves.
- **No `<bend>`.** MuseScore 3.2.3 does not export bends to MusicXML, so the bend in the score is lost before the importer sees it. Bends are covered by the hand-written `guitar-techniques` fixture instead.
- The pull-off as a `<slur>` on both staves, not as `<pull-off>`. The importer reads a slur between two notes on one string as a hammer-on or pull-off by the direction of the frets, and reports that as inferred.
- No vibrato, palm mute or let ring: the score has none.
- `<sound tempo="91.9998"/>` beside a metronome mark of 92. The importer takes the metronome mark.

Still wanted: an export from a current MuseScore Studio (4.x) with the bend entered in the window.
