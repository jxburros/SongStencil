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

### Changed

- The specification moved from the repository root to `spec/songstencil-0.1.md`.
- The format name is settled as Song Stencil, machine name `songstencil` (§24.1). The former prototype `jxm` and `jxmPackage` keys are mapped on import (§3, `spec/migration.md`).

### Not yet available

No implementation, CLI, fixtures or release exists.
