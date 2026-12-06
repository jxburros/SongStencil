# Song Stencil repository checklist

Use this list to assemble the repository and decide when to mark a capability supported. A box is ticked only when the work exists in the repository with a reproducible example or check; the note after it says where. A feature described in the draft still needs an implementation and a reproducible example.

## Repository foundation

- [ ] README.md — explain the language in one paragraph. Put four bars of source beside a score image and playable audio. Give one install command and one command each to validate, resolve and export the example.
- [ ] spec/ — publish the full versioned specification, JSON Schema, compact syntax and edit-path cheat sheet, and migration notes for prototype files.
- [ ] Maintain a support table with separate columns for parsing, validation, playback, import and export. Link each supported claim to a passing fixture. Mark proposed features explicitly.
- [ ] LICENSE and example rights — choose terms for the implementation, specification and example music. Include credits and redistribution terms for recordings, fonts and rendered samples shipped with the repo.
- [ ] CONTRIBUTING.md and CHANGELOG.md — document local setup, fixture commands, how to propose a language change, compatibility policy and release notes.

## First working studio handoff

- [ ] Shared TypeScript core — parse compact and expanded bars, preserve exact fractions and pitch spellings, validate, format canonically, compute hashes, resolve sections and apply atomic operations with path-specific diagnostics.
- [ ] CLI — expose validation, readable resolved output and export through the same core used by apps. Document exit codes, file naming, partial-selection syntax and how to find the conversion report.
- [ ] MusicXML import — check in a small MuseScore source export containing string/fret data and a guitar technique. Preserve supplied positions and report each inference or omission.
- [ ] Reference guitar renderer — ship default voicings, tie-break rules and repeatable strum, pick and per-string bend fixtures. Verify preview leaves source bytes untouched and explicit commit survives save/reload.
- [ ] MIDI export — emit named tracks, tempo, meter and instance markers. Include split-per-part files and a report of timing approximations and receiving-instrument requirements.
- [ ] Conformance tests from the first commit — pair each feature with a small input and expected canonical, diagnostic, resolved or MIDI-event output. Cover incomplete bars, bad lyric counts, ties across bars, dangling overrides, locked edits, channel limits and draft selection boundaries.
- [ ] Studio acceptance — open the MIDI in Pro Tools, solo the guitar and locate the second chorus. Check an isolated bend against another ringing string, listen to the strum, and note anything the producer had to rebuild. Record software versions, patch and outcome.

## First public release

- [x] MusicXML export — provide an editable score and a PDF rendered by a named notation tool. Document its version and regeneration command.
  *Done:* `songstencil export --to musicxml`; PDFs rendered by MuseScore 3.2.3, version and commands in [examples/README.md](examples/README.md).
- [x] Rehearsal materials — ship a chord-and-lyric chart, a lyric sheet and a tab example. Check syllables, fingerings and section order against the resolved song.
  *Done:* `--to chart`, `--to lyrics`, `--to tab`; the checks are written up in [examples/first-song](examples/first-song/README.md) and [examples/hold-the-line](examples/hold-the-line/README.md).
- [x] examples/first-song/ — four bars of original voice and acoustic guitar, source plus MIDI, audio preview, score image, MusicXML, PDF and chart. Keep the one-bar §1.5 example as the parser smoke test.
  *Done:* [examples/first-song/](examples/first-song/); §1.5 remains [`fixtures/core/three-notes`](fixtures/core/three-notes/).
- [x] examples/hold-the-line/ — complete §23 source, conversion reports and generated deliverables. Listening notes identify the bend, changed lyric and final tempo ramp.
  *Done:* [examples/hold-the-line/](examples/hold-the-line/README.md).
- [x] examples/final-chorus-edit/ — publish the starting file, exact operation batch, before/after bars and short audio excerpts. Verify a shared correction still reaches both choruses while the instance-specific ending and locked solo survive.
  *Done:* [examples/final-chorus-edit/](examples/final-chorus-edit/README.md); `scripts/build-examples.mjs` asserts all three on every build.
- [x] Draft example — export two valid parts from an unfinished arrangement. Check that the output is labeled partial, unrelated gaps are reported separately if shown, and invalid selected material still fails.
  *Done:* [examples/draft-export/](examples/draft-export/README.md), asserted by `scripts/build-examples.mjs`.
- [x] CI and release — run schema, semantic and fixture checks; regenerate examples on relevant changes; compare decoded MIDI events; verify a clean install from the release artifact. Publish versioned CLI and library usage plus a feature-support table.
  *Done:* [`.github/workflows/`](.github/workflows/) (`ci.yml`, `examples.yml`, `release.yml`), [`scripts/verify-pack.mjs`](scripts/verify-pack.mjs), [packages/core/README.md](packages/core/README.md), [docs/cli.md](docs/cli.md), [SUPPORT.md](SUPPORT.md). The workflows have not yet run on GitHub: they start on a pull request or on `main`. Tagging `v0.1.0` and publishing to npm are left to the maintainer.

## Following the first release

- [ ] Luthier and Song Deck adapters — test project import/export, linked sections, provenance, locks and reviewable AI proposals against existing app data.
- [ ] Extend fixture coverage to every remaining v0.1 rule. Track MIDI import, package support, specialized tab exports and any other incomplete items individually.
- [ ] Publish compatibility results for additional DAWs and notation tools, with sample inputs, versions, conversion reports and known losses.
