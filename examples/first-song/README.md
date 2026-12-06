# First song: "Morning Light"

Four bars of original voice and strummed acoustic guitar in G major at 84 bpm. This is the example in the repository [README](../../README.md).

![Score of Morning Light: four bars of melody over strummed G, Em, C and D chords, with guitar tab](generated/morning-light.png)

[Listen (MP3, 15 s)](generated/morning-light.mp3) · [PDF score](generated/morning-light.pdf)

| File | What it is |
| --- | --- |
| [morning-light.songstencil.json](morning-light.songstencil.json) | The source, in canonical form |
| [generated/morning-light.mid](generated/morning-light.mid) | Type 1 MIDI: conductor track, vocals (placeholder sound), acoustic guitar strummed with `strum8` on per-string channels |
| [generated/morning-light.midi-events.json](generated/morning-light.midi-events.json) | The MIDI file decoded, one event per line |
| [generated/morning-light.mp3](generated/morning-light.mp3) | Audio preview of the MIDI file |
| [generated/morning-light.musicxml](generated/morning-light.musicxml) | Editable score: vocal staff with lyrics, guitar notation and TAB staves, chord symbols |
| [generated/morning-light.pdf](generated/morning-light.pdf), [.png](generated/morning-light.png) | The MusicXML rendered by MuseScore 3.2.3 |
| [generated/morning-light.chart.txt](generated/morning-light.chart.txt) | Chord-and-lyric chart (ChordPro) |
| [generated/morning-light.lyrics.txt](generated/morning-light.lyrics.txt) | Lyric sheet |
| [generated/morning-light.tab.txt](generated/morning-light.tab.txt) | Guitar tab |
| `generated/*.report.json` | The conversion report for each export (§22) |
| [generated/morning-light.resolved.txt](generated/morning-light.resolved.txt) | `songstencil resolve` listing: what every part plays in every bar |
| [generated/commands.txt](generated/commands.txt) | The commands that made these files, with their output |

## Checked against the resolved song

- **Syllables.** Bar 1 has three sung notes after the rest and three syllables (`Morn- ing light`); bars 2 and 3 have three each; bar 4 has one note and one syllable (`gold`). The chart joins `Morn-` `ing` into "Morning" and `it-` `self` into "itself"; the score shows them hyphenated under their notes.
- **Fingerings.** The tab and the TAB staff use the four voicings defined in the file: G-open `320003`, Em-open `022000`, C-open `x32010`, D-open `xx0232` (low to high). The conversion report lists each as "chosen from definitions".
- **Section order.** One instance, `verse.1`: one rehearsal mark, one MIDI marker (`Verse`), one chart section.

Regenerate with `npm run examples` from the repository root (see [examples/README.md](../README.md)).
