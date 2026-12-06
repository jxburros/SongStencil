# Contributing to Song Stencil

Thank you for helping with Song Stencil. This guide covers what is useful right now, how to work locally, how to propose a language change, and the compatibility rules every change has to respect.

Section references (for example §21) point to [`spec/songstencil-0.1.md`](spec/songstencil-0.1.md).

## 1. Project status

- The specification is **v0.1, draft** (written 2026-11-22, revised 2026-12-06).
- The reference implementation, **`songstencil` 0.1.0** (library and CLI in `packages/core/`), passes every conformance fixture. [SUPPORT.md](SUPPORT.md) lists what it does and does not cover; MusicXML and MIDI import, the `shift` and `scale` operations and packages are not implemented.
- CI checks the fixtures, the examples and a clean install from the packed release artifact (`.github/workflows/`).

Useful contributions right now:

- **Spec review.** Ambiguities, contradictions between sections, rules that cannot be checked mechanically.
- **Errata.** Wrong section references, examples that do not validate, typos in tables.
- **Worked examples.** Small songs in the format, including tricky cases (ties across bars, tuplets, lyric counts, overrides).
- **Fixture proposals.** A small input, the output you expect and why, plus a failure case (see "Fixtures" below).
- **Implementation.** The rows of [SUPPORT.md](SUPPORT.md) marked `implemented` need a conformance fixture before they count as `supported`; the rows marked `not started` need code.
- **Open questions.** Opinions backed by musical examples on the unsettled items in §24.1.

## 2. Repository layout

| Path | Purpose |
| --- | --- |
| `spec/songstencil-0.1.md` | Normative specification |
| `spec/songstencil-0.1.schema.json` | JSON Schema for v0.1 |
| `spec/cheat-sheet.md` | Compact syntax and edit-path cheat sheet |
| `spec/migration.md` | Migration notes (prototype files, and later versions) |
| `spec/voicings-0.1.json` | Default guitar voicing table (draft, §17.5) |
| `docs/` | Studio handoff documents: the contracts for the core, CLI, importer, renderer and exporter, and the studio acceptance record |
| `fixtures/` | Conformance fixtures, run by `npm test` |
| `SUPPORT.md` | Feature-support table |
| `LICENSING.md` | Rights for code, specification and example music |
| `Song-Stencil-Repo-Checklist.md` | Roadmap checklist |
| `packages/core/` | The `songstencil` package: the TypeScript core (`src/`), the CLI (`src/cli.ts`) and the tests (`test/`) |
| `examples/` | Example songs and their generated deliverables |
| `scripts/` | `build-examples.mjs` (regenerates `examples/`) and `verify-pack.mjs` (clean-install check) |
| `.github/workflows/` | CI, example regeneration and release |

## 3. Local setup

Node.js 20 or newer and npm.

```sh
git clone https://github.com/jxburros/SongStencil.git
cd SongStencil
npm ci
npm test                 # builds packages/core, then runs every fixture and the CLI tests
```

| Command (repository root) | Does |
| --- | --- |
| `npm run build` | Compiles `packages/core` to `packages/core/dist` (the schema and voicing table are embedded from `spec/`) |
| `npm test` | Build, then unit and CLI tests and every conformance fixture |
| `npm run fixtures` | Build, then the conformance fixtures only |
| `npm run examples:check` | Rebuild the deterministic example outputs in a temporary directory and compare them with `examples/` |
| `npm run examples` | Regenerate `examples/*/generated/`, including the PDF, PNG and MP3 files; needs MuseScore 3, FluidSynth, the FluidR3 GM SoundFont and ffmpeg ([examples/README.md](examples/README.md)) |
| `npm run verify-pack` | Pack the package and check a clean install of the tarball in an empty project |
| `node packages/core/dist/cli.js <command>` | Run the CLI from the working tree |

A change to the core that alters any example output must commit the regenerated examples; CI fails otherwise. Regenerate the media too when the music changes.

## 4. Fixtures

Conformance fixtures are the contract between the spec and every implementation (§21.4, §24.2 step 0).

### Layout

The format, the comparison rules and the list of fixtures are in [`fixtures/README.md`](fixtures/README.md). Each fixture is a small directory:

```
fixtures/<area>/<name>/
  input.songstencil.json
  input.batch.json              # operation fixtures only (§15.3)
  input.export.json             # export fixtures only
  input.selection.json          # partial selections (§18.5)
  expected.canonical.json       # canonical form (§19)
  expected.diagnostics.json     # validation errors and warnings (§18)
  expected.batch-result.json    # operation fixtures only
  expected.export.json          # export fixtures only
  expected.resolved.json        # resolved song
  expected.midi-events.json     # decoded MIDI event list (§22.1)
```

A fixture needs `input.songstencil.json` and at least one expected output, whichever are relevant to what it tests.

### Commands

```sh
npm test                                  # unit tests plus all fixtures
npm run fixtures                          # conformance fixtures only
```

`packages/core/test/fixtures.test.mjs` discovers every directory under `fixtures/` with an `input.songstencil.json` and compares each expected file as `fixtures/README.md` section 2 describes. There is no `--update` mode: expected outputs are written and reviewed by hand, and a PR that changes one must explain why the new output is correct.

### Rules

- **Every feature ships with a small input, its expected output, and a failure case** (§24.2 step 0). A rule with no failing example is not finished.
- **Released-version fixtures are frozen.** A change that makes an old fixture fail is a breaking change by definition (§21.4).
- **`SUPPORT.md` cells may say "supported" only with a link to a passing fixture.** Proposed or unimplemented features stay marked as such.

Expected outputs are derived from the spec, not copied from the implementation's output. Submit a fixture as a PR containing the input file, the expected output you believe is correct and the reasoning; `npm run fixtures` then shows whether the implementation agrees. `songstencil validate` runs the schema stage and every later stage.

## 5. Proposing a language change

1. **Open an issue first.** Describe the musical problem, not the syntax. Give a short real-world example of music that cannot be written, or cannot be written without loss, today.
2. **Check the seven design principles (§2).** State which ones apply and how the proposal fits them: complete or invalid, exact time, sounding pitch, written vs. rendered, computed not duplicated, one meaning one spelling, additive evolution.
3. **Try an extension first.** Prefer an `x-<vendor>` field or a custom definition with the `x-<vendor>.` prefix and a declared `fallback` (§20.1, §20.2). If it proves widely useful, it can be promoted to a core field in a later version (§20.3).
4. **Settle open questions first.** If your change touches an unresolved item in §24.1, resolve it in the issue before any dependent code or spec text is written.
5. **Keep it additive.** Within a major version, a change adds optional fields, vocabulary names or operations. It never renames, removes or re-means existing fields (§21.1).
6. **Open the change PR** once the issue has agreement. A change PR updates all of the following that apply:
   - the spec text (`spec/songstencil-0.1.md`), including new error or warning codes in §18;
   - the JSON Schema (`spec/songstencil-0.1.schema.json`);
   - the cheat sheet (`spec/cheat-sheet.md`) if syntax, paths or operations are affected;
   - `SUPPORT.md`;
   - fixtures (input, expected output and a failure case), and the implementation in `packages/core` if the change is to be supported;
   - `CHANGELOG.md`;
   - `spec/migration.md` if any existing file's meaning or validity changes.

## 6. Compatibility policy

This summarises §21; the spec is authoritative.

- **Additive only within a major version.** Existing fields are never renamed, removed or given a new meaning.
- **Old files import forever.** Acceptance rules only widen; a reader for a later version reads earlier files without loss.
- **Unknown fields survive.** A reader keeps fields it does not understand and writes them back unchanged, warning `W-EXT-UNKNOWN`. This includes `x-` fields (§20.1).
- **Readers dispatch on the version marker** (`songstencil`) and refuse a newer major version with `E-VERSION` rather than guessing.
- **Writers write the lowest version that holds the file.** A song using no 0.2 features is written as `"songstencil": "0.1"`.
- **No secrets.** Song files and packages carry music and credits only: never tokens, keys or device paths.
- **Major versions** may reorganise the format but must ship a lossless migration from every earlier major (§21.2).
- **Pre-1.0 caveat (§21.3).** Until 1.0, a minor version may make a breaking change if real use shows a design error, but only with a migration and a changelog note. Breaking changes are listed under a "Breaking" heading in `CHANGELOG.md` and described in `spec/migration.md`.
- **Frozen fixtures define breakage (§21.4).** If an old fixture fails, the change is breaking.
- **Determinism is part of the contract.** Operations produce byte-identical canonical output for the same song, batch and spec version, and never consult the clock or randomness (§15.5). Render randomness uses the specified seeded generator so the same song, seed and spec version render identically on every implementation (§16.7).

## 7. Spec-writing conventions

- Use **MUST**, **MUST NOT**, **SHOULD** and **MAY** with their usual standards meaning (§1.4).
- **The rule beats the example.** Examples are illustrative; where they disagree, the rule wins (§1.4). Fix whichever is wrong.
- **Every new error or warning gets a code in §18**, with its rule stated in the table.
- **Examples in the spec must validate.** Run them through `songstencil validate`.
- Express durations and positions as exact fractions, and write pitches as sounding pitch (§2).
- Cite section numbers rather than restating rules, so there is one place to change.

## 8. Commits and pull requests

- Keep PRs small and focused: one change, one reason.
- Describe the **musical effect** of the change: what can now be written, or what changes in how a song resolves or sounds.
- Link the issue where the change was agreed.
- Never commit credentials, tokens, API keys or device paths (§21.1, rule 6).
- Example music you contribute must be original or cleared for redistribution. Say which in the PR. Recordings, fonts and rendered samples need their credits and terms stated.
- Contributions are accepted under the terms in [`LICENSING.md`](LICENSING.md) and [`LICENSE`](LICENSE).

## 9. Releases

The spec is versioned `major.minor` (§21); the `songstencil` package uses semver. To release a package version:

1. Set the version in `packages/core/package.json` and `packages/core/src/version.ts`, and give it a dated `## [x.y.z]` section in `CHANGELOG.md`.
2. Update `SUPPORT.md` (its "Last updated" line names the implementation version) and regenerate the examples (`npm run examples`), then commit.
3. Push the tag `vx.y.z`. The release workflow (`.github/workflows/release.yml`) checks that the tag matches the package version and the changelog, runs the tests and the example check, packs the package, verifies a clean install from that tarball, creates a GitHub release with the tarball and the changelog section, and publishes to npm if the repository has an `NPM_TOKEN` secret.

Each release freezes that version's fixtures and spec files (§21.4).
