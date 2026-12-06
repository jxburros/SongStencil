# Spec directory

This directory holds the versioned Song Stencil specification and its companion files. Status: v0.1 draft, not yet released; the pre-1.0 rules in §21.3 apply.

| File | Purpose |
| --- | --- |
| `songstencil-0.1.md` | The full specification. Normative. |
| `songstencil-0.1.schema.json` | JSON Schema used by validation stage 2 (§18.1). |
| `cheat-sheet.md` | Compact syntax and edit-path quick reference. Non-normative. |
| `migration.md` | Migration notes for files written by early prototypes (`jxm` and `jxmPackage` keys). |
| `voicings-0.1.json` | Default voicing table for reference output (§17.5). Draft; rules in [`docs/guitar-renderer.md`](../docs/guitar-renderer.md). |

Naming convention: versioned files are named `songstencil-<major>.<minor>.*`. Released versions are frozen. New versions are added alongside existing ones and never edited in place, consistent with the frozen conformance fixtures in §21.4.

Related files in the repository root:

- [SUPPORT.md](../SUPPORT.md): feature-support table.
- [CHANGELOG.md](../CHANGELOG.md): release and migration notes.
- [CONTRIBUTING.md](../CONTRIBUTING.md): how to propose a language change.
