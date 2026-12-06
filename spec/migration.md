# Migration notes for prototype files

This page is for files written by early Song Stencil prototypes. Those prototypes used the former `jxm` version key in song files, and some packages carried a manifest with the `jxmPackage` key. The current spec is [songstencil-0.1.md](songstencil-0.1.md); §3 holds the normative migration paragraph that this page expands.

## Renamed keys

| Former name (prototype) | Current name | Where it appears |
| --- | --- | --- |
| `jxm` (version key) | `songstencil` | Top-level key of a song file (§4) |
| `jxmPackage` (manifest key) | `songstencilPackage` | `manifest.json` in a `.songstencil.zip` package (§3.2) |

## Rules for importing and saving

1. **Map old names on import.** Read `jxm` as `songstencil`, and `jxmPackage` as `songstencilPackage` in a legacy package manifest.
2. **Reject conflicting markers.** A file that carries both an old and a new marker, and the two conflict, is rejected rather than guessed at.
3. **Preserve content.** Keep the musical content, every `x-` extension field (§20.1), and the original file. Migration must not drop or rewrite data beyond the renamed key.
4. **Write new names only on explicit save.** Importing does not modify the source file. The new names are written only when the user explicitly saves.
5. **Regenerate stale exports.** A rename changes the canonical form, so the song's `songHash` changes. `songHash` is the lowercase hex SHA-256 of the canonical form, with `meta.created`, `meta.modified` and `provenance` removed (§19.3). Because the renamed key is part of that form, the hash of a migrated song differs from the hash recorded for its exports. Files under `exports/` whose `songHash` no longer matches are stale (§3.2) and must be regenerated.

## Before and after

Song file header. Only the key name differs; the rest of the file is abbreviated here and is otherwise unchanged.

Before (prototype):

```json
{
  "jxm": "0.1",
  "meta": { "title": "Hold the Line" }
}
```

After (current):

```json
{
  "songstencil": "0.1",
  "meta": { "title": "Hold the Line" }
}
```

Package manifest. Again only the key name differs.

Before (prototype):

```json
{
  "jxmPackage": 1,
  "song": "song.songstencil.json",
  "files": []
}
```

After (current):

```json
{
  "songstencilPackage": 1,
  "song": "song.songstencil.json",
  "files": []
}
```

The version values in these examples are illustrative. The spec defines the new keys, not the value format of the old ones.

## Not specified yet

The spec does not define the following. Do not assume answers; they need decisions in a later revision.

- **Prototype file extensions and filenames.** The spec does not say which extension or filename pattern prototype song files used.
- **Diagnostic code for conflicting markers.** §18.3 has no code for rejecting a file with conflicting old and new markers. The spec also does not define exactly when two markers conflict.
- **Migration tool or CLI.** No migration tool or command exists yet, and the spec does not name one.
- **Meaning of old values.** The spec does not state how values under the `jxm` or `jxmPackage` keys map to the new keys beyond the rename.

## Future migrations

Until 1.0, minor versions may make breaking changes if real use shows a design error, but each such change must ship with a migration and a changelog note ([CHANGELOG](../CHANGELOG.md)) (§21.3). A major version (0.x to 1.0 or later) may reorganize the format, but it must ship a lossless migration that converts every earlier major version, and readers of the new major must read older majors through that migration (§21.2). Migration notes for each future change will be added to this file, newest first.
