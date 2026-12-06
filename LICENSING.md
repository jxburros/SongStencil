# Licensing and example rights

This repository holds three kinds of work, and each has its own terms. This file says which terms apply to what, and what must be recorded before a recording, font or rendered sample is added.

> **Draft — to be confirmed by the copyright holder.** The MIT terms for code are already in [LICENSE](LICENSE). The terms below for the specification and the example music are a proposed default and take effect only once the copyright holder confirms them. Until then, treat the specification and examples as all rights reserved.

## Summary

| Work | Where | Terms | SPDX |
| --- | --- | --- | --- |
| Implementation: source code, build scripts, test harness | `packages/`, `scripts/`, `.github/` | MIT License, see [LICENSE](LICENSE) | `MIT` |
| JSON Schema, default voicing table and conformance fixtures | `spec/*.schema.json`, `spec/voicings-*.json`, `fixtures/` | MIT License, so they can be bundled into any implementation | `MIT` |
| Specification text and companion documents | `spec/*.md`, `README.md`, `SUPPORT.md`, other documentation | Creative Commons Attribution 4.0 International (proposed) | `CC-BY-4.0` |
| Example music: compositions, lyrics, song files and everything generated from them | `examples/`, songs embedded in the specification and README | Creative Commons Attribution 4.0 International (proposed) | `CC-BY-4.0` |
| Third-party material | wherever it sits | Its own licence, recorded in the register below | per item |

CC BY 4.0: <https://creativecommons.org/licenses/by/4.0/legalcode>

## The format itself

Anyone may read, write, implement and extend the Song Stencil format, in open or closed software, without asking permission and without a licence from this project. The terms above cover the text of the specification and the files in this repository, not the idea of the format or the songs you write in it. A song you write in Song Stencil is yours.

To avoid confusing users, an implementation should claim conformance to a named specification version only for the features it passes fixtures for (see [SUPPORT.md](SUPPORT.md)).

## Specification

When the proposed terms are confirmed, you may copy, redistribute and adapt the specification text for any purpose, provided you credit "Song Stencil specification" with the version, link to this repository and say whether you changed it. A modified specification must not be presented as the official one.

## Example music

The example songs exist so that people can test implementations, publish comparisons and learn the format. That covers:

- the song files themselves (`*.songstencil.json`),
- the underlying compositions and lyrics,
- outputs generated from them: MIDI, MusicXML, PDF and image scores, tab, chord charts, lyric sheets, and audio previews.

When the proposed terms are confirmed, all of these may be redistributed and adapted with credit to the composer named in the file's `meta.composers` (or, if absent, "Song Stencil examples") and a link to this repository.

A `meta.copyright` string inside a song file is part of that song's data and describes that song. The specification's examples show the field in use; this file, not the example value, states the terms for material in this repository.

Examples shipped here must be original to their contributor or already cleared for these terms. Do not add arrangements, transcriptions or lyrics of existing commercial songs, even short excerpts.

## Recordings, fonts and rendered samples

Generated outputs often embed someone else's work. A rendered score embeds glyphs from a music font; an audio preview embeds samples from a soundfont or virtual instrument; a reference recording embeds a performance. Before any such file is committed:

1. **Record it** in the register below: path, what it contains, who made it, the tool and version that produced it, and the licence of each embedded third-party component.
2. **Check redistribution.** Only add files whose embedded components allow redistribution of the rendered result. Fonts under the SIL Open Font License generally allow embedding in documents and images; verify the specific font. Many commercial sample libraries do not allow redistributing isolated or lightly processed samples; check the library's licence before publishing audio rendered with it.
3. **Credit performers and engineers** for anything recorded by a person, with their agreement to these terms.
4. **Do not ship the fonts or sample libraries themselves** unless their licence permits it and its full text is added next to them.
5. **Keep the regeneration command** with the example, so the file can be rebuilt with a different font or instrument if terms change.

Recordings made in a DAW during studio acceptance tests may reveal a patch or plug-in; note the product and version in the listening notes, and publish only audio the product's licence allows.

### Third-party asset register

No recordings, fonts or sample libraries are shipped as such. The rendered scores and audio previews under `examples/*/generated/` embed the components below. Each is regenerated by `npm run examples` (see [examples/README.md](examples/README.md)), which names the tool versions.

| Path | Contents | Made by / with | Embedded third-party components | Licence |
| --- | --- | --- | --- | --- |
| `examples/*/generated/*.pdf`, `*.png` | Scores rendered from the exported MusicXML | `songstencil` 0.1.0 and MuseScore 3.2.3 (Ubuntu 24.04 `musescore3`) | Fonts embedded in the PDF and drawn in the PNG: MScore (MuseScore's notation font); Bravura Text (Steinberg Media Technologies); FreeSerif and FreeSerif Bold (GNU FreeFont) | MScore: GPL-3.0-or-later with the font exception (and OFL-1.1 as distributed with MuseScore); Bravura Text: OFL-1.1; FreeSerif: GPL-3.0-or-later with the font exception. The font exception and the OFL allow embedding the fonts in documents and images; the documents themselves are not covered by those licences |
| `examples/*/generated/*.mp3` | Audio previews rendered from the exported MIDI | `songstencil` 0.1.0, FluidSynth 2.3.4, ffmpeg 6.1.1 with LAME | Samples from the FluidR3 GM SoundFont 3.1 (Frank Wen and contributors; Ubuntu package `fluid-soundfont-gm` 3.1-5.3) | MIT (FluidR3 GM). The audio is a rendering, not a copy of the SoundFont, and the MIT licence permits redistribution either way |

The SoundFont and fonts themselves are not in the repository.

## Credits

| Work | Credit |
| --- | --- |
| Song Stencil specification v0.1 (draft) | Jeffrey Guntly |
| "Three Notes" (specification §1.5) | Song Stencil examples |
| "Hold the Line (spec example)" (specification §23) | Jeffrey X Guntly, composer |
| "Morning Light" (README, `examples/first-song`) | Song Stencil examples |
| "Late Shift" (`examples/draft-export`) | Song Stencil examples |

## Contributions

By contributing you agree that your contribution is provided under the terms in the summary table for the kind of work it is: code, schema and fixtures under MIT; specification text and example music under the terms above once confirmed. Contribute only material you have the right to license this way. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Open decisions

- Confirm or replace CC BY 4.0 for the specification text.
- Confirm or replace CC BY 4.0 for the example music. CC0 is the alternative if the examples should be usable with no attribution at all, for instance inside other projects' test suites.
- [LICENSE](LICENSE) names the copyright holder as "Jeffrey". Confirm the full legal name or entity that should appear there and in the credits above.
