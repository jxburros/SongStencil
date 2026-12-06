# Conformance fixtures

A fixture is a small input paired with the output the specification requires for it. Fixtures are the contract between the specification and every implementation (§21.4, §24.2 step 0): a feature is supported when its fixture passes, and not before.

> **Status: inputs and expected diagnostics only.** No implementation or test runner exists, so nothing here has been run. The expected outputs below were derived by hand from the specification. Each input was checked against the [JSON Schema](../spec/songstencil-0.1.schema.json) and passes it, which is the point for the failure cases: they are wrong in ways only the later validation stages catch. Section references (§n) point to the [specification](../spec/songstencil-0.1.md).

## 1. Layout

```
fixtures/<area>/<name>/
  input.songstencil.json          the song
  input.batch.json                an operation batch, for operation fixtures
  input.selection.json            a partial selection, for draft fixtures
  expected.diagnostics.json       validation result
  expected.batch-result.json      result of applying the batch
  expected.canonical.json         canonical form (§19)
  expected.resolved.json          resolved form (§10.4)
  expected.midi-events.json       decoded MIDI events
  expected.report.json            conversion report (§22)
```

A fixture has one input song and at least one expected output. It has only the expected outputs that its subject needs.

## 2. How outputs are compared

| File | Compared how |
| --- | --- |
| `expected.diagnostics.json` | As a set. Two diagnostics are equal when `severity`, `code`, `path`, `index` and the `cause`'s `code` and `path` are equal. `message` is not compared. An extra or missing diagnostic fails the fixture |
| `expected.batch-result.json` | `applied` must match, and `diagnostics` are compared as above. When `applied` is `false` the runner also checks that the song is unchanged, byte for byte in canonical form |
| `expected.canonical.json` | Byte for byte |
| `expected.resolved.json` | As JSON values |
| `expected.midi-events.json` | As JSON values, after decoding the exported file ([docs/midi-export.md](../docs/midi-export.md) section 5) |
| `expected.report.json` | `entries` as a set of `path` and `category`; `explanation` is not compared |

The diagnostic shape is defined in [docs/core.md](../docs/core.md) section 4. A song with no problems has `{ "diagnostics": [] }`.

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
| [`overrides/lyric-count`](overrides/lyric-count/) | §23 with chorus 2's lyric override removed, so its melody override leaves two notes and one syllable (§23.1) | `E-OVERRIDE` at `chorus.2`, index 1, cause `E-LYRIC-COUNT` |
| [`operations/locked-edit-definition`](operations/locked-edit-definition/) | A batch that replaces a bar under the lock on `chorus/lead` | Not applied; `E-LOCKED`, index 0 |
| [`operations/locked-edit-instance`](operations/locked-edit-instance/) | The same edit through `chorus.2`. A section lock covers every instance (§15.4) | Not applied; `E-LOCKED`, index 0 |

Each failure fixture has a passing twin: `bar-sum-incomplete` differs from `three-notes` by one missing note, `tie-dangling` from `tie-across-bar` by one pitch, and `overrides/lyric-count` and both locked-edit fixtures from `hold-the-line`. A validator that rejects everything cannot pass.

## 4. Coverage required for the studio handoff

The checklist names seven cases. Their state:

| Case | Fixture | State |
| --- | --- | --- |
| Incomplete bars | `validation/bar-sum-incomplete` | Input and expected diagnostics written |
| Bad lyric counts | `validation/lyric-count`, `overrides/lyric-count` | Written |
| Ties across bars | `validation/tie-across-bar`, `validation/tie-dangling` | Written |
| Dangling overrides | `overrides/dangling-target` | Written |
| Locked edits | `operations/locked-edit-definition`, `operations/locked-edit-instance` | Written |
| Channel limits | `midi/channel-limit` | Blocked: the specification has no rule or code. See section 5 |
| Draft selection boundaries | `drafts/selection-cuts-tie`, `drafts/selection-valid` | Blocked: the specification has no code. See section 5 |

Also needed before the handoff, defined in other documents and not yet written as files:

| Fixture | Defined in | Waiting for |
| --- | --- | --- |
| `fingering/minimal-movement`, `fingering/equal-cost-tie`, `fingering/held-string` | [docs/guitar-renderer.md](../docs/guitar-renderer.md) section 3 | The resolved-form layout |
| `render/strum-em`, `render/pick-travis-g`, `render/bend-against-ringing-string` | [docs/guitar-renderer.md](../docs/guitar-renderer.md) section 5 | Open render details (its section 7) |
| `midi/hold-the-line` (tracks, tempo ramp, markers), `midi/hold-the-line-split` | [docs/midi-export.md](../docs/midi-export.md), §23.3 | The renderer |
| `musicxml-import/musescore-guitar-lick` | [docs/musicxml-import.md](../docs/musicxml-import.md) section 4 | A MuseScore export made by a person |
| `core/*/expected.canonical.json` and `expected.resolved.json` | [docs/core.md](../docs/core.md) | The formatter and resolver. Their first output is reviewed line by line and then frozen |

## 5. Cases blocked on the specification

### Channel limits

Input: one bar with a voice and three electric guitars whose notes have positions. Per-string mode needs 1 + 18 channels; a file has 15 for pitched parts (§16.9).

Proposed result: the full-song export fails and writes no file. The diagnostic is an error at the path of the first part that does not fit (the third guitar). The same song exported with `--split parts` succeeds, and so does the full export after the third guitar is set to `"channelMode": "single"`.

Needed in the specification: a sentence in §16.9 on overflow and a code in §18.3. `E-CHANNELS` is proposed. Until then the fixture cannot name a code.

### Draft selection boundaries

Input: a draft (`meta.draft: true`) with two parts. The vocal part is complete and has a tie from the last note of `chorus.1` bar 1 into bar 2. The other part has an incomplete bar later in the song.

| Selection | Proposed result |
| --- | --- |
| `vox`, `chorus.1` bars 1–2 | Succeeds. The report has `"partial": true` and the source range. The unfinished part outside the selection is not reported |
| `vox`, `chorus.1` bar 1 only | Rejected: the boundary cuts the tie. The diagnostic's path is the tied note, `chorus.1/vox/bar 1/@1/2`, and its message suggests bars 1–2 (§18.5) |
| Both parts, the bars holding the incomplete bar | Fails with `E-BAR-SUM`, at error severity, even though the file is a draft (§18.5) |
| No selection | Refused as a draft; the completeness issues are listed (§18.5) |

Needed in the specification: a code for a rejected boundary. `E-SELECTION` is proposed, with the suggested range in a `hint` field. The third and fourth rows need no new code and can be written as soon as the selection file format in [docs/core.md](../docs/core.md) section 6 is confirmed.

## 6. Rules

These restate [CONTRIBUTING.md](../CONTRIBUTING.md) section 4.

- Every feature ships with a small input, its expected output and a failure case.
- A fixture tests one thing. Start from `three-notes` or `hold-the-line` and change as little as possible.
- An expected output is changed only on purpose, reviewed line by line, with the reason in the pull request.
- Fixtures of a released version are frozen. A change that makes one fail is a breaking change (§21.4).
- A cell in [SUPPORT.md](../SUPPORT.md) says `supported` only with a link to a passing fixture. Nothing here has been run, so no cell changes because of this directory yet.
- Fixture music is original and covered by [LICENSING.md](../LICENSING.md).
