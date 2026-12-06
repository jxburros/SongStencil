# Final chorus edit

One operation batch corrects the chorus melody once, in the shared `chorus` section. The correction reaches both choruses, while chorus 2's own ending (an instance override) and the locked guitar solo come through untouched. A second batch that tries to edit the locked solo is refused, and the song is left as it was.

The song is the §23 example ([hold-the-line](../hold-the-line/)) in canonical form.

## The files

| File | What it is |
| --- | --- |
| [before.songstencil.json](before.songstencil.json) | The starting file |
| [fix-chorus-melody.batch.json](fix-chorus-melody.batch.json) | The exact operation batch (§15.3) |
| [after.songstencil.json](after.songstencil.json) | The result of `songstencil apply before.songstencil.json fix-chorus-melody.batch.json`; the build checks that it still is |
| [edit-locked-solo.batch.json](edit-locked-solo.batch.json) | A batch that tries to change the first note of chorus 2's solo |
| [generated/before.chorus-bars.txt](generated/before.chorus-bars.txt), [generated/after.chorus-bars.txt](generated/after.chorus-bars.txt) | Both choruses, bar by bar, from `songstencil resolve` |
| `generated/{before,after}.chorus-{1,2}.partial.mp3` | Audio excerpts of each chorus, all parts, before and after |
| `generated/*.partial.mid`, `*.midi-events.json`, `*.midi.report.json` | The MIDI excerpts behind the audio, decoded, with their reports |
| [generated/commands.txt](generated/commands.txt) | Every command and its output |

## The batch

```json
{
  "batch": [
    { "op": "replace", "target": "chorus/vox/bar 1/@1/2", "with": "B4:1/2" }
  ],
  "author": "human",
  "reason": "Correct the chorus melody: the second half of bar 1 climbs to B, not A"
}
```

The target is a section path (`chorus/…`), so the edit changes the section definition, which every instance of the chorus inherits. The note keeps its length, so each instance's lyrics still fit. The whole change to the file is one line:

```diff
-            "G4:1/2 A4:1/2",
+            "G4:1/2 B4:1/2",
```

## Before and after

| Bar | Part | Before | After |
| --- | --- | --- | --- |
| chorus.1 bar 1 | vox | `G4:1/2 A4:1/2` "Let go" | `G4:1/2 B4:1/2` "Let go" |
| chorus.1 bar 2 | vox | `B4:3/4 R:1/4` "now" | unchanged |
| chorus.1 bar 2 | lead | the solo lick | unchanged |
| chorus.2 bar 1 | vox | `G4:1/2 A4:1/2` "Let go" | `G4:1/2 B4:1/2` "Let go": **the shared correction reached chorus 2** |
| chorus.2 bar 2 | vox | `B4:1/2 D5:1/4 R:1/4` "right now" | unchanged: **the instance-specific ending survives** (override 1 replaces bar 2 only) |
| chorus.2 bar 2 | lead | the solo lick | unchanged: **the locked solo survives** |
| chorus.2 | gtr | *ff* (override 0) | unchanged |

Listen: [chorus 1 before](generated/before.chorus-1.partial.mp3) · [chorus 1 after](generated/after.chorus-1.partial.mp3) · [chorus 2 before](generated/before.chorus-2.partial.mp3) · [chorus 2 after](generated/after.chorus-2.partial.mp3). The change is the voice's second note (about 1.3 s in), a whole step higher. Everything else in each pair is the same, including the bend in the solo.

## The locked solo

The song locks `chorus/lead` ("Final solo"). A lock on a section covers every instance (§15.4), so editing through `chorus.2` is refused too:

```
$ songstencil apply before.songstencil.json edit-locked-solo.batch.json
error E-LOCKED chorus.2/lead/bar 2/@0 [0]: The target is locked by "chorus/lead" (Final solo).
1 error, 0 warnings
(exit 1)
```

The batch is atomic, so nothing is written. The conformance fixtures [`operations/locked-edit-definition`](../../fixtures/operations/locked-edit-definition/) and [`operations/locked-edit-instance`](../../fixtures/operations/locked-edit-instance/) cover the same rule.

## What the build verifies

`scripts/build-examples.mjs` fails unless, from the resolved listings: bar 1 of both choruses reads `G4:1/2 A4:1/2` before and `G4:1/2 B4:1/2` after; chorus 2 bar 2 still reads `B4:1/2 D5:1/4 R:1/4`; chorus 1 bar 2 still reads `B4:3/4 R:1/4`; and the lead bar is identical before and after in both choruses. It also checks that the locked batch exits 1 and that `after.songstencil.json` is the output of the first batch.
