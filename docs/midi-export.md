# MIDI export

MIDI export is the deliverable a producer opens. The file has to show the song's form, name every track, and carry bends and strums in a way a DAW plays back without repair. Everything the file cannot say exactly, or that depends on how the receiving instrument is set up, goes in the conversion report.

> **Status: implemented in `songstencil` 0.1.0.** `songstencil export --to midi` follows this document; the fixtures under `fixtures/render` and `fixtures/midi` and the decoded event lists in [`examples/`](../examples/README.md) are its checks. One difference: a fermata lengthens its note but does not yet add tempo events ([spec-status.md](spec-status.md) section 4.5). Section references (§n) point to the [specification](../spec/songstencil-0.1.md).

## 1. The file

- Standard MIDI File, Type 1, 960 pulses per quarter note (§22.1).
- Ticks = fraction × 3840. A value that does not land on a whole tick is rounded to the nearest tick, half up. This is the only rounding in Song Stencil (§22.1).
- The export is compiled from the resolved song only (§22), so it always describes a validated song.

### Track 0: the conductor track

| Event | Content |
| --- | --- |
| Sequence name | `meta.title`; a partial export adds ` (partial)` |
| Tempo | One event at each tempo change. A ramp is written as one tempo event per 1/16 note from its start to its end (§5.4, §22.1). A non-quarter beat unit is converted: 60 bpm with unit `3/8` is 90 quarter notes per minute |
| Time signature | At the start and at every meter change. A pickup is a short bar with its own time signature, followed by the section's meter (§5.5) |
| Key signature | At the start and at every key change. `minor` and the modal keys use the signature of their relative major (§6.2); `mode: none` writes C major |
| Marker | One per instance, at its first bar (§22.1) |

### Markers

A marker's text is the section's `name`, followed by a space and the instance number when the section appears more than once in the arrangement. For §23: `Intro`, `Verse 1`, `Chorus 1`, `Verse 2`, `Chorus 2`, `Outro` (§23.3).

- An instance with a pickup has its marker at the pickup.
- An instance with `repeat` greater than 1 gets one marker, at its first pass.

A producer finds the second chorus by going to the marker `Chorus 2`.

### One track per part

- Tracks follow the order of `parts` (§7.1). The track name is the part's `name`.
- The first events are the program change (§22.1, or `render.midi.program`) and, on each channel that plays a bend, vibrato or slide, the pitch-bend range of ±12 semitones (§16.8).
- A `tacet` part still gets its named track, with no notes.
- Drum parts use channel 10 and the General MIDI drum notes of §22.1.

## 2. Channels

Channels are numbered 1 to 16 (§16.9). Channel 10 is reserved for drums.

- A part in `single` mode takes one channel.
- A stringed part in `per-string` mode takes one channel per string, so a bend on one string does not move the others. This is the default for guitars and basses whose notes have positions (§16.9). It takes a channel for every string of the instrument, whether or not the song uses that string.
- Channels are handed out in part order, from `render.midi.channel` or the next free channel, skipping 10.
- Within a per-string part the first channel carries string 1, the next string 2, and so on (§16.9).

For §23 (§23.3):

| Track | Part | Mode | Channels |
| --- | --- | --- | --- |
| 1 | Vocals | single | 1 |
| 2 | Lead Guitar | per-string | 2–7 |
| 3 | Acoustic | per-string | 8, 9, 11–14 |

### The channel limit

One file has 15 channels for pitched parts. Two six-string guitars and a voice use 13. A third per-string guitar does not fit.

When the parts of one file need more channels than exist, the export fails with `E-CHANNELS` and writes nothing (§16.9). The diagnostic names the first part that does not fit and gives the two ways out:

- `--split parts`: each part's file has its own 16 channels, so the limit applies to one part at a time;
- `"channelMode": "single"` on a part that has no bends, vibrato or slides.

The exporter never merges strings onto a shared channel on its own, because that silently breaks the per-string bend the mode exists for.

## 3. Split per part

`--split parts` (§22.1 `split: "parts"`) writes one file per part for dragging into a DAW session.

- File names: `<name>.<part-id>.mid` ([cli.md](cli.md) section 3).
- Every file is a complete Type 1 file with the full conductor track: tempo map, time signatures, key signatures and all markers. Any one file lines up with the others when placed at the session start.
- Every file covers the whole song length, including bars where its part rests, so the files are the same length.
- Channels start again in each file: a single-mode part uses channel 1, a per-string part uses 1 to 6 (1 to 4 for a bass), drums use 10.
- One conversion report covers the whole set.

`--no-feel` (§22.1 `feel: false`) writes the written timing with no swing, offset or humanize, for editing. Strum spread, bends and articulation lengths are still rendered: they are part of what is played, not feel.

## 4. The conversion report

The report is written next to the export ([cli.md](cli.md) section 5). For MIDI it lists two things a producer needs: where the file's timing is not exactly the song's, and what the receiving instrument must be set up to do.

### Timing approximations

| Entry | Category | When |
| --- | --- | --- |
| Tick rounding | `approximated` | A position or duration is not a whole number of ticks. With 960 PPQ this happens for denominators that do not divide 3840, such as septuplets (`1/28`) and spreads like `1/100`. The entry gives the path range and the largest error in ticks |
| Tempo ramp | `approximated` | Always, for each ramp: the continuous ramp is written as steps of one 1/16 note |
| Tempo value | `approximated` | A tempo whose microseconds-per-quarter value is not a whole number (most are not). Reported once per file with the largest error, not once per event |
| Fermata | `approximated` | Each `fermata`: the hold is written as a tempo change, so a DAW shows a tempo dip at that bar |
| Strum spread | `approximated` | A spread that rounds to 0 ticks, which makes the strum a block chord |
| Bend curve | `approximated` | Always, for each bend, vibrato and slide: a continuous pitch curve is written as a series of pitch-bend events |

Entries for the same cause are grouped by path range (§22). A file with eight bars of triplets gets one tick-rounding entry, not ninety-six.

### Receiving-instrument requirements

| Entry | Category | What the producer must do |
| --- | --- | --- |
| Pitch-bend range | `requires-setup` | Use an instrument that follows the ±12 semitone bend range the file sets, or set its bend range to 12 by hand. With the common default of ±2, every bend lands a sixth of the way |
| Per-string channels | `requires-setup` | Route all of the part's channels to the same sound: one multitimbral or per-channel instrument, or one instrument instance per channel. If the DAW merges the track to one channel on import, bends will move every string |
| Keyswitches | `requires-setup` | For each `render.keyswitch` entry: the note number, the technique it selects, and that the patch must map that note to that articulation (§16.8) |
| Placeholder program | `requires-setup` | Voice parts are written with program 52, "choir aahs", as a stand-in (§22.1). Replace the sound or mute the track |
| Custom instrument | `requires-setup` | A custom instrument without a `program` uses its `base` program (§20.2) |
| Techniques with no MIDI rendering | `omitted` | A custom technique rendered through its `fallback`; a `cue` note, which is printed and not played |

### Inferences

| Entry | Category | When |
| --- | --- | --- |
| Fingering | `inferred` | Positions chosen by the resolver for a per-string part, with the profile name ([guitar-renderer.md](guitar-renderer.md)) |
| Voicing | `inferred` | A voicing chosen from `definitions` by id order or from the default table |

## 5. The decoded event list

Fixtures compare decoded events, not file bytes, so a failure shows which event is wrong. `expected.midi-events.json`:

```json
{
  "format": 1,
  "ppq": 960,
  "tracks": [
    { "name": "Hold the Line (spec example)", "events": [
      { "tick": 0, "type": "tempo", "bpm": "92", "microsecondsPerQuarter": 652174 },
      { "tick": 0, "type": "timeSignature", "sig": "4/4" },
      { "tick": 0, "type": "keySignature", "sharps": 1, "minor": true },
      { "tick": 0, "type": "marker", "text": "Intro" }
    ] },
    { "name": "Vocals", "events": [
      { "tick": 0, "type": "program", "channel": 1, "program": 52 },
      { "tick": 4800, "type": "noteOn", "channel": 1, "note": 64, "velocity": 80 }
    ] }
  ]
}
```

- Ticks are absolute. Events are in file order, which §22.1 fixes: by tick, then meta events, note-offs, controllers, program changes, pitch bends, note-ons; within a kind by channel, then note number.
- Event types: `tempo`, `timeSignature`, `keySignature`, `marker`, `program`, `controller`, `pitchBend` (value 0 to 16383, center 8192), `noteOn`, `noteOff`, `endOfTrack`.
- Tempo is given twice: `bpm`, quarter notes per minute as an exact fraction string, and `microsecondsPerQuarter`, the rounded value in the file.
- Notes end with a note-off message of velocity 0 (§22.1), listed as `noteOff` with no velocity.
- Every track ends with `endOfTrack` at the end of the song.

The example values come from §23: the first sung note, E4, is at song bar 2 beat 2, which is 3840 + 960 ticks.

## 6. What the specification fixes and what is left open

Everything in sections 1 to 4 is specified: track 0, marker text, tacet tracks, tempo and key signature encoding, event order (§22.1); channel order, the channel limit and `E-CHANNELS` (§16.9); pitch-bend range and sampling (§16.8); the report's fields and what it lists (§22, §22.1). These were first proposed in this document and moved into the specification on 2026-12-06.

Defined here and not in the specification: the decoded event list of section 5, which is a test format, not part of the song format.

Still open:

- **The full §23 export has no fixture.** `midi/hold-the-line` needs a renderer.
- **Fermata.** §22.1 says a fermata is written as tempo events that stretch the held time. The exact events are not fixed and no fixture covers them.
- **Vibrato rate.** §16.8 gives vibrato in hertz, so its curve depends on the tempo map. No fixture covers it.
