# Changelog

All notable changes to Song Stencil are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## Versioning

- The specification is versioned `major.minor` (§21 of `spec/songstencil-0.1.md`). Minor versions only add; a major version may reorganise the format and ships a lossless migration.
- Implementation packages (`songstencil` core and CLI) will use semantic versioning once they exist.
- Until 1.0, a minor version may make breaking changes (§21.3). Every such change is listed under a **Breaking** heading in that release's notes, with a pointer to `spec/migration.md`.

## Released versions

No versions have been released yet.

## Unreleased

### Added

- Specification v0.1 (draft), written 2026-11-22 and revised 2026-12-06, at `spec/songstencil-0.1.md`.
- JSON Schema for v0.1.
- Compact syntax and edit-path cheat sheet.
- Migration notes for prototype files (`spec/migration.md`).
- Feature-support table (`SUPPORT.md`); every feature is currently marked not started or proposed.
- `LICENSING.md` covering rights for code, specification and example music.
- `CONTRIBUTING.md` and this changelog.
- Repository checklist (`Song-Stencil-Repo-Checklist.md`).
- Studio handoff documents in `docs/`: contracts for the shared core, the CLI (exit codes, file naming, partial-selection syntax, conversion report), MusicXML import, the reference guitar renderer and MIDI export, plus the studio acceptance procedure and record. Each lists the decisions it makes beyond the specification.
- Draft default guitar voicing table, `spec/voicings-0.1.json`: 267 shapes for six-string guitar in standard tuning (§17.5).
- Conformance fixtures in `fixtures/`: 10 inputs with hand-derived expected results, covering incomplete bars, lyric counts, ties across bars, dangling overrides and locked edits. Not yet run by any implementation.

### Changed

- The specification moved from the repository root to `spec/songstencil-0.1.md`.
- The format name is settled as Song Stencil, machine name `songstencil` (§24.1). The former prototype `jxm` and `jxmPackage` keys are mapped on import (§3, `spec/migration.md`).

### Fixed

Clarifications in `spec/songstencil-0.1.md` that resolve inconsistencies; companion documents updated to match.

- §12.3, §15.2: any operation that changes a bar's sung-onset count in a part with lyrics needs a `lyrics` change in the same batch or override list; counts are checked after the whole list runs (`E-LYRIC-COUNT`).
- §8.1: the JSON Schema now requires the object form of `chords` when a section declares a pickup.
- §15.4: a lock on a section path also covers that content in every instance; a lock on an instance path covers that instance only.
- Old (`jxm`) and new version markers with different values are rejected with `E-VERSION`; equal values read the new marker (§3, §18.3).
- Numbers in core fields are integers; values inside `x-` fields may be any JSON number (§3.1).
- Provenance `author` may also be `import:<format>` (§4.3).
- Part ids, section ids, tags, pattern ids and voicing ids must not start with `x-`; part ids are not `chords` or `lyrics`; section id is not `song`; `#` is not part of a tag slug (§7.1, §8.1, §13.2, §20.1, §20.2).
- Harmony track `chords` is an array, or a `{ "pickup", "bars" }` object when the section declares a pickup (§6.4, §8.1).
- New code `E-REPEAT-START`: `%` as the first bar of a section (§9.8, §18.3).
- Chords in expanded form use `positions` (`null` allowed per note); chord-symbol events carry no positions in source (§10.2).
- Bend is a single number (pre-bend) or a list of 2 to 8 points (§11.2).
- Chord-symbol events and drum hits take no lyric syllable (§12.2).
- Path grammar gains `track = part-id | "chords" | "lyrics/" part-id` (§13.1).
- An edit selector that matches nothing is `E-REF` (§13.3, §18.3).
- Override failures are `E-OVERRIDE` with the zero-based override index and the underlying code as cause; batch error indexes are zero-based (§14.2, §15.3, §23.1).
- `set.mods`, `scale`, `lyrics` `pickup`, `tag` / `untag` `name` (no `#`), `fingering.positions` and `humanize` (writes a preset) are defined (§15.2).
- `insert` dropped its `at` field: the target is the point path and only `events` remains (§15.2).
- `humanize` presets `light`, `medium`, `heavy` have values (§16.6); `render.keyswitch` is defined (§16.8); MIDI channels are numbered 1-16 (§16.9); GM programs are 0-127 counted from 0 (§22.1).
- Custom instruments may declare `base`, `strings`, `range`, `program`, `lyrics` and `drums`; the `render` of a custom technique is vendor-defined (§20.2).
- The example `E4:1/4(stac,acc)` now shows canonical modifier order (§9.1).

### Not yet available

No implementation, CLI, test runner or release exists. Fixtures for channel limits and draft selection boundaries wait on a specification decision (`fixtures/README.md`), and the MuseScore import fixture and the studio acceptance session have not been made.
