# Examples

Each example is a Song Stencil source file and everything generated from it by the reference implementation (`songstencil` 0.1.0). Nothing under `generated/` is edited by hand.

| Example | What it shows |
| --- | --- |
| [first-song/](first-song/) | Four bars of voice and strummed acoustic guitar ("Morning Light", from the [README](../README.md)): source, MIDI, audio, score image, MusicXML, PDF, chord chart, lyric sheet and tab |
| [hold-the-line/](hold-the-line/) | The complete ten-bar example of [§23](../spec/songstencil-0.1.md#23-complete-example), every export with its conversion report, and listening notes |
| [final-chorus-edit/](final-chorus-edit/) | One operation batch that corrects both choruses through the shared section, while chorus 2's own ending and the locked solo survive |
| [draft-export/](draft-export/) | A partial export of two finished parts from an unfinished draft, with its gaps reported separately and the failures that still apply |

The one-bar song of §1.5 stays a parser smoke test in [`fixtures/core/three-notes`](../fixtures/core/three-notes/).

## Regenerating

From the repository root:

```bash
npm ci
npm run build
npm run examples          # regenerate everything under examples/*/generated/
npm run examples:check    # rebuild the deterministic outputs in a temporary directory and compare
```

The script is [`scripts/build-examples.mjs`](../scripts/build-examples.mjs). It drives the `songstencil` CLI for every output, so each example's `generated/commands.txt` holds the exact commands, their messages and their exit codes. It also checks what each example is meant to show (for instance, that the locked solo is identical before and after the edit) and fails if that no longer holds.

### Tools and versions

| Output | Made by | Version | Command (run by the script) |
| --- | --- | --- | --- |
| `.mid`, `.musicxml`, `.chart.txt`, `.lyrics.txt`, `.tab.txt`, `*.report.json`, `.resolved.txt` | `songstencil` (this repository) | 0.1.0 | `songstencil export <song> --to <format> --out generated` |
| `.midi-events.json` | `decodeMidi` from the `songstencil` library | 0.1.0 | — |
| `.pdf`, `.png` score | MuseScore | 3.2.3 (Ubuntu 24.04 package `musescore3`) | `mscore3 -o <name>.pdf <name>.musicxml` and `mscore3 -r 150 -T 20 -o <name>.png <name>.musicxml`, with `QT_QPA_PLATFORM=offscreen` |
| `.mp3` audio | FluidSynth with the FluidR3 GM SoundFont, encoded by ffmpeg (LAME) | FluidSynth 2.3.4, FluidR3_GM 3.1 (`fluid-soundfont-gm` 3.1-5.3), ffmpeg 6.1.1 | `fluidsynth -ni -q -g 0.6 -r 44100 -F <name>.wav FluidR3_GM.sf2 <name>.mid`, then `ffmpeg -i <name>.wav -af silenceremove=… -codec:a libmp3lame -qscale:a 5 <name>.mp3` |

On Ubuntu 24.04: `sudo apt-get install musescore3 fluidsynth fluid-soundfont-gm ffmpeg`. Set `SONGSTENCIL_MSCORE` or `SONGSTENCIL_SOUNDFONT` to use another MuseScore binary or SoundFont.

### What CI compares

The MIDI files, decoded MIDI events, MusicXML, text exports, reports, resolved listings and transcripts are deterministic: `npm run examples:check` rebuilds them and requires every byte to match the committed copy, and the MIDI comparison is also made on the decoded event lists so a difference shows up as readable events. PDF, PNG and MP3 files depend on the notation program, synthesizer and encoder versions and are not compared byte for byte; the check requires that each MIDI file has its audio and each MusicXML file its PDF and score image. Regenerate them with the tool versions above whenever the music changes.

### Known differences in the rendered scores

- **TAB positions of single notes.** MuseScore 3.2.3 keeps the string and fret of chord notes from the MusicXML, but places single notes on a string of its own choosing. In `hold-the-line.pdf` the vibrato B4 at the end of the lead lick is printed as fret 7 on string 1; the source, the MusicXML (`<string>2</string><fret>12</fret>`), the tab text and the MIDI all have string 2, fret 12. Newer MuseScore versions read the MusicXML position.
- **Bends** appear as fret numbers only in the PDF; the MusicXML carries `<bend><bend-alter>2</bend-alter></bend>`.
- **Strummed chords** are printed as the held voicing, as the conversion report says; the strum pattern is a render rule heard in the audio.

## Rights

The example songs and everything generated from them are covered by [LICENSING.md](../LICENSING.md). The rendered scores embed MuseScore's fonts and the audio embeds FluidR3 GM samples; both are listed in the third-party asset register there.
