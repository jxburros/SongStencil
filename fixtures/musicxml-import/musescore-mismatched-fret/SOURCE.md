# Source of this fixture

`input.musicxml` is the `musescore-guitar-lick` export with one edit: the D5's TAB `<fret>` changed from 10 to 11, so the position no longer produces the note's pitch. The importer keeps the position as written, the song fails validation with `E-POSITION` at that note, and the import is a draft (docs/musicxml-import.md section 2).
