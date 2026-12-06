# Conformance fixtures

A fixture is a small input paired with the output the specification requires for it. Fixtures are the contract between the specification and every implementation (§21.4, §24.2 step 0): a feature is supported when its fixture passes, and not before.

> **Status: written by hand; all 35 pass against `songstencil` 0.1.0.** `npm test` (or `npm run fixtures`) runs them through `packages/core/test/fixtures.test.mjs`, and CI runs them on every change. The expected outputs were derived from the specification by hand or by a throwaway script, not copied from the implementation. Every input was checked against the [JSON Schema](../spec/songstencil-0.1.schema.json) and passes it, which is the point for the failure cases: they are wrong in ways only the later stages catch. Section references (§n) point to the [specification](../spec/songstencil-0.1.md).

## 1. Layout

```
fixtures/<area>/<name>/
  input.songstencil.json          the song
  input.batch.json                an operation batch (§15.3), for operation fixtures
  input.export.json               export options, for export fixtures: { "to": "midi", "split": "parts" }
  input.selection.json            a partial selection (§18.5)
  expected.diagnostics.json       validation result
  expected.batch-result.json      result of applying the batch
  expected.export.json            whether the export succeeds, its diagnostics and report scope
  expected.canonical.json         canonical form (§19)
  expected.resolved.json          resolved form (§10.4)
  expected.midi-events.json       decoded MIDI events
  expected.report.json            conversion report (§22)
```

A fixture has one input song and at least one expected output. It has only the expected outputs that its subject needs.

## 2. How outputs are compared

| File | Compared how |
| --- | --- |
| `expected.diagnostics.json` | As a set. Two diagnostics (§18.6) are equal when `severity`, `code`, `path`, `index` and the `cause`'s `code` and `path` are equal. `message` and `hint` are not compared. An extra or missing diagnostic fails the fixture |
| `expected.batch-result.json` | `applied` must match, and `diagnostics` are compared as above. When `applied` is `false` the runner also checks that the song is unchanged |
| `expected.export.json` | `ok` must match and `diagnostics` are compared as above. When `ok` is `false` the runner checks that no file was written. A `report` object, when present, must be contained in the conversion report |
| `expected.canonical.json` | Byte for byte |
| `expected.resolved.json` | As JSON values. `songHash` is not in the expected file and is not compared. Fixtures under `fingering/` are resolved with fingering (§17.2) |
| `expected.midi-events.json` | As JSON values, after decoding the exported file ([docs/midi-export.md](../docs/midi-export.md) section 5) |
| `expected.report.json` | `entries` as a set of `path` and `category`; `explanation` is not compared |

A song with no problems has `{ "diagnostics": [] }`.

## 3. Fixtures in this directory

| Fixture | Subject | Expected |
| --- | --- | --- |
| [`core/three-notes`](core/three-notes/) | The one-bar song of §1.5. Parser smoke test | No diagnostics |
| [`core/hold-the-line`](core/hold-the-line/) | The complete example of §23 | No diagnostics |
| [`validation/bar-sum-incomplete`](validation/bar-sum-incomplete/) | A 4/4 bar holding three quarter notes | `E-BAR-SUM` at `intro/keys/bar 1` |
| [`validation/lyric-count`](validation/lyric-count/) | Three sung notes, two syllables | `E-LYRIC-COUNT` at `verse/lyrics/vox/bar 1` |
| [`validation/tie-across-bar`](validation/tie-across-bar/) | A tie from the last note of bar 1 to the first of bar 2 (§9.4) | No diagnostics |
| [`validation/tie-dangling`](validation/tie-dangling/) | The same tie, with a different pitch in bar 2 | `E-TIE-DANGLING` at `intro/keys/bar 1/@1/2` |
| [`overrides/dangling-target`](overrides/dangling-target/) | An override that targets bar 3 of a two-bar section | `E-OVERRIDE` at `intro.2`, index 0, cause `E-REF` |
| [`overrides/lyric-count`](overrides/lyric-count/) | §23 with chorus 2's lyric override removed (§23.1) | `E-OVERRIDE` at `chorus.2`, index 1, cause `E-LYRIC-COUNT` |
| [`operations/locked-edit-definition`](operations/locked-edit-definition/) | A batch that replaces a bar under the lock on `chorus/lead` | Not applied; `E-LOCKED`, index 0 |
| [`operations/locked-edit-instance`](operations/locked-edit-instance/) | The same edit through `chorus.2`. A section lock covers every instance (§15.4) | Not applied; `E-LOCKED`, index 0 |
| [`fingering/minimal-movement`](fingering/minimal-movement/) | `A3` then `D4`, no positions (§17.4) | `s3f2`, `s2f3` |
| [`fingering/equal-cost-tie`](fingering/equal-cost-tie/) | A chord with two assignments of equal cost | The lexicographically first: `s4f2`, `s2f0`, `s3f6` |
| [`fingering/held-string`](fingering/held-string/) | A held note that occupies a string another note would use | `s2f5`, `s1f3` |
| [`render/strum-em`](render/strum-em/) | One bar of `strum8` on E minor (§16.4) | 36 strokes, spread 30 ticks, accent on step 1 |
| [`render/pick-travis-g`](render/pick-travis-g/) | One bar of a Travis pick on G | 8 plucked notes on their own string channels |
| [`render/bend-against-ringing-string`](render/bend-against-ringing-string/) | A whole-step bend on string 2 while string 1 rings (§16.8, §16.9) | Pitch bend only on channel 2, ending at 9557 |
| [`midi/channel-limit`](midi/channel-limit/) | A voice and three per-string guitars in one file: 19 channels needed, 15 exist (§16.9) | The song validates; export fails with `E-CHANNELS` at `*/gtr3` |
| [`midi/channel-limit-split`](midi/channel-limit-split/) | The same song exported one file per part | Export succeeds |
| [`drafts/selection-valid`](drafts/selection-valid/) | A draft; `vox`, `chorus.1` bars 1–2 (§18.5) | Export succeeds; report scope is partial with that selection |
| [`drafts/selection-cuts-tie`](drafts/selection-cuts-tie/) | The same draft; `vox`, bar 1 only, which ends inside a tie | `E-SELECTION` at `chorus.1/vox/bar 1/@1/2` |
| [`drafts/selection-invalid-bar`](drafts/selection-invalid-bar/) | The same draft; both parts, the bridge with its incomplete bar | `E-BAR-SUM` at error severity |
| [`drafts/full-export-refused`](drafts/full-export-refused/) | The same draft, no selection | `E-DRAFT` at `song`, with the incomplete bar listed as a warning |
| [`validation/stretch-fixed-chord`](validation/stretch-fixed-chord/) | A guitar chord with fixed positions on frets 1 and 8 (§17.3 rule 3) | `W-STRETCH` at `intro/gtr/bar 1/@0` |
| [`validation/stretch-within-span`](validation/stretch-within-span/) | The same chord on frets 1 and 5 | No diagnostics |
| [`validation/harmony-mismatch`](validation/harmony-mismatch/) | `{Em}` where the harmony track has G | `W-HARMONY` at `intro/gtr/bar 1/@1/2` |
| [`validation/harmony-enharmonic`](validation/harmony-enharmonic/) | `{Gbm}` over an `F#m` harmony track | No diagnostics |
| [`validation/voice-overlap`](validation/voice-overlap/) | Voice 2 sounds C5 while voice 1 holds C5 | `W-VOICE-OVERLAP` at `intro/keys/bar 1/@1/2/v2` |
| [`validation/voice-no-overlap`](validation/voice-no-overlap/) | The same voices on different pitches | No diagnostics |
| [`validation/tuplet-incomplete`](validation/tuplet-incomplete/) | Two triplet eighths, then a lone one | `W-TUPLET` at `@0` and at `@5/12` |
| [`validation/tuplet-complete`](validation/tuplet-complete/) | Three triplet eighths | No diagnostics |
| [`validation/empty-selector`](validation/empty-selector/) | An annotation on `*/gtr/[mod=vib]` in a song with no vibrato | `W-EMPTY-SELECTOR` at the selector |
| [`validation/selector-matches`](validation/selector-matches/) | An annotation on `*/gtr/[mod=bend]`, which matches the bent note | No diagnostics |
| [`validation/extension-field`](validation/extension-field/) | `x-luthier` in `meta` and `x-songdeck` on a part (§20.1) | `W-EXT-UNKNOWN` at `song` and at `*/keys` |
| [`validation/duplicate-section-event`](validation/duplicate-section-event/) | Two tempo events at one position (§8.2) | `E-SCHEMA` at `intro`; §18.3 names no code for this rule |
| [`validation/section-events-distinct`](validation/section-events-distinct/) | A tempo and a key event at one position | No diagnostics |

Each failure fixture has a passing twin: `bar-sum-incomplete` differs from `three-notes` by one missing note, `tie-dangling` from `tie-across-bar` by one pitch, `overrides/lyric-count` and both locked-edit fixtures from `hold-the-line`, `channel-limit` from `channel-limit-split` by one option, and the three failing draft exports from `selection-valid`. Each new stage 6 fixture is listed next to its twin, which changes one note, chord, position or field. An implementation that rejects everything cannot pass.

## 4. Coverage required for the studio handoff

| Checklist case | Fixtures | State |
| --- | --- | --- |
| Incomplete bars | `validation/bar-sum-incomplete`, `drafts/selection-invalid-bar` | Written |
| Bad lyric counts | `validation/lyric-count`, `overrides/lyric-count` | Written |
| Ties across bars | `validation/tie-across-bar`, `validation/tie-dangling` | Written |
| Dangling overrides | `overrides/dangling-target` | Written |
| Locked edits | `operations/locked-edit-definition`, `operations/locked-edit-instance` | Written |
| Channel limits | `midi/channel-limit`, `midi/channel-limit-split` | Written |
| Draft selection boundaries | `drafts/*` | Written |
| Strum, pick and per-string bend | `render/*` | Written |
| Default voicings and tie-breaks | `fingering/*` | Written |

Still missing:

| Fixture | Waiting for |
| --- | --- |
| `musicxml-import/musescore-guitar-lick` ([docs/musicxml-import.md](../docs/musicxml-import.md) section 4) | A MusicXML file exported from MuseScore by a person. It cannot be produced in this repository |
| `midi/hold-the-line` and its split variant: tracks, tempo ramp, markers (§23.3) | A renderer. Ten bars of strums by hand would be an untested renderer written as JSON |
| `expected.canonical.json` and `expected.resolved.json` for `core/*` | The formatter and resolver. Their first output is reviewed line by line and then frozen |
| A voicing chosen from the default table; a capo | The resolver |
| Humanize with a seed (§16.7); vibrato and slide curves (§16.8) | The renderer |
| Every remaining v0.1 rule: each error and warning code in §18 with no fixture above (see [docs/spec-status.md](../docs/spec-status.md) section 3.3), pickups, meter and key changes, drums, each operation of §15.2 | Tracked under "Following the first release" in the checklist |

## 5. Rules

These restate [CONTRIBUTING.md](../CONTRIBUTING.md) section 4.

- Every feature ships with a small input, its expected output and a failure case.
- A fixture tests one thing. Start from `three-notes` or `hold-the-line` and change as little as possible.
- An expected output is changed only on purpose, reviewed line by line, with the reason in the pull request.
- Fixtures of a released version are frozen. A change that makes one fail is a breaking change (§21.4).
- A cell in [SUPPORT.md](../SUPPORT.md) says `supported` only with a link to a passing fixture.
- Fixture music is original and covered by [LICENSING.md](../LICENSING.md).
