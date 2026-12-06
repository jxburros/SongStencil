# Studio handoff documents

These documents cover the "First working studio handoff" section of the [repository checklist](../Song-Stencil-Repo-Checklist.md): what the first implementation has to do so that a song written in notation arrives in Pro Tools as MIDI a producer does not have to rebuild (§24.3 of the [specification](../spec/songstencil-0.1.md)).

> **Status: planned.** No code exists yet. Each document records the contract the first implementation will follow. The decisions these documents first made on their own are now in the specification; each document ends by saying what is specified and what is still open. [spec-status.md](spec-status.md) is the section-by-section audit.

| Checklist item | Document | What exists today |
| --- | --- | --- |
| Shared TypeScript core | [core.md](core.md) | The contract: functions, exact types, diagnostic shape |
| CLI | [cli.md](cli.md) | Commands, exit codes, file naming, partial-selection syntax, where the conversion report goes |
| MusicXML import | [musicxml-import.md](musicxml-import.md) | Import rules and the specification of the MuseScore fixture. The MuseScore export itself is not checked in |
| Reference guitar renderer | [guitar-renderer.md](guitar-renderer.md), [../spec/voicings-0.1.json](../spec/voicings-0.1.json) | Draft default voicing table (279 shapes), tie-break rules with worked examples, strum, pick and bend fixtures with expected MIDI events |
| MIDI export | [midi-export.md](midi-export.md) | Track layout, channel plan, split files, report contents |
| Conformance tests | [../fixtures/README.md](../fixtures/README.md) | Fixture format and 22 fixtures with hand-derived expected results. None has been run |
| Studio acceptance | [studio-acceptance.md](studio-acceptance.md) | Procedure and record template. No session has been run |

Section references (§n) point to the specification. Where a document and the specification disagree, the specification wins.
