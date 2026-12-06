# Reference guitar renderer

The reference guitar renderer turns chord-symbol events and unfingered notes into fingered, timed guitar notes: which shape, which string, when each string sounds. Its output must be the same on every machine, because the studio handoff depends on a strum and a bend sounding the way they were heard in preview.

> **Status: implemented in `songstencil` 0.1.0.** The rules below are in the specification, the default voicing table is published as a draft in [`spec/voicings-0.1.json`](../spec/voicings-0.1.json), and the fixtures in sections 3 and 5 pass with their hand-derived expected output. The voicing table still needs a guitarist's review (§24.1). The checklist's "preview leaves source bytes untouched" holds by construction (the library never writes files; `resolve` and `export` read the song and return new objects) but has no dedicated fixture yet. Section references (§n) point to the [specification](../spec/songstencil-0.1.md).

## 1. What the renderer decides

| Decision | Rule | Spec |
| --- | --- | --- |
| Which voicing a chord-symbol event uses | Section 2 | §16.5, §17.5 |
| Which string and fret an unfingered note uses | Section 3 | §17.3, §17.4 |
| When each string of a strum or pick pattern sounds, and for how long | Section 4 | §16.4 |
| Which MIDI channel a string uses, and how a bend is written | Section 5, [midi-export.md](midi-export.md) | §16.8, §16.9 |

The renderer reads the resolved song and adds to it. It never writes to the source (section 6).

## 2. Default voicings

### Order of choice

A chord-symbol event takes the first of these that applies (§16.5):

1. its own `voicing` modifier;
2. the `voicing` set by the cascade (§14.1);
3. a matching playable voicing in the file's `definitions.voicings`; when several match, the one whose id sorts first;
4. the default voicing table, chosen by the rules below (§17.5).

Choices 3 and 4 are inferences. Each is recorded in the resolved model with `"voicingAuto": true` (§10.4) and listed in the conversion report as `inferred`.

### The table

[`spec/voicings-0.1.json`](../spec/voicings-0.1.json) holds one table, `guitar-standard`, for six-string guitars in standard tuning (`guitar.acoustic`, `guitar.electric`, `guitar.nylon`). It has 279 entries:

| Group | Id form | Count | Covers |
| --- | --- | --- | --- |
| Open shapes | `<chord>-open` | 43 | Common open chords: major, minor, `7`, `maj7`, `m7`, `sus2`, `sus4`, `5`, `add9`, `6`, `m6`, and seven slash chords |
| E-form barre shapes | `<chord>-e<fret>` | 84 | Root on string 6, frets 1 to 12: major, `m`, `7`, `m7`, `maj7`, `5`, `sus4` |
| A-form barre shapes | `<chord>-a<fret>` | 152 | Root on string 5, frets 1 to 12: major, `m`, `7`, `m7`, `maj7`, `5`, `sus2`, `sus4`, `dim`, `m7b5`; `dim7` and `9` from fret 2 and `aug` from fret 3 |

Each entry has the same shape as a voicing in a song file (§16.5):

```json
{ "id": "G-open", "chord": "G", "positions": ["s6f3", "s5f2", "s4f0", "s3f0", "s2f0", "s1f3"] }
```

Properties of every entry (§17.5), checked by script when the table was generated:

- The sounding pitch classes are the chord's tones from §6.3, plus the bass note of a slash chord, and nothing else.
- The perfect fifth may be left out of a chord of four or more tones. No other tone may. This admits the usual open C7 (`x32310`, id `C7-open`) and the four-string ninth shapes (`C9-a3`).
- The lowest note is the root, or the named bass of a slash chord.
- Fretted notes span at most 4 frets (§17.3 rule 3) and no fret is above 15.
- Ids contain no `#`. Roots on black keys are spelled with flats (`Db`, `Eb`, `Gb`, `Ab`, `Bb`), and a slash is written `-over-` (`D-over-Gb-open` is D/F#).

### Matching an event to the table

1. Take the event's chord symbol. Compare by pitch class, so `F#m` matches the entry spelled `Gbm`.
2. If the part has a capo, move the chord down by the capo's number of semitones before looking it up. Positions are relative to the capo (§7.3), so the shape for C played with capo 2 sounds D.
3. Keep the entries with the same root pitch class, quality and bass pitch class.
4. Drop entries that are not playable on the part: a fret plus the capo above the part's `frets`.
5. Choose among the rest with the fingering rule in section 3. If two entries give the same cost, the id that sorts first wins.
6. If nothing is left, fail with `E-UNPLAYABLE` and ask for an explicit voicing.

Not covered: extended chords other than `9` (`maj9`, `m9`, `11`, `13` and their variants), altered chords, most slash chords, and any part that is not a six-string guitar in standard tuning. When no table entry matches, on a guitar or on any other stringed instrument or tuning (bass, ukulele, mandolin, banjo, twelve-string, open tunings), the resolver generates candidate shapes by the rules in §17.5: open-position shape first, a bass plays the root. Only a chord that cannot be fitted on the strings fails with `E-UNPLAYABLE`.

## 3. Tie-break rules

The reference profile is `default-0.1` (§17.4, §22).

For each instance and part:

1. List the onsets in order of time, then voice, then chord-member order (low to high).
2. Consider every assignment of a string and fret to every note that needs one and satisfies the constraints of §17.3: reachable fret, one note per string at a time, span at most 4 frets (5 above fret 12), `hammer`, `pull` and flag `slide` on one string, fixed positions untouched.
3. Among those, choose the assignment with, in this order:
   1. the smallest total hand movement. The hand starts each instance at the nut, so the first onset with fretted notes costs its lowest fretted fret, and each later one costs the absolute change in lowest fretted fret. An onset with only open strings costs nothing and keeps the hand where it was;
   2. the smallest sum of all fret numbers;
   3. the smallest sequence of (string number, fret) pairs, compared in event order.
4. Fixed positions are part of the calculation: they are never changed, and they pull nearby notes toward their position.

A selection is fingered with the context of its whole instance, so a partial export has the same fingering as the full one.

### Worked examples

Standard tuning, no capo, no fixed positions. Each is a fixture with the result as `expected.resolved.json`.

**Two notes in a row: `A3:1/2 D4:1/2`** ([`fixtures/fingering/minimal-movement`](../fixtures/fingering/minimal-movement/))

| Assignment | Movement | Fret sum | |
| --- | --- | --- | --- |
| A3 `s3f2`, D4 `s2f3` | 2 + 1 = 3 | 5 | chosen |
| A3 `s3f2`, D4 `s3f7` | 2 + 5 = 7 | 9 | |
| A3 `s4f7`, D4 `s3f7` | 7 + 0 = 7 | 14 | |

Starting the hand at the nut is what keeps this phrase in second position. Without it, seventh position would win on movement alone.

**An equal-cost tie: the chord `[E3 B3 C#4]:1`** ([`fixtures/fingering/equal-cost-tie`](../fixtures/fingering/equal-cost-tie/))

| Assignment | Movement | Fret sum | Pairs in event order | |
| --- | --- | --- | --- | --- |
| E3 `s4f2`, B3 `s2f0`, C#4 `s3f6` | 2 | 8 | (4,2) (2,0) (3,6) | chosen |
| E3 `s4f2`, B3 `s3f4`, C#4 `s2f2` | 2 | 8 | (4,2) (3,4) (2,2) | |

Both cost the same. The third rule decides at the second pair: (2,0) sorts before (3,4).

**A held note that occupies a string: `E4:1 // R:1/2 G4:1/2`** ([`fixtures/fingering/held-string`](../fixtures/fingering/held-string/))

| Assignment | Movement | Fret sum | |
| --- | --- | --- | --- |
| E4 `s2f5`, G4 `s1f3` | 5 + 2 = 7 | 8 | chosen |
| E4 `s1f0`, G4 `s2f8` | 0 + 8 = 8 | 8 | |
| E4 `s1f0`, G4 `s1f3` | | | not allowed: string 1 is still sounding |

Played one after the other these notes would be `s1f0` then `s1f3`. Because E4 is held, the two notes need two strings, and the cheapest pair moves E4 to string 2.

## 4. Strum and pick timing

All times are in MIDI ticks at 960 per quarter note (§22.1): ticks = fraction × 3840. An eighth-note grid step is 480 ticks and a spread of `1/128` is 30 ticks. The rules are §16.4.

- A pattern is aligned to the bar start and repeats every `steps × grid`.
- A chord-symbol event plays the steps that fall inside its duration.
- `D` plays the voicing's strings from lowest to highest, `U` from highest to lowest. The first string of a stroke sounds exactly on the grid step and each later string `spread` after the one before.
- A string sounds until it is struck again, a `.` step stops it, or the chord-symbol event ends. The 90% gate of §16.3 does not apply to pattern strokes.
- `d` and `u` play only the four highest-pitched strings of the voicing at velocity × 0.7. `X` plays every string as a dead note 1/64 long. `-` plays nothing and lets the strings ring.
- Steps listed in `accent` add 12 to the velocity.
- In a pick pattern, `B` plucks the voicing's lowest note and a digit plucks that string of the voicing. A digit for a string the voicing does not use plays nothing and is reported as `omitted`.
- Velocity starts from the dynamic in effect (§16.2): `mf` is 80.

## 5. Render fixtures

Three fixtures prove the renderer is repeatable. Each is one bar at 92 bpm in 4/4 with no swing, offset or humanize, so nothing in them is random. Each has the full decoded event list as `expected.midi-events.json`.

In all three the guitar is the only part and renders in `per-string` mode, so it uses channels 1 to 6 and string *n* is on channel *n* (§16.9).

### [`fixtures/render/strum-em`](../fixtures/render/strum-em/)

An acoustic guitar with `"render": { "pattern": "strum8", "voicing": "Em-open" }` and the bar `{Em}:1`.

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

36 note-ons. Each note ends when its string is struck again, and the last six end at tick 3840.

### [`fixtures/render/pick-travis-g`](../fixtures/render/pick-travis-g/)

The same part with the `pick-travis` pattern from §16.4 (`B 3 B 2 B 3 B 1` on a `1/8` grid), the `G-open` voicing and the bar `{G}:1`. `G-open` sounds G2 B2 D3 G3 B3 G4 (MIDI 43, 47, 50, 55, 59, 67) on strings 6 to 1.

| Step | Symbol | Tick | Note | String and channel | Ends at |
| --- | --- | --- | --- | --- | --- |
| 1 | `B` | 0 | G2 (43) | 6 | 960 |
| 2 | `3` | 480 | G3 (55) | 3 | 2400 |
| 3 | `B` | 960 | G2 (43) | 6 | 1920 |
| 4 | `2` | 1440 | B3 (59) | 2 | 3840 |
| 5 | `B` | 1920 | G2 (43) | 6 | 2880 |
| 6 | `3` | 2400 | G3 (55) | 3 | 3840 |
| 7 | `B` | 2880 | G2 (43) | 6 | 3840 |
| 8 | `1` | 3360 | G4 (67) | 1 | 3840 |

Eight note-ons, each at velocity 80.

### [`fixtures/render/bend-against-ringing-string`](../fixtures/render/bend-against-ringing-string/)

This is the per-string bend check that §24.3 asks for: one string bends while another rings, and the ringing string must not move. An electric guitar with fixed positions plays the two-voice bar

```
E4:1(letring)@s1f0 // R:1/4 G4:3/4(bend=0>2)@s2f8
```

| What | Expected (§16.3, §16.8) |
| --- | --- |
| E4 (64) | Channel 1, tick 0 to 3840 (`letring`), velocity 80 |
| G4 (67) | Channel 2, tick 960 to 3552: 90% of the written 2880 ticks, velocity 80 |
| Pitch-bend range | Controllers 101 = 0, 100 = 0, 6 = 12, 38 = 0 on channel 2 at tick 0 |
| Bend | 88 pitch-bend events on channel 2: 8192 at tick 960, one every 30 ticks, 9557 at tick 3552. A straight line from 0 to 2 semitones over the sounding length |
| Reset | Pitch bend 8192 on channel 2 at tick 3840, the end of the song |
| Channel 1 | No pitch-bend event and no bend-range controllers, anywhere in the file |

The last row is the assertion that matters. If it fails, the open E goes sharp with the bend, which is exactly what a producer would hear and have to fix.

### What "repeatable" means

For every render fixture:

1. Two runs on the same machine produce byte-identical MIDI files.
2. The decoded event list equals `expected.midi-events.json` ([fixtures/README.md](../fixtures/README.md)).
3. Changing `meta.seed` does not change the output when no humanize rule is active.
4. With `humanize` on, the same seed gives the same output and a different seed gives a different one (§16.7). No fixture covers this yet.

## 6. Preview and commit

The resolver's choices are shown in a preview and kept only when the user commits them (§17.2). Two checks belong in the test suite. Neither can be written as a static fixture: both need a running implementation.

**Preview leaves the source bytes untouched.**

1. Read the song file and record the SHA-256 of its bytes.
2. Resolve fingering and voicings, render a preview, export MIDI and tab.
3. Read the file again. The bytes must be identical, and the `songHash` (§19.3) unchanged.
4. The same holds when the resolver fails with `E-UNPLAYABLE` and when the preview is cancelled.

**An explicit commit survives save and reload.**

1. Start from a song with a chord-symbol event that has no voicing and a note that has no position.
2. Resolve, then commit the result. The commit is one batch (§15.3): a `fingering` operation with the chosen positions, the voicing added to `definitions.voicings` under a name, and a `set` that binds the event to it.
3. The batch respects locks and instance scope: committing through `chorus.2` writes an override for that instance only, and a locked target fails with `E-LOCKED` and changes nothing.
4. Save the song in canonical form, close it, reload it.
5. The committed positions are present and fixed (no `?`), the voicing is in `definitions`, and resolving again reports no inference for those events.
6. Rendering the reloaded song gives the same MIDI as the preview did.

A committed voicing from the default table is copied into the file under the table's id (for example `F-e1`), so the song renders the same with any future version of the table (§17.5).

## 7. What is still open

- **Review by a guitarist.** The table, the fingering cost and the three worked examples were derived on paper and by script. The tie example picks an open B under a sixth-fret C#, which is legal and awkward. §24.1 keeps "reference voicings" open until a player has reviewed them and an implementation has run the fixtures.
- **Luthier as the reference.** §22.5 names Luthier's MIDI export as the reference for strums and picks. The stroke rules now in §16.4 were not compared with Luthier's code and should be before they are frozen.
- **Vibrato and slide fixtures.** §16.8 gives their curves and the sampling rule; only the bend has a fixture.
- **Coverage.** Other instruments and tunings, and the chords listed at the end of section 2.
