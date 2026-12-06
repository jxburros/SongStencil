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
- Draft default guitar voicing table, `spec/voicings-0.1.json`: 279 shapes for six-string guitar in standard tuning (§17.5).
- Conformance fixtures in `fixtures/`: 22 inputs with hand-derived expected results, covering incomplete bars, lyric counts, ties across bars, dangling overrides, locked edits, fingering tie-breaks, strum, pick and bend rendering, channel limits and draft selections. Not yet run by any implementation.
- `docs/spec-status.md`: a section-by-section audit of what exists, what is still to build and what differs from the specification.
- Specification additions that settle what the handoff documents had only proposed:
  - §10.4: JSON layout of the resolved form.
  - §16.4: where a strum's spread starts, how long struck strings sound, which strings `d` and `u` play, pick steps for unused strings.
  - §16.8: pitch-bend range message, value formula, sampling and reset.
  - §16.9: string-to-channel order, the 15-channel limit and `E-CHANNELS`.
  - §17.5: the default voicing table, its matching rules and the optional fifth.
  - §18.3: codes `E-CHANNELS`, `E-SELECTION`, `E-DRAFT`. §18.5: the selection object. §18.6: the diagnostic object and its path rules.
  - §22: conversion report fields. §22.1: track 0 name, marker text, tempo and key encoding, tacet tracks, note-offs, same-tick event order, split-file rules, what the report lists.
  - §22.3: import preserves supplied positions, never runs the fingering resolver, and saves a draft instead of repairing.

### Changed

- The specification moved from the repository root to `spec/songstencil-0.1.md`.
- The format name is settled as Song Stencil, machine name `songstencil` (§24.1). The former prototype `jxm` and `jxmPackage` keys are mapped on import (§3, `spec/migration.md`).

### Changed in the specification

- Specification and JSON Schema reconciled (`docs/spec-status.md` section 4.3):
  - §18.5: a draft must pass validation stages 1 to 4; seven completeness codes become warnings in a draft and keep their codes.
  - §18.1, §18.3: stage 2 failures that have their own code are reported under it; new code `E-SCHEMA` for the rest; `jxm` migration runs before stage 2.
  - §8.2, §5.3: a section event carries exactly one change; the pickup is bar 0 in position objects.
  - §11.3: a custom modifier's value is a flag, integer, string or list of those, no longer "any".
  - §5.1: a signed fraction never has a leading `+`. §5.2, §5.4, §5.5, §16.2, §16.6: zero is excluded where it has no meaning.
  - §16.4: pattern definitions require `kind`, `grid` and `steps`; `strum4` and `block` are built-in ids and cannot be defined.
  - §15.2: `insert` accepts an expanded bar; `set` needs at least one value. §16.8: keyswitch names may be custom techniques.
  - Schema now rejects: a leading `+` on a signed fraction; unprefixed custom instrument names; unknown instruments, `base` values and drum names; `auto: true` in `fingering`; malformed timestamps; unknown keyswitch names; an empty `set`; definitions of `strum4` or `block`. It no longer requires `pickup` in the object form of `chords`, which is a stage 5 check as it is for parts.
- §17.4: the reference fingering cost now starts the hand at the nut, so the first fretted onset costs its lowest fret. Before, `A3 D4` resolved to seventh position; now it resolves to `s3f2`, `s2f3`. No released file is affected.
- §22.1: tick rounding is no longer called the only rounding; a MIDI tempo also rounds to whole microseconds.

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

No implementation, CLI, test runner or release exists. The MuseScore import fixture and the studio acceptance session have not been made; both need a person with MuseScore and Pro Tools.
