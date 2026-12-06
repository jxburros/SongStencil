# Hold the Line (§23)

The complete ten-bar example of [§23 of the specification](../../spec/songstencil-0.1.md#23-complete-example), unchanged: three parts, four sections, six instances, strummed chords from patterns and voicings, a fingered lead lick with a bend and a pull-off, a second verse through a lyrics override, a chorus 2 override that changes melody and words together, and a ritardando. Composer: Jeffrey X Guntly.

![First page of the Hold the Line score: vocals with lyrics, lead guitar and acoustic guitar with TAB](generated/hold-the-line.png)

[Listen (MP3, 30 s)](generated/hold-the-line.mp3) · [PDF score](generated/hold-the-line.pdf) · [MusicXML](generated/hold-the-line.musicxml)

## Listening notes

Times are from the start of [hold-the-line.mp3](generated/hold-the-line.mp3) and match the MIDI file (92 bpm, one 4/4 bar = 2.61 s until the ramp). The vocal line is played by a placeholder sound (General MIDI "choir aahs"), so the words themselves are not sung; listen for the notes they sit on.

| Time | Bar | What to listen for |
| --- | --- | --- |
| 0:00 | 1, intro | Em strummed with `strum8`: down, down-up, up, down-up eighth notes, each stroke spread low to high (down) or high to low (up) |
| 0:02.6 | 2, verse 1 | Voice enters on beat 2; guitar drops to *mp* |
| 0:07.8 | 4, chorus 1 | Guitar up to *f* |
| **0:11.1** | **5, chorus 1** | **The bend.** Lead guitar, beat 2: G5 at the 15th fret of string 1 bent up a whole step and held, against E5 a beat before it. Then E5, the pull-off D5, and B4 with vibrato on string 2. Only string 1's MIDI channel carries the bend, so nothing else in the guitar moves |
| **0:13.0** | **6, verse 2** | **Changed lyric, same melody.** Verse 2 sings "Count the hours / till it ends" through a lyrics override: the notes are identical to verse 1 (compare 0:02.6), as the score and lyric sheet show |
| 0:18.3 | 8, chorus 2 | Guitar at *ff* (override 0) |
| **0:20.9** | **9, chorus 2** | **Changed lyric and melody together.** "right now": a half-note B4 and then a new D5 on beat 3 at 0:22.2, where chorus 1 held B4 for three beats on "now". The lead lick and its bend repeat at 0:21.5, unchanged, because the solo lives in the shared, locked section |
| **0:24.8** | **10, outro** | **The final tempo ramp.** Beats 1–2 at 92 bpm; from beat 3 the tempo falls to 80 bpm in eight 1/16-note steps (written as tempo events at 0:24.8, 0:24.9, 0:25.1 … 0:26.0) while the lead's B4 rings with vibrato and the guitar strums Em at *p* |

## Files

| File | What it is |
| --- | --- |
| [hold-the-line.songstencil.json](hold-the-line.songstencil.json) | The §23 source, byte for byte as printed in the specification |
| [generated/hold-the-line.mid](generated/hold-the-line.mid), [.midi-events.json](generated/hold-the-line.midi-events.json), [.midi.report.json](generated/hold-the-line.midi.report.json) | One MIDI file, its decoded events and its conversion report. Track 0 holds tempo, meter, key and markers `Intro`, `Verse 1`, `Chorus 1`, `Verse 2`, `Chorus 2`, `Outro` |
| [generated/parts/](generated/parts/) | `--split parts`: one MIDI file per part, each with the conductor track, plus one report |
| [generated/hold-the-line.musicxml](generated/hold-the-line.musicxml), [.musicxml.report.json](generated/hold-the-line.musicxml.report.json) | Editable score |
| [generated/hold-the-line.pdf](generated/hold-the-line.pdf), [.png](generated/hold-the-line.png) | The MusicXML rendered by MuseScore 3.2.3 (page one as the image) |
| [generated/hold-the-line.chart.txt](generated/hold-the-line.chart.txt) | Chord-and-lyric chart, with Roman numerals per section |
| [generated/hold-the-line.lyrics.txt](generated/hold-the-line.lyrics.txt) | Lyric sheet |
| [generated/hold-the-line.tab.txt](generated/hold-the-line.tab.txt) | Tab for the lead and acoustic guitars |
| [generated/hold-the-line.mp3](generated/hold-the-line.mp3) | Audio preview |
| [generated/hold-the-line.resolved.txt](generated/hold-the-line.resolved.txt) | The resolved song, bar by bar, with lyrics, voicings and the overrides that apply |
| [generated/commands.txt](generated/commands.txt) | Commands and their output |

## Checked against the resolved song

- **Section order.** intro.1, verse.1, chorus.1, verse.2, chorus.2, outro.1, as in the §23.2 layout table: the same order appears as MIDI markers, rehearsal marks, chart and lyric-sheet sections, and in `hold-the-line.resolved.txt`.
- **Syllables.** Verse bars have three and three sung notes and syllables; chorus 1 has two and one; chorus 2 bar 2 has two notes (B4, D5) for `right now`. The chart puts each chord before the syllable it falls on: `[D]right [Em]now`, where the Em on beat 3 lands on "now".
- **Fingerings.** The lead positions come from the source (`s1f12`, `s1f15`, `s1f12`, `s1f10`, `s2f12`); the tab writes them as `12 15b17 12 p10` on the E string and `12~` on the B string. The acoustic voicings are the four in `definitions.voicings`, listed in every report as "chosen from definitions". The rendered PDF shows one difference, explained in [examples/README.md](../README.md#known-differences-in-the-rendered-scores).
- **Reports.** The MIDI report records the ramp as approximated by 1/16 steps, the pitch-bend range and per-string channels as requiring setup, and the voice program as a placeholder.
