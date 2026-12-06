# Studio acceptance

Studio acceptance is the test that the handoff works for the person receiving it. A producer opens the exported MIDI in Pro Tools and checks four things by ear and by eye. A file that was written without errors has not passed; a file the producer could use without rebuilding anything has (§24.3).

> **Status: not yet run.** The MIDI exporter exists (`songstencil` 0.1.0, and [examples/hold-the-line](../examples/hold-the-line/) has the §23 files), but nobody has opened them in Pro Tools. This document is the procedure and the record to fill in. Section references (§n) point to the [specification](../spec/songstencil-0.1.md).

## 1. What is tested

The song is the complete example of §23, "Hold the Line", from [`fixtures/core/hold-the-line`](../fixtures/core/hold-the-line/). The bend check uses the dedicated bar from [guitar-renderer.md](guitar-renderer.md) section 5, because §23 has no bend against a ringing string.

| File | Made with |
| --- | --- |
| `hold-the-line.vox.mid`, `hold-the-line.lead.mid`, `hold-the-line.gtr.mid` | `songstencil export hold-the-line.songstencil.json --to midi --split parts` |
| `hold-the-line.mid` | `songstencil export hold-the-line.songstencil.json --to midi` |
| `hold-the-line.midi.report.json` | Written by the export |
| `bend-against-ringing-string.mid` and its report | The same export of the bend fixture |

The person running the session should be a producer or engineer who did not write the exporter, and should have only these files and the report. If they need anything explained beyond the report, that is a finding.

## 2. Before the session

1. Record the `songstencil` version and the `songHash` printed by `songstencil hash`.
2. Confirm `songstencil validate` reports no errors.
3. Read the conversion report. Every `requires-setup` entry is something to do in the session; note whether the entry was enough to do it.
4. Choose the guitar instrument. It must respond to a pitch-bend range of ±12 semitones and play several MIDI channels with one sound ([midi-export.md](midi-export.md) section 4). Record its name, version and patch.

## 3. Procedure

Use a new, empty Pro Tools session at any sample rate. Import the three per-part files to new tracks at the session start, with the tempo map and markers taken from the MIDI file if the import dialog offers that. Record what the dialog offered and what was chosen.

### Check 1: the session shows the song

| Expected | How to check |
| --- | --- |
| Three tracks named `Vocals`, `Lead Guitar`, `Acoustic` | Track names |
| Tempo 92, 4/4, 10 bars, slowing to 80 over the last half of bar 10 | Tempo and meter rulers |
| Markers `Intro`, `Verse 1`, `Chorus 1`, `Verse 2`, `Chorus 2`, `Outro` at bars 1, 2, 4, 6, 8, 10 | Markers ruler |

### Check 2: solo the guitar and find the second chorus

1. Solo `Acoustic`.
2. Go to the marker `Chorus 2`. It must be at bar 8.
3. Play bars 8–9. Expected: C for a bar, then D and E minor for half a bar each, clearly louder than the first chorus (`ff` against `f`).

Pass when the producer gets there using the marker alone, without counting bars.

### Check 3: the isolated bend against a ringing string

1. Import `bend-against-ringing-string.mid` to a track with the guitar instrument.
2. Play the bar. An open high E rings from beat 1. From beat 2, a G on the second string bends up a whole step to A.
3. Listen to the E while the G bends.

Pass when the E stays in tune for the whole bar and the bend arrives at A, a whole step, not short of it and not beyond.

Then repeat on the real part: solo `Lead Guitar`, go to `Chorus 1`, and play bar 5. Expected: E, G bent up to A, E, a pull-off to D, then B with vibrato.

| If you hear | Likely cause |
| --- | --- |
| The open E goes sharp with the bend | The part's channels were merged to one on import, or the instrument plays only one channel |
| The bend moves only slightly | The instrument's bend range is ±2 and it ignored the range the file sets |
| The bend overshoots | The instrument's bend range is wider than ±12 |
| The bent note is on the wrong pitch from its start | A pitch bend from an earlier note was not reset |

### Check 4: listen to the strum

1. Solo `Acoustic` and play bars 1–3.
2. Listen for: a strum, not a block chord; down and up strokes that sound different; an accent on beat 1; the chord changing in the middle of bars 2 and 3 without the pattern restarting.
3. Open the MIDI editor on bar 1 and look at the first stroke. Expected: six notes, low to high, each starting slightly after the one before.

Pass when the producer would keep the part as a guide or a final take without re-recording or re-programming the strum.

### Check 5: what had to be rebuilt

List every change the producer made before the session was usable. For each: what, on which track and bar, why, and about how long it took. Include routing and instrument setup, and say whether the conversion report had warned about it.

"Nothing" is a valid answer and the goal.

## 4. Outcome

| Result | Meaning |
| --- | --- |
| Pass | Checks 1–4 pass, and check 5 lists nothing beyond setup the report asked for |
| Pass with setup | Checks 1–4 pass after setup the report did not ask for. Each such step becomes a report entry or a documentation change |
| Fail | Any of checks 1–4 fails, or the producer rebuilt musical content: notes, timing, bends, form |

Every finding becomes an issue, linked from the record. A failure in a check is fixed in the exporter or the specification and gets a fixture, so it cannot come back unnoticed. The session is then run again and recorded as a new entry; earlier entries are kept.

## 5. Record

Copy this block for each session. Leave nothing blank: write "not checked" or "not offered" where that is the truth.

```markdown
### Session YYYY-MM-DD

- Run by:
- Role (producer, engineer, guitarist):
- songstencil version:
- Specification version: 0.1
- Song and songHash:
- Fingering profile and voicing table version:
- Export command(s):
- Pro Tools version:
- Operating system and version:
- MIDI import settings (tempo map, markers, destination):
- Guitar instrument, version and patch:
- Other instruments and patches:
- Bend range set by hand? (yes / no / not needed):

| Check | Result | Notes |
| --- | --- | --- |
| 1. Session shows the song (tracks, tempo, markers) | pass / fail | |
| 2. Guitar soloed, second chorus found at bar 8 | pass / fail | |
| 3a. Isolated bend: E stays in tune, bend reaches A | pass / fail | |
| 3b. Lead lick at bar 5 | pass / fail | |
| 4. Strum | pass / fail | |

Rebuilt by the producer (what, where, why, time, was it in the report):

1.

Report entries that were unclear or missing:

1.

Outcome: pass / pass with setup / fail
Issues opened:
```

## 6. Sessions

No session has been run.
