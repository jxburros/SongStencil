# Draft export

"Late Shift" is an unfinished song, saved with `meta.draft: true` (§18.5). The verse and chorus are written for voice and piano; the bass line has a half-finished bar in the verse, and the bridge has half a bar of piano and placeholder words. The example exports the two finished parts over the finished bars, and shows the checks that still apply.

| File | What it is |
| --- | --- |
| [late-shift.songstencil.json](late-shift.songstencil.json) | The draft |
| [generated/late-shift.partial.mid](generated/late-shift.partial.mid), [.midi-events.json](generated/late-shift.partial.midi-events.json), [.mp3](generated/late-shift.partial.mp3) | Voice and piano, verse.1 to chorus.1 |
| [generated/late-shift.partial.midi.report.json](generated/late-shift.partial.midi.report.json) | Its report: partial scope, the selection, and the gaps outside it |
| [generated/late-shift.partial.musicxml](generated/late-shift.partial.musicxml), [.pdf](generated/late-shift.partial.pdf), [.png](generated/late-shift.partial.png) | The same selection as a score |
| [generated/late-shift.partial.chart.txt](generated/late-shift.partial.chart.txt) | And as a chart |
| [generated/commands.txt](generated/commands.txt) | Every command, its messages and exit code |

## What happens

1. **Validation passes with warnings.** In a draft, completeness problems are warnings: `E-BAR-SUM` at `verse/bass/bar 2` and `bridge/keys/bar 1`, `E-LYRIC-COUNT` at `bridge/lyrics/vox/bar 1` (exit 0).
2. **A full export is refused** with `E-DRAFT` at `song`, the gaps listed as warnings (exit 4). A draft can only be exported for a selection.
3. **Two valid parts export.** `songstencil export late-shift.songstencil.json --to midi --parts vox,keys --bars verse.1..chorus.1 --show-gaps` succeeds (exit 0). The output is labelled partial three ways: the file name (`late-shift.partial.mid`), the report's `scope` (`"partial": true`, parts `vox` and `keys`, and the selection), and the score and chart titles ("Late Shift (partial)").
4. **Unrelated gaps are reported separately.** With `--show-gaps`, the three unfinished places outside the selection (the bass bar, a part that was not selected; and the bridge bar and lyrics, bars that were not selected) are printed under "Unfinished material outside the selection" and written to the report's `gaps` list, apart from its `entries`. They do not block the export.
5. **Invalid selected material still fails.** `--parts vox,keys --bars bridge.1` selects the unfinished bridge: `E-BAR-SUM` at `bridge/keys/bar 1` and `E-LYRIC-COUNT` at `bridge/lyrics/vox/bar 1` are errors again inside a selection, nothing is written, and the command exits 1.

`scripts/build-examples.mjs` checks each of these: every output name carries `.partial`, the report scope and gap list are exactly as above, no gap appears among the report entries, and the refused and failing commands exit 4 and 1. The conformance fixtures under [`fixtures/drafts/`](../../fixtures/drafts/) test the same rules on a smaller song.
