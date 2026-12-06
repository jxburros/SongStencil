# Song Stencil Cheat Sheet: Syntax and Edit Paths

This is a quick reference for Song Stencil v0.1 (draft). The specification, [`songstencil-0.1.md`](songstencil-0.1.md), is normative and wins on any disagreement. `§n` below points to the spec section. Unless noted, examples assume **4/4, where a bar is `1`** (bar length = beats × 1/unit; 3/4 and 6/8 are both `3/4` long but are different meters, §5.2). Fret examples assume standard tuning, no capo.

---

## 1. Music strings (compact form, §9)

One string = one bar of one part. Tokens are separated by single spaces. Each voice must add up to the bar length.

```
event    = body ":" duration mods? position? tag?        (§9.1)
mods     = "(" mod ("," mod)* ")"        mod = name | name=value
position = "@s<string>f<fret>" + optional "?"
tag      = "#slug"
```

Read left to right: what sounds, how long, how it is played, where on the neck, what it is called.

```
G5:1/4(bend=0>2)@s1f15#hook-peak
```

### Bodies (§9.2)

| Body | Syntax | Example |
| --- | --- | --- |
| Note | pitch (`C4` = MIDI 60; accidentals `# ## b bb n`) | `F#4:1/8` |
| Chord | `[pitches]`, listed low to high | `[E2 B2 E3 G#3]:1/4` |
| Rest | `R` | `R:1/2` |
| Whole-bar rest | `R` alone in the bar | `R` |
| Chord-symbol event (strum or pick by rule) | `{symbol}` | `{Am7}:1/2` |
| Drum hit / set | drum name / `[names]` | `kick:1/4`, `[kick hh.closed]:1/8` |

Every event has an explicit duration, and there is no sticky duration (§9.3). A string with no duration, or any other grammar failure, is `E-SYNTAX`.

### Durations (§5.1, §9.3)

Fractions are `n/d` or `n`. Write them reduced (`2/4` becomes `1/2`, `4/4` becomes `1`). Decimals like `0.25` are invalid.

| Note | Fraction | Note | Fraction |
| --- | --- | --- | --- |
| Whole | `1` | Half / dotted half | `1/2` / `3/4` |
| Quarter / dotted quarter | `1/4` / `3/8` | Eighth / dotted eighth | `1/8` / `3/16` |
| Sixteenth | `1/16` | Thirty-second | `1/32` |
| Double-dotted quarter | `7/16` | Quarter triplet | `1/6` |
| Eighth triplet | `1/12` | Sixteenth triplet | `1/24` |
| Eighth quintuplet | `1/10` | `grace` | no written time, not counted in the sum |

```
E4:1/12 G4:1/12 A4:1/12 B4:3/4      eighth triplet (3/12 = 1/4) + dotted half = 1
D5:grace E5:1/4 G5:3/4              grace note steals time from the next event (§16.3)
```

### Ties and voices (§9.4)

- `tie` joins a note to the next same-pitch note in the same voice and part. The next note may be in the next bar and is written normally. A tie with no continuation is `E-TIE-DANGLING`.
- `//` (with spaces) separates voices. Each voice must sum to the bar.

```
E2:1/2 E2:1/2 // R:1/4 [G3 B3]:1/4 R:1/4 [G3 B3]:1/4
```

### Bar shorthands (§9.8)

| Token | Meaning | Counts as |
| --- | --- | --- |
| `R` / `R*n` | whole-bar rest / n of them | 1 / n bars |
| `%` / `%*n` | repeat the previous bar of this part exactly / n times | 1 / n bars |

`%` must not be the first bar of a section (`E-REPEAT-START`); a pickup does not count as a previous bar. It copies events, modifiers and positions but not tags. Example for a 4-bar section: `["R*2", "E4:1", "%"]`.

### Dynamics marks (§9.9)

Zero-length tokens placed between events: `!pp !p !mp !mf !f !ff !fff`, `!cresc`, `!dim`, `!sfz`. A `!cresc` or `!dim` needs a later dynamic mark in the same part, or it is `E-HAIRPIN-OPEN`.

```
!p E4:1/4 G4:1/4 !cresc B4:1/4 D5:1/4 !f
```

### Whitespace (§9.10)

One or more ASCII spaces separate tokens, and canonical form uses exactly one. Spaces appear only inside `[ ]`. There is no escaping.

### Harmony-track chords (§9.6, §6.3)

A section's `chords` harmony track is an array of bare chord symbols, one string per bar, with no braces. `N.C.` means no chord. Every bar must sum like any other part. When the section declares a pickup, `chords` is instead an object shaped like a part entry (§8.1); use the object form only then.

```
"C:1/2 G/B:1/2"      "N.C.:1"
"chords": { "pickup": "N.C.:1/4", "bars": ["Em:1/2 C:1/2", "G:1/2 D:1/2"] }
```

Chord symbol = root + quality + extensions + alterations + optional `/bass`. Quality tokens are a closed list; anything else is `E-VOCAB`.

| Group | Tokens |
| --- | --- |
| Triads | (none) major, `m`, `dim`, `aug`, `sus2`, `sus4`, `5` |
| Sixths | `6`, `m6` |
| Sevenths | `7`, `maj7`, `m7`, `mMaj7`, `m7b5`, `dim7` |
| Extended | `9 maj9 m9 11 m11 13 maj13 m13` |
| Added | `add9 add11 add13` |
| Alterations, in this order after the quality | `b5 #5 b9 #9 #11 b13` (e.g. `7b9#11`) |

### Drum names (§9.7)

`kick kick.2 snare snare.rim snare.ghost stick clap hh.closed hh.pedal hh.open tom.high tom.mid tom.low tom.floor crash crash.2 ride ride.bell china splash tamb cowbell shaker`

```
[kick hh.closed]:1/4 [snare hh.closed]:1/4 [kick hh.closed]:1/4 [snare hh.closed]:1/4
```

---

## 2. Modifiers, position and tags

### Articulations (§11.1)

These are listed in canonical order.

| Name | Meaning |
| --- | --- |
| `stac` | staccato, 50% |
| `stacc` | staccatissimo, 25% |
| `ten` | tenuto |
| `acc` | accent |
| `marc` | marcato |
| `legato` | slurred into the next note |
| `fermata` | hold |
| `ghost` | ghost note |

### Techniques (§11.2)

These are listed in canonical order.

| Name | Value form | Notes |
| --- | --- | --- |
| `bend` | single number (pre-bend) or point list `a>b>c` in semitones | `2` pre-bend held for the whole note; `0>2` up a whole step, `2>0` release, `0>2>0` bend and release; a list has 2 to 8 points |
| `vib` | flag, or `light` / `wide` | |
| `slide` | flag, or `in-below` `in-above` `out-down` `out-up` | The flag form needs the same string on both notes |
| `hammer`, `pull` | flag | On the destination note, same string; hammer goes to a higher fret, pull to a lower one |
| `tap`, `pm`, `dead`, `letring` | flag | |
| `harm` | `natural` `artificial` `pinch` | Pitch written is the sounding pitch |
| `trem` | fraction | `trem=1/32` |
| `arp` | `up` `down` | On a chord |

### Other modifiers (§11.3)

| Name | Value |
| --- | --- |
| `tie` | flag |
| `dyn` | `pp`..`fff`, for this event only |
| `vel` | integer 1 to 127 |
| `pattern` | pattern id (chord-symbol events) |
| `voicing` | voicing id (chord-symbol events) |
| `cue` | flag |
| `x-<vendor>.<name>` | custom, declared in `definitions` (§20) |

An unknown modifier is `E-VOCAB`.

### Canonical modifier order (§19.2)

Articulations (§11.1 order), then techniques (§11.2 order), then `tie`, `dyn`, `vel`, `pattern`, `voicing`, `cue`, then `x-` modifiers alphabetically. After the modifiers come the position, then the tag.

```
E4:1/4(stac,acc)      B3:1/2(bend=0>2>0,vib)      B4:1(vib,letring)@s2f12
{G}:1/2(pattern=pick-travis,voicing=G-open)
```

### Position and strings (§10.3, §17.1, §7.3)

- Compact `@s<string>f<fret>` is the same as `{string, fret, auto:false}`. A trailing `?` means `auto:true`: the resolver chose it and may redo it. No `?` means fixed.
- **String 1 is the highest.** In standard tuning, string 1 = E4 (64), 2 = B3 (59), 3 = G3 (55), 4 = D3 (50), 5 = A2 (45), 6 = E2 (40).
- **Pitch = open string + capo + fret**, and frets are relative to the capo. Exceptions: `harm` (written pitch is the sounding harmonic) and `bend` (written pitch is the fretted note before bending). A mismatch is `E-POSITION`.
- Chord notes carry positions individually: `[E3@s5f7 B3@s4f9 E4@s3f9]:1/2`. In expanded form a chord uses `positions`, an array aligned with `pitches`, with `null` for a note that has no position (§10.2). Chord-symbol events carry no positions in the source; their fingering is a voicing (§16.5).
- Examples: `E5:1/4@s1f12`, `D5:1/8(pull)@s1f10`, and with capo 2, `A4:1/4@s1f3` (64 + 2 + 3 = 69 = A4).

### Tags (§13.2)

`#slug`: lowercase letters, digits, `-` and `_`, starting with a letter, at most 48 characters. The `#` is how a tag is written in strings and paths, not part of the slug (`name` in `tag` / `untag` has no `#`). A slug must not start with `x-` (§20.1). A tag is unique across the source file (`E-TAG-DUP` otherwise) and follows its event through edits. In the resolved song it is qualified by instance (`#hook-peak@chorus.2`).

---

## 3. Lyrics (§12)

`lyrics` sits on a section, keyed by vocal part id, with `bars` holding exactly one string per bar (plus an optional `pickup` string when the section declares a pickup; use `""` for a bar with no singing).

| Token | Meaning |
| --- | --- |
| `word` | A syllable that ends a word |
| `syl-` | A syllable followed by more of the same word |
| `_` | Melisma: the note continues the previous syllable |
| `/` | Line break (takes no note) |
| `//` | Stanza break (takes no note) |
| `"..."` | Syllable containing spaces or token characters, e.g. `"(oh)"` |

**Counting rule:** the number of syllable tokens (not `/` or `//`) must equal the bar's sung onsets, which are notes and chords in voice 1 that are not tie continuations and not `cue`. Rests, tie continuations, grace notes, chord-symbol events and drum hits take no syllable. A mismatch is `E-LYRIC-COUNT`.

| Music (4/4) | Lyrics | Onsets |
| --- | --- | --- |
| `R:1/4 E4:1/4 G4:1/4 A4:1/4` | `Hold the line /` | 3 |
| `B4:1/2 A4:1/4 G4:1/4` | `while it bends //` | 3 |
| `G4:1/2(tie) G4:1/4 A4:1/4` | `so long` | 2 (tie continuation has no syllable) |
| `G4:1/2 A4:1/4 B4:1/4` | `hel- lo _` | 3 (melisma) |

Any edit that changes a bar's sung-onset count (`replace`, `insert`, `delete`, `tacet`, ...) needs a `lyrics` change in the same batch or override list. Counts are checked after the whole list runs, so order does not matter; no operation moves syllables for you (§12.3).

---

## 4. Addressing (§13)

### Path grammar (§13.1)

```
path  = scope ("/" track)? ("/" bars)? ("/" point)? ("/v" voice)?
scope = section-id | instance-id | "song" | "#" tag
track = part-id | "chords" | "lyrics/" part-id
bars  = "bar " n | "bar " n "-" m | "pickup"
point = "@" fraction
```

| Path | Points at |
| --- | --- |
| `chorus` | The chorus **definition**, which affects every instance that does not override that spot |
| `chorus.2` | The second chorus **instance** only |
| `chorus.2/lead` | The lead part in chorus 2 |
| `chorus.2/lead/bar 2` | Bar 2 (section bar, 1-based) |
| `chorus.2/lead/bar 2/@1/4` | The event starting at offset 1/4 (voice 1) |
| `chorus.2/lead/bar 2/@1/4/v2` | The same position in voice 2 |
| `verse/vox/bar 1-4` | Bars 1 to 4 of the definition |
| `verse/gtr/pickup` | The pickup bar |
| `song/bar 33` | Unrolled song bar, **read-only** in v0.1 |
| `#hook-peak` | The tagged event |
| `verse/chords/bar 2` | Harmony track (`chords` is reserved) |
| `chorus.2/lyrics/vox/bar 1` | Lyric syllables (`lyrics` is reserved) |

Reserved names: a part id or section id MUST NOT be `chords` or `lyrics`, and a section id MUST NOT be `song`. Part ids, section ids, tags, pattern ids and voicing ids MUST NOT start with `x-`; a key `x-<vendor>` in an object keyed by such names is extension data (§20.1).

**`@fraction` parsing:** a segment starting with `@` always consumes a whole fraction, so `bar 2/@3/8/v2` splits as `bar 2`, `@3/8`, `v2`.

A point with no event starting there is an error for operations that need an event, and a valid insertion point for `insert`.

### Selectors and filters (§13.3)

| Selector | Matches |
| --- | --- |
| `verse.*` | Every verse instance |
| `*` | Every instance (scope) or every part (part segment) |
| `chorus.2/{gtr,lead}` | Several named parts |
| `chorus.2/[role=rhythm]` | Parts by role |
| `chorus.2/[instrument=guitar.*]` | Parts by instrument pattern |
| `verse/vox/bar 1-8/[pitch>=E5]` | Notes at or above E5 |
| `*/lead/[mod=bend]` | Every bent note in the lead part |

Filters in the final `[ ]`: `pitch` (with `= != < <= > >=`), `mod=<name>`, `type=<event type>`, `tag=<slug>`, `voice=<n>`. A selector that matches nothing is `W-EMPTY-SELECTOR` (warning) for reads and `E-REF` for edits.

### Definition vs. instance edits (§13.4)

- Through a section path (`chorus/...`), the change goes into the **definition** and every instance inherits it unless it overrides that spot.
- Through an instance path (`chorus.2/...`), an **override** is appended to that instance only.

### Overrides (§14.2)

- Override targets are **relative to the instance**. Inside `chorus.2`, `"target": "lead/bar 2"` means `chorus.2/lead/bar 2`. A target must not name another instance or the definition.
- Overrides run in list order on a fresh copy of the section, and the instance must still be valid afterward. A failure, including one that breaks a bar sum or lyric count, is `E-OVERRIDE` with the override's **zero-based** index and the underlying code as its cause (for example `E-LYRIC-COUNT`).
- **Edit only what changes.** Replacing a bar shadows the whole bar in that instance. To change one event, target its offset or tag so the rest stays inherited. A replacement at an event may be a sequence of events spanning exactly the original event's duration.

```json
{ "op": "replace", "target": "vox/bar 2/@0", "with": "B4:1/2 D5:1/4" }
```

In `chorus.2`, this replaces the held `B4:3/4` (3/4 = 1/2 + 1/4) and leaves the following `R:1/4` inherited. Pair it with a `lyrics` override so the two stay in step (`right now`).

---

## 5. Operations (§15)

Every operation has `op` and `target`. They run as atomic batches, and the result must validate. Fields are from §15.2; examples are one valid way to write each.

| Op | Fields | Example |
| --- | --- | --- |
| `replace` | `with`: music string(s) or expanded bar(s). The bar count must match the target | `{ "op": "replace", "target": "chorus/lead/bar 2", "with": "E5:1/4@s1f12 G5:1/4(bend=0>2)@s1f15#hook-peak E5:1/8@s1f12 D5:1/8(pull)@s1f10 B4:1/4(vib)@s2f12" }` |
| `set` | any of `dynamics` `pattern` `voicing` `mods` `render` `meter` `key` `tempo`; `mods` is an expanded modifier object merged into each targeted event (a named modifier replaces that name's value) | `{ "op": "set", "target": "chorus.2/gtr", "dynamics": "f" }` |
| `unset` | `keys`: array | `{ "op": "unset", "target": "chorus.2/gtr", "keys": ["dynamics"] }` |
| `transpose` | `by`: semitones; `spelling`: `key` (default), `sharps`, `flats`, `keep`. Harmony-track chords move only if the target includes `chords` | `{ "op": "transpose", "target": "verse.*/gtr/bar 1-4", "by": 2, "spelling": "key" }` |
| `octave` | `by`: octaves (transpose by 12n, spelling `keep`) | `{ "op": "octave", "target": "verse/vox/bar 1-4", "by": -1 }` |
| `shift` | `by`: signed fraction; `spill: true` carries events past the barline into the next bar (otherwise an error) | `{ "op": "shift", "target": "chorus/lead/bar 2", "by": "1/16" }` |
| `scale` | `factor`: fraction > 0. Target must be whole bars; times are multiplied from the target's start and the bar count never changes. Factor < 1: rests fill the freed end. Factor > 1: whatever is pushed past the end must be rest (dropped) or the op fails. A note crossing a barline is split into tied notes | `{ "op": "scale", "target": "verse/vox/bar 2", "factor": "1/2" }` turns `B4:1/2 A4:1/4 G4:1/4` into `B4:1/4 A4:1/8 G4:1/8 R:1/2`. `{ "op": "scale", "target": "chorus/vox/bar 2", "factor": "4/3" }` turns `B4:3/4 R:1/4` into `B4:1` (the pushed-out rest is dropped) |
| `insert` | `events`: music string. `target` must be a point path (there is no `at` field); replaces an equal span of rest in that voice, otherwise an error | `{ "op": "insert", "target": "verse.1/vox/bar 1/@0", "events": "D4:1/4" }` fills the leading `R:1/4` of `R:1/4 E4:1/4 G4:1/4 A4:1/4`. The new note is a fourth sung onset, so add a `lyrics` op to the same batch |
| `delete` | none; replaces the events with rests of the same duration | `{ "op": "delete", "target": "chorus.2/lead/bar 2/@1/4" }` |
| `tacet` | none; the part rests for the whole instance or section | `{ "op": "tacet", "target": "verse.2/lead" }` |
| `lyrics` | `bars`: syllable strings; `pickup`: syllable string (optional, replaces the pickup's lyric) | `{ "op": "lyrics", "target": "vox", "bars": ["Count the hours /", "till it ends //"] }` (inside `verse.2`) |
| `tag` / `untag` | `name`: slug without `#` | `{ "op": "tag", "target": "chorus/lead/bar 2/@0", "name": "lick-start" }` |
| `fingering` | `positions` (§17). Note target: one position, `"s1f15"` or `{ "string": 1, "fret": 15 }`. Chord target: array aligned with the pitches, low to high; a `null` entry clears that note. `null` instead of the whole value clears every targeted position. Several matches get the same value | Note: `{ "op": "fingering", "target": "outro/lead/bar 1/@0", "positions": "s1f7" }` moves `B4:1` from string 2 fret 12 (59 + 12) to string 1 fret 7 (64 + 7), both 71 = B4. Chord `[E3 B3 E4]:1/2` at the target: `"positions": ["s5f7", "s4f9", "s3f9"]` (45 + 7 = 52, 50 + 9 = 59, 55 + 9 = 64); `["s5f7", null, "s3f9"]` clears only B3; `null` clears all |
| `invert` | `around`: pitch | `{ "op": "invert", "target": "verse/vox/bar 1-2", "around": "E4" }` |
| `retrograde` | none; reverses event order in whole bars | `{ "op": "retrograde", "target": "verse/vox/bar 1" }` |
| `humanize` | `amount`: `light` `medium` `heavy`; writes the preset name to `render.humanize` at the target's level, notes never move (§16.6) | `{ "op": "humanize", "target": "chorus.2/gtr", "amount": "light" }` |

### Batches and proposals (§15.3)

```json
{ "batch": [
    { "op": "replace", "target": "chorus/lead/bar 2", "with": "E5:1/4@s1f12 G5:1/4(bend=0>2)@s1f15#hook-peak E5:1/8@s1f12 D5:1/8(pull)@s1f10 B4:1/4(vib)@s2f12" },
    { "op": "set", "target": "chorus.2/gtr", "dynamics": "f" }
  ],
  "author": "ai:anthropic",
  "reason": "Make the second chorus lift"
}
```

- A batch is applied to a copy of the song. If any operation fails or the result does not validate, nothing changes, and errors come back with zero-based operation indexes.
- A batch with `author` is a **proposal**: it is shown as a diff and applied only after the user accepts. Accepted AI batches get `provenance` entries.
- AI tools produce batches, never raw song files or MIDI.
- Operations are deterministic: the same song and batch always give byte-identical canonical output (§15.5).

### Locks (§15.4, §4.3)

A lock covers its target and everything beneath it. An operation whose target overlaps a locked path fails with `E-LOCKED`. A lock on a section path also covers every instance of that section; a lock on an instance path covers that instance only. Reads and exports ignore locks.

---

## 6. Common mistakes and error codes (§18.2–§18.4)

| Mistake | Code |
| --- | --- |
| Voice durations do not equal the bar length (or pickup length) | `E-BAR-SUM` |
| A part's bars (shorthands counted) or the harmony track's bars differ from the section's `bars` | `E-BAR-COUNT` |
| Part missing from a section's `parts` / part not declared | `E-PART-MISSING` / `E-PART-UNKNOWN` |
| Pickup declared but a non-tacet part or the harmony track has no `pickup` string | `E-PICKUP-MISSING` |
| Decimal, negative or zero-denominator fraction (`0.25`) | `E-FRACTION` |
| Grammar failure (no duration, bad pitch, malformed string) | `E-SYNTAX` |
| Unknown key, wrong type or missing required field with no more specific code | `E-SCHEMA` |
| Unknown modifier, drum, chord quality or instrument | `E-VOCAB` |
| Pitch outside MIDI 0 to 127 | `E-PITCH-RANGE` |
| Fret does not give the written pitch, or names a missing string | `E-POSITION` |
| `hammer`, `pull` or `slide` crosses strings | `E-LEGATO-STRING` |
| Fingering resolver cannot place the notes | `E-UNPLAYABLE` |
| `tie` with no same-pitch continuation in the same voice | `E-TIE-DANGLING` |
| Syllable count differs from sung onsets | `E-LYRIC-COUNT` |
| `!cresc` or `!dim` with no ending dynamic mark | `E-HAIRPIN-OPEN` |
| Two events share a tag | `E-TAG-DUP` |
| Path, tag, pattern or voicing does not resolve, or an edit selector matches nothing | `E-REF` |
| `%` as the first bar of a section | `E-REPEAT-START` |
| Override fails or leaves its instance invalid (zero-based index, underlying code as cause) | `E-OVERRIDE` |
| Operation touches a locked path | `E-LOCKED` |
| Meter change not at offset 0 | `E-METER-OFFSET` |
| One MIDI file needs more than 15 pitched channels (export only) | `E-CHANNELS` |
| Partial selection is malformed or cuts a tie, ramp, hairpin or technique | `E-SELECTION` |
| Full-song export of a draft | `E-DRAFT` |
| Major version newer than the reader supports, or old (`jxm`) and new markers with different values | `E-VERSION` |
| Instance id is not `<section>.<n>` in order | `E-INSTANCE-ID` |
| `global` lacks key, meter or tempo / empty arrangement | `E-GLOBAL` / `E-ARRANGEMENT-EMPTY` |
| Note outside the part's range | `W-RANGE` (warning) |
| Chord-symbol event differs from the harmony track | `W-HARMONY` (warning) |
