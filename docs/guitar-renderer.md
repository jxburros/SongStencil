# Reference guitar renderer

The reference guitar renderer turns chord-symbol events and unfingered notes into fingered, timed guitar notes: which shape, which string, when each string sounds. Its output must be the same on every machine, because the studio handoff depends on a strum and a bend sounding the way they were heard in preview.

> **Status: planned.** No renderer exists. The default voicing table in [`spec/voicings-0.1.json`](../spec/voicings-0.1.json) is a published draft. The fixtures in section 5 are defined here but not yet checked in with expected MIDI events, because some render details are still open (section 7). Section references (§n) point to the [specification](../spec/songstencil-0.1.md).

## 1. What the renderer decides

| Decision | Rule | Spec |
| --- | --- | --- |
| Which voicing a chord-symbol event uses | Section 2 | §16.5, §17.5 |
| Which string and fret an unfingered note uses | Section 3 | §17.3, §17.4 |
| When each string of a strum or pick pattern sounds | Section 4 | §16.4 |
| Which MIDI channel a string uses, and how a bend is written | [midi-export.md](midi-export.md) | §16.8, §16.9 |

The renderer reads the resolved song and adds to it. It never writes to the source (section 6).

## 2. Default voicings

### Order of choice

A chord-symbol event takes the first of these that applies (§16.5):

1. its own `voicing` modifier;
2. the `voicing` set by the cascade (§14.1);
3. a matching playable voicing in the file's `definitions.voicings`; when several match, the one whose id sorts first;
4. the default voicing table, chosen by the rules below (§17.5).

Choices 3 and 4 are inferences. Each is recorded in the resolved model with `"auto": true` and listed in the conversion report as `inferred`.

### The table

[`spec/voicings-0.1.json`](../spec/voicings-0.1.json) holds one table, `guitar-standard`, for six-string guitars in standard tuning (`guitar.acoustic`, `guitar.electric`, `guitar.nylon`). It has 267 entries:

| Group | Id form | Count | Covers |
| --- | --- | --- | --- |
| Open shapes | `<chord>-open` | 42 | Common open chords: major, minor, `7`, `maj7`, `m7`, `sus2`, `sus4`, `5`, `add9`, `6`, `m6`, and seven slash chords |
| E-form barre shapes | `<chord>-e<fret>` | 84 | Root on string 6, frets 1 to 12: major, `m`, `7`, `m7`, `maj7`, `5`, `sus4` |
| A-form barre shapes | `<chord>-a<fret>` | 141 | Root on string 5, frets 1 to 12: major, `m`, `7`, `m7`, `maj7`, `5`, `sus2`, `sus4`, `dim`, `m7b5`; `dim7` from fret 2 and `aug` from fret 3 |

Each entry has the same shape as a voicing in a song file (§16.5):

```json
{ "id": "G-open", "chord": "G", "positions": ["s6f3", "s5f2", "s4f0", "s3f0", "s2f0", "s1f3"] }
```

Properties of every entry, checked by script when the table was generated:

- The sounding pitch classes are exactly the chord's tones from §6.3, plus the bass note of a slash chord. No tone is missing and none is added.
- The lowest note is the root, or the named bass of a slash chord.
- Fretted notes span at most 4 frets (§17.3 rule 3) and no fret is above 15.
- Ids contain no `#`. Roots on black keys are spelled with flats (`Db`, `Eb`, `Gb`, `Ab`, `Bb`), and a slash is written `-over-` (`D-over-Gb-open` is D/F#).

The table deliberately has no shape that drops a chord tone. The common open C7 (`x32310`) omits the fifth, so it is not in the table; C7 resolves to the barre shape `C7-a3`. A song that wants the open shape defines it in `definitions.voicings`.

### Matching an event to the table

1. Take the event's chord symbol. Compare by pitch class, so `F#m` matches the entry spelled `Gbm`.
2. If the part has a capo, move the chord down by the capo's number of semitones before looking it up. Positions are relative to the capo (§7.3), so the shape for C played with capo 2 sounds D.
3. Keep the entries with the same root pitch class, quality and bass pitch class.
4. Drop entries that are not playable on the part: a fret plus the capo above the part's `frets`.
5. Choose among the rest with the fingering rule in section 3. If two entries give the same position sequence cost, the id that sorts first wins (§17.5).
6. If nothing is left, fail with `E-UNPLAYABLE` and ask for an explicit voicing (§17.5).

Not covered, by design: extended chords (`9`, `11`, `13` and their variants), altered chords, most slash chords, and any part that is not a six-string guitar in standard tuning. Those need a voicing in the song file. Basses, ukulele, banjo, twelve-string and alternate tunings have no table in this draft.

## 3. Tie-break rules

The reference profile is `default-0.1`. It is the rule of §17.4, restated as a procedure.

For each instance and part:

1. List the onsets in order of time, then voice, then chord-member order (low to high).
2. Consider every assignment of a string and fret to every note that needs one and satisfies the constraints of §17.3: reachable fret, one note per string at a time, span at most 4 frets (5 above fret 12), `hammer`, `pull` and flag `slide` on one string, fixed positions untouched.
3. Among those, choose the assignment with, in this order:
   1. the smallest total movement: the sum, over consecutive onsets that have fretted notes, of the absolute change in the lowest fretted fret. An onset with only open strings keeps the previous hand position;
   2. the smallest sum of all fret numbers;
   3. the smallest sequence of (string number, fret) pairs, compared in event order.
4. Fixed positions are part of the calculation: they are never changed, and they pull nearby notes toward their position.

A selection is fingered with the context of its whole instance, so a partial export has the same fingering as the full one (§17.4).

### Worked examples

Standard tuning, no capo, no fixed positions.

**Two notes in a row: `A3:1/2 D4:1/2`.**

| Assignment | Movement | Fret sum | |
| --- | --- | --- | --- |
| A3 `s4f7`, D4 `s3f7` | 0 | 14 | chosen |
| A3 `s5f12`, D4 `s4f12` | 0 | 24 | |
| A3 `s3f2`, D4 `s2f3` | 1 | 5 | |

Movement is compared before fret sum, so the rule picks seventh position over the lower `s3f2`, `s2f3`. This is what §17.4 says. It is also not where most players would put these two notes; see section 7.

**An equal-cost tie: the chord `[A2 C3]:1`.**

| Assignment | Movement | Fret sum | Pairs in event order | |
| --- | --- | --- | --- | --- |
| A2 `s5f0`, C3 `s6f8` | 0 | 8 | (5,0) (6,8) | chosen |
| A2 `s6f5`, C3 `s5f3` | 0 | 8 | (6,5) (5,3) | |

Both cost the same. The third rule decides: (5,0) sorts before (6,5).

**A held note that occupies a string: `E4:1 // R:1/2 G4:1/2`.**

On its own, G4 would take `s1f3`. Here voice 1 holds E4 for the whole bar. The cheapest assignment is E4 `s1f0` with G4 `s2f8` (movement 0, fret sum 8): string 1 is taken, so G4 moves to string 2.

These three are the tie-break fixtures required by §17.4: `fixtures/fingering/minimal-movement`, `fixtures/fingering/equal-cost-tie` and `fixtures/fingering/held-string`. Their expected output is the resolved positions above.

## 4. Strum and pick timing

All times are in MIDI ticks at 960 per quarter note (§22.1): ticks = fraction × 3840. An eighth-note grid step is 480 ticks and a spread of `1/128` is 30 ticks.

- A pattern is aligned to the bar start and repeats every `steps × grid` (§16.4).
- A chord-symbol event plays the steps that fall inside its duration.
- `D` plays the voicing's strings from lowest to highest, `U` from highest to lowest, each string `spread` after the one before.
- `d` and `u` play only the top four strings at velocity × 0.7. `X` plays every string as a dead note 1/64 long. `-` plays nothing and lets the strings ring. `.` stops them.
- Steps listed in `accent` add 12 to the velocity.
- In a pick pattern, `B` plucks the voicing's lowest note and a digit plucks that string of the voicing.
- Velocity starts from the dynamic in effect (§16.2): `mf` is 80.

## 5. Fixtures

Three render fixtures prove the renderer is repeatable. Each is one bar at 92 bpm in 4/4, with `meta.seed` 0 and no swing, offset or humanize, so nothing in them is random.

### `fixtures/render/strum-em`

Input: an acoustic guitar part with `"render": { "pattern": "strum8" }`, the `strum8` pattern and `Em-open` voicing from §23, and the bar `{Em}:1`.

`strum8` is `D - D U - U D U` on a `1/8` grid with spread `1/128` and accent on step 1. `Em-open` sounds E2 B2 E3 G3 B3 E4 (MIDI 40, 47, 52, 55, 59, 64) on strings 6 to 1.

| Step | Stroke | Start tick | String order | Tick of each string | Velocity |
| --- | --- | --- | --- | --- | --- |
| 1 | `D` | 0 | 6 5 4 3 2 1 | 0, 30, 60, 90, 120, 150 | 92 |
| 2 | `-` | 480 | none | | |
| 3 | `D` | 960 | 6 5 4 3 2 1 | 960, 990, 1020, 1050, 1080, 1110 | 80 |
| 4 | `U` | 1440 | 1 2 3 4 5 6 | 1440, 1470, 1500, 1530, 1560, 1590 | 80 |
| 5 | `-` | 1920 | none | | |
| 6 | `U` | 2400 | 1 2 3 4 5 6 | 2400, 2430, 2460, 2490, 2520, 2550 | 80 |
| 7 | `D` | 2880 | 6 5 4 3 2 1 | 2880, 2910, 2940, 2970, 3000, 3030 | 80 |
| 8 | `U` | 3360 | 1 2 3 4 5 6 | 3360, 3390, 3420, 3450, 3480, 3510 | 80 |

The fixture passes when the decoded MIDI has exactly these 36 note-ons, and two runs produce byte-identical files.

### `fixtures/render/pick-travis-g`

Input: the same part with the `pick-travis` pattern from §16.4 (`B 3 B 2 B 3 B 1` on a `1/8` grid), the `G-open` voicing and the bar `{G}:1`.

`G-open` sounds G2 B2 D3 G3 B3 G4 (MIDI 43, 47, 50, 55, 59, 67) on strings 6 to 1.

| Step | Symbol | Tick | Note | String |
| --- | --- | --- | --- | --- |
| 1 | `B` | 0 | G2 (43) | 6 |
| 2 | `3` | 480 | G3 (55) | 3 |
| 3 | `B` | 960 | G2 (43) | 6 |
| 4 | `2` | 1440 | B3 (59) | 2 |
| 5 | `B` | 1920 | G2 (43) | 6 |
| 6 | `3` | 2400 | G3 (55) | 3 |
| 7 | `B` | 2880 | G2 (43) | 6 |
| 8 | `1` | 3360 | G4 (67) | 1 |

Eight note-ons, each at velocity 80.

### `fixtures/render/bend-against-ringing-string`

This is the per-string bend check that §24.3 asks for: one string bends while another rings, and the ringing string must not move.

Input: an electric guitar part with fixed positions and the two-voice bar

```
E4:1(letring)@s1f0 // R:1/4 G4:3/4(bend=0>2)@s2f8
```

The part has positions, so it renders in `per-string` mode (§16.9).

| What | Expected |
| --- | --- |
| E4 (64) | Note-on at tick 0 on string 1's channel; held to tick 3840 (`letring`) |
| G4 (67) | Note-on at tick 960 on string 2's channel, velocity 80 |
| Pitch-bend range | Set to ±12 semitones on each channel that plays a bend, before the first note (§16.8) |
| Bend start | Pitch bend at center (8192) on string 2's channel at tick 960 |
| Bend end | Pitch bend 9557 on string 2's channel: 2 semitones of a 12-semitone range is 8192 + 1365 |
| Between | Values on string 2's channel never decrease from tick 960 to the end of the bend |
| String 1's channel | No pitch-bend event other than center, anywhere in the file |

The last row is the assertion that matters. If it fails, the open E goes sharp with the bend, which is exactly what a producer would hear and have to fix.

### What "repeatable" means

For every render fixture:

1. Two runs on the same machine produce byte-identical MIDI files.
2. The decoded event list equals `expected.midi-events.json` ([fixtures/README.md](../fixtures/README.md)).
3. Changing `meta.seed` does not change the output when no humanize rule is active.
4. With `humanize` on, the same seed gives the same output and a different seed gives a different one (§16.7).

## 6. Preview and commit

The resolver's choices are shown in a preview and kept only when the user commits them (§17.2). Two checks belong in the test suite.

**Preview leaves the source bytes untouched.**

1. Read the song file and record the SHA-256 of its bytes.
2. Resolve fingering and voicings, render a preview, export MIDI and tab.
3. Read the file again. The bytes must be identical: same hash, same modification of nothing. The `songHash` (§19.3) must also be unchanged.
4. The same holds when the resolver fails with `E-UNPLAYABLE` and when the preview is cancelled.

**An explicit commit survives save and reload.**

1. Start from a song with a chord-symbol event that has no voicing and a note that has no position.
2. Resolve, then commit the result. The commit is one batch (§15.3): a `fingering` operation with the chosen positions, the voicing added to `definitions.voicings` under a name, and a `set` that binds the event to it.
3. The batch respects locks and instance scope: committing through `chorus.2` writes an override for that instance only, and a locked target fails with `E-LOCKED` and changes nothing.
4. Save the song in canonical form, close it, reload it.
5. The committed positions are present and fixed (no `?`), the voicing is in `definitions`, and resolving again reports no inference for those events.
6. Rendering the reloaded song gives the same MIDI as the preview did.

A committed voicing from the default table is copied into the file under the table's id (for example `F-e1`), so the song renders the same with any future version of the table.

## 7. Decisions this document makes, and what is still open

Decisions made here, to confirm with the implementation:

- The table's format, id scheme, coverage, and the rule that an entry contains exactly the chord's tones.
- Matching by pitch class, and handling a capo by moving the chord down before lookup.
- The profile name `default-0.1`.

Open in the specification. Each of these blocks freezing `expected.midi-events.json` for the fixtures in section 5:

- **Where a strum's spread is anchored.** Section 5 assumes the first string of a stroke sounds on the grid and the others follow. The stroke could instead be centered on the grid or end on it.
- **Note lengths inside a strum.** §16.4 says the last stroke rings until the event ends. It does not say whether a string struck again is cut at the new stroke, or how the 90% gate of §16.3 applies to strummed strings.
- **Which string gets which channel** in `per-string` mode. §23.3 gives the channel range for a part but not the order.
- **Bend sampling.** §16.8 says the curve passes through the points, evenly spaced. It does not give the interpolation between points, the number of pitch-bend events, whether the points span the written or the sounding length, or whether the bend returns to center after the note.
- **A pick step for a string the voicing does not use**, such as step `6` on `D-open`.
- **Whether the §17.4 order is right.** Minimizing movement before fret sum sends `A3 D4` to seventh position (section 3). If that is not wanted, the rule needs a term for absolute position. This is the "reference voicings" open question in §24.1; it stays open until a guitarist has reviewed the table and these examples.
