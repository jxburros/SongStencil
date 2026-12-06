# Contributing to Song Stencil

Thank you for helping with Song Stencil. This guide covers what is useful right now, how to work locally, how to propose a language change, and the compatibility rules every change has to respect.

Section references (for example §21) point to [`spec/songstencil-0.1.md`](spec/songstencil-0.1.md).

## 1. Project status

- The specification is **v0.1, draft** (written 2026-11-22, revised 2026-12-06).
- **Implementation has not started.** The repository contains documents and hand-written fixtures only: no code, CLI, test runner, CI or release.
- Sections below that describe commands, packages or directories marked **planned** do not exist yet. They record the conventions the first implementation will follow so these docs become true when the core lands.

Useful contributions right now:

- **Spec review.** Ambiguities, contradictions between sections, rules that cannot be checked mechanically.
- **Errata.** Wrong section references, examples that do not validate, typos in tables.
- **Worked examples.** Small songs in the format, including tricky cases (ties across bars, tuplets, lyric counts, overrides).
- **Fixture proposals.** A small input, the output you expect and why, plus a failure case (see "Fixtures" below).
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
| `fixtures/` | Conformance fixtures. Inputs and expected diagnostics exist; nothing runs them yet |
| `SUPPORT.md` | Feature-support table |
| `LICENSING.md` | Rights for code, specification and example music |
| `Song-Stencil-Repo-Checklist.md` | Roadmap checklist |
| `packages/core/` | **Planned.** Shared TypeScript core |
| `packages/cli/` | **Planned.** Command-line interface |
| `examples/` | **Planned.** Example songs and generated deliverables |

## 3. Local setup

### What works today

```sh
git clone https://github.com/jxburros/SongStencil.git
cd SongStencil
```

Then read the spec. There is nothing to build or install.

You can check a JSON file against the schema with any JSON Schema 2020-12 validator. This is an **illustrative** example, not a project tool:

```sh
npx ajv-cli@5 validate --spec=draft2020 \
  -s spec/songstencil-0.1.schema.json \
  -d my-song.songstencil.json
```

Passing the schema is only validation stage 2 (§18.1). It does not check grammar, references, completeness (bars adding up, parts covering the song, lyric counts) or musical sanity, so a file that passes can still be invalid Song Stencil.

### Planned setup (not available yet)

- Node.js 20 or newer and npm; TypeScript.
- `npm install` at the repository root installs all packages.
- `npm test` runs unit tests and every conformance fixture.
- The CLI and npm package will be named `songstencil` (the name is settled, §24.1):
  - `songstencil validate <file>`
  - `songstencil resolve <file>`
  - `songstencil export <file> --to midi`

Until these exist, do not describe them as working in issues, PRs or other docs.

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

### Planned commands (not available yet)

```sh
npm test                                  # unit tests plus all fixtures
npm run fixtures                          # conformance fixtures only
npm run fixtures -- --update <fixture>    # regenerate an expected output
```

`--update` is for deliberate changes only. The regenerated expected output must be reviewed line by line in the diff, and the PR must explain why the new output is correct.

### Rules

- **Every feature ships with a small input, its expected output, and a failure case** (§24.2 step 0). A rule with no failing example is not finished.
- **Released-version fixtures are frozen.** A change that makes an old fixture fail is a breaking change by definition (§21.4).
- **`SUPPORT.md` cells may say "supported" only with a link to a passing fixture.** Proposed or unimplemented features stay marked as such.

Until the test runner exists, expected outputs are derived by hand from the spec. Submit a fixture as a PR containing the input file, the expected output you believe is correct and the reasoning. Check the input against the JSON Schema first (see Local setup).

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
   - fixtures, once they exist (input, expected output and a failure case);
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
- **Examples in the spec must validate.** Run them through the schema (see Local setup) and, once available, the validator.
- Express durations and positions as exact fractions, and write pitches as sounding pitch (§2).
- Cite section numbers rather than restating rules, so there is one place to change.

## 8. Commits and pull requests

- Keep PRs small and focused: one change, one reason.
- Describe the **musical effect** of the change: what can now be written, or what changes in how a song resolves or sounds.
- Link the issue where the change was agreed.
- Never commit credentials, tokens, API keys or device paths (§21.1, rule 6).
- Example music you contribute must be original or cleared for redistribution. Say which in the PR. Recordings, fonts and rendered samples need their credits and terms stated.
- Contributions are accepted under the terms in [`LICENSING.md`](LICENSING.md) and [`LICENSE`](LICENSE).

## 9. Releases (planned)

Nothing has been released. The intended process:

- The spec is versioned `major.minor` (§21). Implementation packages will use semver once they exist.
- Each release is tagged.
- Each release updates `CHANGELOG.md`.
- Each release freezes that version's fixtures and spec files (§21.4).
- Each release publishes the feature-support table (`SUPPORT.md`).
