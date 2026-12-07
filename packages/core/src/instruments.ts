// The standard instrument catalogue (§7.2): range, notation, General MIDI program, strings, and the
// names and MusicXML sound ids an importer uses to recognise each instrument (§22.3).

export type InstrumentFamily =
  | "guitar" // fretted, plucked or strummed: guitars, ukuleles, banjos, mandolins, bouzoukis
  | "bass" // bass guitars and the upright bass
  | "keys"
  | "voice"
  | "strings" // bowed strings
  | "woodwind"
  | "brass"
  | "mallets" // pitched percussion: glockenspiel, vibraphone, marimba, xylophone, bells, timpani, steel pan
  | "plucked" // unfretted plucked: harp, koto, sitar, shamisen, kalimba
  | "synth"
  | "drums";

export interface InstrumentInfo {
  /** Display name, used as the default part name. */
  name: string;
  /** Playable low and high sounding pitches. */
  range: [string, string];
  /** Notated with an octave clef (treble 8vb, bass 8vb): written an octave above sounding (§7.2). */
  octaveUp: boolean;
  /**
   * Written pitch = sounding pitch moved up by this interval, for transposing instruments that do not
   * use an octave clef (B♭ clarinet: 2 semitones, 1 letter step). Absent for concert-pitch instruments.
   */
  transpose?: { chromatic: number; diatonic: number };
  /** General MIDI program, 0-127 (§22.1). For drum kits, the GS/GM2 kit number. */
  program: number;
  /** The program only approximates the instrument; the export report says so. */
  placeholderProgram?: boolean;
  /** Open-string sounding pitches, lowest string first, and the highest fret (§7.3). */
  strings?: { tuning: string[]; frets: number };
  drums?: boolean;
  clef: "treble" | "bass" | "alto" | "tenor" | "percussion";
  /** Two staves (treble and bass) in notation: keyboards, harp, marimba. */
  staves?: 2;
  family: InstrumentFamily;
  /** Most notes the instrument sounds at once. Absent: no limit short of the strings it has. */
  polyphony?: number;
  /** MusicXML 3 standard sound id (sounds.xml). */
  sound?: string;
  /** Lower-case words that identify the instrument in a part or instrument name, most specific first. */
  aliases?: string[];
}

type Def = Omit<InstrumentInfo, "octaveUp" | "clef"> & { octaveUp?: boolean; clef?: InstrumentInfo["clef"] };

const t = (chromatic: number, diatonic: number) => ({ chromatic, diatonic });

const STD = ["E2", "A2", "D3", "G3", "B3", "E4"];
const BASS4 = ["E1", "A1", "D2", "G2"];
const UKE = ["G4", "C4", "E4", "A4"];

// Fretted instruments notated with an octave clef sound an octave below the written note.
const fretted = (d: Omit<Def, "family">): Def => ({ family: "guitar", octaveUp: true, ...d });
const bass = (d: Omit<Def, "family">): Def => ({ family: "bass", octaveUp: true, clef: "bass", ...d });
const keys = (d: Omit<Def, "family">): Def => ({ family: "keys", staves: 2, ...d });
const ww = (d: Omit<Def, "family">): Def => ({ family: "woodwind", polyphony: 1, ...d });
const brass = (d: Omit<Def, "family">): Def => ({ family: "brass", polyphony: 1, ...d });
const voice = (d: Omit<Def, "family" | "program">): Def => ({ family: "voice", polyphony: 1, program: 52, placeholderProgram: true, ...d });
const bowed = (d: Omit<Def, "family">): Def => ({ family: "strings", polyphony: 4, ...d });
const mallets = (d: Omit<Def, "family">): Def => ({ family: "mallets", ...d });
const plucked = (d: Omit<Def, "family">): Def => ({ family: "plucked", ...d });
const synth = (d: Omit<Def, "family">): Def => ({ family: "synth", ...d });
const kit = (d: Omit<Def, "family" | "range" | "drums" | "clef">): Def => ({ family: "drums", range: ["A0", "C8"], drums: true, clef: "percussion", ...d });

const DEFS: Record<string, Def> = {
  // ---- guitars (§7.2, v0.1) ----
  "guitar.acoustic": fretted({ name: "Acoustic Guitar", range: ["E2", "E6"], program: 25, strings: { tuning: STD, frets: 20 }, sound: "pluck.guitar.acoustic", aliases: ["steel-string guitar", "acoustic guitar", "steel guitar"] }),
  "guitar.electric": fretted({ name: "Electric Guitar", range: ["E2", "E6"], program: 27, strings: { tuning: STD, frets: 22 }, sound: "pluck.guitar.electric", aliases: ["electric guitar", "e-guitar", "lead guitar", "rhythm guitar"] }),
  "guitar.nylon": fretted({ name: "Classical Guitar", range: ["E2", "E6"], program: 24, strings: { tuning: STD, frets: 20 }, sound: "pluck.guitar.nylon-string", aliases: ["nylon", "classical guitar", "spanish guitar"] }),
  "guitar.12string": fretted({ name: "12-string Guitar", range: ["E2", "E6"], program: 25, strings: { tuning: STD, frets: 20 }, sound: "pluck.guitar.12-string", aliases: ["12-string", "12 string", "twelve-string"] }),
  // ---- more guitars ----
  "guitar.jazz": fretted({ name: "Jazz Guitar", range: ["E2", "E6"], program: 26, strings: { tuning: STD, frets: 20 }, aliases: ["jazz guitar", "archtop"] }),
  "guitar.overdrive": fretted({ name: "Overdriven Guitar", range: ["E2", "E6"], program: 29, strings: { tuning: STD, frets: 22 }, aliases: ["overdrive", "overdriven"] }),
  "guitar.distortion": fretted({ name: "Distortion Guitar", range: ["E2", "E6"], program: 30, strings: { tuning: STD, frets: 24 }, aliases: ["distortion", "distorted", "heavy guitar"] }),
  "guitar.7string": fretted({ name: "7-string Guitar", range: ["B1", "E6"], program: 27, strings: { tuning: ["B1", ...STD], frets: 24 }, aliases: ["7-string", "7 string", "seven-string"] }),
  "guitar.8string": fretted({ name: "8-string Guitar", range: ["F#1", "E6"], program: 27, strings: { tuning: ["F#1", "B1", ...STD], frets: 24 }, aliases: ["8-string", "8 string", "eight-string"] }),
  "guitar.baritone": fretted({ name: "Baritone Guitar", range: ["B1", "B5"], program: 25, strings: { tuning: ["B1", "E2", "A2", "D3", "F#3", "B3"], frets: 24 }, sound: "pluck.guitar.baritone", aliases: ["baritone guitar"] }),
  "guitar.resonator": fretted({ name: "Resonator Guitar", range: ["G2", "D6"], program: 25, placeholderProgram: true, strings: { tuning: ["G2", "B2", "D3", "G3", "B3", "D4"], frets: 19 }, sound: "pluck.guitar.resonator", aliases: ["resonator", "dobro"] }),
  "guitar.lap-steel": fretted({ name: "Lap Steel Guitar", range: ["C3", "E6"], program: 26, placeholderProgram: true, strings: { tuning: ["C3", "E3", "G3", "A3", "C4", "E4"], frets: 24 }, sound: "pluck.guitar.lap-steel", aliases: ["lap steel", "lap-steel", "steel guitar", "hawaiian guitar"] }),
  // ---- basses ----
  "bass.electric": bass({ name: "Electric Bass", range: ["E1", "G4"], program: 33, strings: { tuning: BASS4, frets: 20 }, sound: "pluck.bass.electric", aliases: ["electric bass", "bass guitar", "e-bass", "bass"] }),
  "bass.acoustic": bass({ name: "Acoustic Bass Guitar", range: ["E1", "G4"], program: 32, strings: { tuning: BASS4, frets: 20 }, sound: "pluck.bass.acoustic", aliases: ["acoustic bass guitar", "acoustic bass"] }),
  "bass.fretless": bass({ name: "Fretless Bass", range: ["E1", "G4"], program: 35, strings: { tuning: BASS4, frets: 24 }, sound: "pluck.bass.fretless", aliases: ["fretless"] }),
  "bass.5string": bass({ name: "5-string Bass", range: ["B0", "G4"], program: 33, strings: { tuning: ["B0", ...BASS4], frets: 24 }, aliases: ["5-string bass", "5 string bass", "five-string bass"] }),
  "bass.6string": bass({ name: "6-string Bass", range: ["B0", "C5"], program: 33, strings: { tuning: ["B0", ...BASS4, "C3"], frets: 24 }, aliases: ["6-string bass", "6 string bass", "six-string bass"] }),
  "bass.upright": bass({ name: "Upright Bass", range: ["E1", "G4"], program: 32, strings: { tuning: BASS4, frets: 20 }, sound: "pluck.bass.acoustic", aliases: ["upright bass", "double bass pizz", "jazz bass", "string bass"] }),
  "ukulele.bass": bass({ name: "Bass Ukulele", range: ["E1", "C4"], program: 32, placeholderProgram: true, strings: { tuning: BASS4, frets: 16 }, aliases: ["bass ukulele", "u-bass"] }),
  // ---- ukuleles, banjos, mandolins and other fretted instruments ----
  ukulele: fretted({ name: "Ukulele", range: ["C4", "A5"], octaveUp: false, program: 24, strings: { tuning: UKE, frets: 18 }, sound: "pluck.ukulele", aliases: ["ukulele", "uke", "soprano ukulele", "concert ukulele"] }),
  "ukulele.tenor": fretted({ name: "Tenor Ukulele", range: ["C4", "C6"], octaveUp: false, program: 24, strings: { tuning: UKE, frets: 19 }, aliases: ["tenor ukulele", "tenor uke"] }),
  "ukulele.baritone": fretted({ name: "Baritone Ukulele", range: ["D3", "A5"], octaveUp: false, program: 24, strings: { tuning: ["D3", "G3", "B3", "E4"], frets: 19 }, aliases: ["baritone ukulele", "baritone uke"] }),
  banjo: fretted({ name: "Banjo", range: ["C3", "A5"], octaveUp: false, program: 105, strings: { tuning: ["G4", "D3", "G3", "B3", "D4"], frets: 22 }, sound: "pluck.banjo", aliases: ["5-string banjo", "banjo"] }),
  "banjo.tenor": fretted({ name: "Tenor Banjo", range: ["C3", "E6"], octaveUp: false, program: 105, strings: { tuning: ["C3", "G3", "D4", "A4"], frets: 19 }, sound: "pluck.banjo.tenor", aliases: ["tenor banjo", "irish banjo"] }),
  mandolin: fretted({ name: "Mandolin", range: ["G3", "C7"], octaveUp: false, program: 25, placeholderProgram: true, strings: { tuning: ["G3", "D4", "A4", "E5"], frets: 20 }, sound: "pluck.mandolin", aliases: ["mandolin"] }),
  mandola: fretted({ name: "Mandola", range: ["C3", "F6"], octaveUp: false, clef: "alto", program: 25, placeholderProgram: true, strings: { tuning: ["C3", "G3", "D4", "A4"], frets: 20 }, sound: "pluck.mandola", aliases: ["mandola"] }),
  "mandolin.octave": fretted({ name: "Octave Mandolin", range: ["G2", "C6"], program: 25, placeholderProgram: true, strings: { tuning: ["G2", "D3", "A3", "E4"], frets: 20 }, aliases: ["octave mandolin"] }),
  bouzouki: fretted({ name: "Bouzouki", range: ["G2", "D6"], program: 25, placeholderProgram: true, strings: { tuning: ["G2", "D3", "A3", "D4"], frets: 22 }, sound: "pluck.bouzouki", aliases: ["bouzouki", "irish bouzouki"] }),
  balalaika: fretted({ name: "Balalaika", range: ["E4", "A6"], octaveUp: false, program: 105, placeholderProgram: true, strings: { tuning: ["E4", "E4", "A4"], frets: 24 }, sound: "pluck.balalaika", aliases: ["balalaika"] }),
  // ---- keyboards ----
  piano: keys({ name: "Piano", range: ["A0", "C8"], program: 0, sound: "keyboard.piano", aliases: ["grand piano", "acoustic piano", "piano", "pno"] }),
  "piano.bright": keys({ name: "Bright Piano", range: ["A0", "C8"], program: 1, sound: "keyboard.piano.upright", aliases: ["bright piano", "upright piano"] }),
  "piano.electric-grand": keys({ name: "Electric Grand Piano", range: ["A0", "C8"], program: 2, aliases: ["electric grand", "cp-70", "cp70"] }),
  "piano.honky-tonk": keys({ name: "Honky-tonk Piano", range: ["A0", "C8"], program: 3, sound: "keyboard.piano.honky-tonk", aliases: ["honky-tonk", "honky tonk", "saloon piano"] }),
  "keys.electric": keys({ name: "Electric Piano", range: ["E1", "G7"], program: 4, sound: "keyboard.piano.electric", aliases: ["electric piano", "e-piano", "rhodes", "wurlitzer", "wurli", "epiano"] }),
  "keys.fm": keys({ name: "FM Electric Piano", range: ["A0", "C8"], program: 5, aliases: ["fm piano", "dx7", "dx piano"] }),
  harpsichord: keys({ name: "Harpsichord", range: ["F1", "F6"], program: 6, sound: "keyboard.harpsichord", aliases: ["harpsichord", "cembalo"] }),
  clavinet: keys({ name: "Clavinet", range: ["F1", "E6"], program: 7, sound: "keyboard.clavichord", aliases: ["clavinet", "clav", "clavichord"] }),
  celesta: keys({ name: "Celesta", range: ["C4", "C8"], transpose: t(-12, -7), program: 8, sound: "keyboard.celesta", aliases: ["celesta", "celeste"] }),
  organ: keys({ name: "Organ", range: ["C2", "C7"], program: 16, sound: "keyboard.organ.drawbar", aliases: ["hammond", "drawbar organ", "organ", "b3"] }),
  "organ.percussive": keys({ name: "Percussive Organ", range: ["C2", "C7"], program: 17, sound: "keyboard.organ.percussive", aliases: ["percussive organ"] }),
  "organ.rock": keys({ name: "Rock Organ", range: ["C2", "C7"], program: 18, sound: "keyboard.organ.rotary", aliases: ["rock organ", "rotary organ"] }),
  "organ.church": keys({ name: "Pipe Organ", range: ["C1", "C7"], program: 19, sound: "keyboard.organ.pipe", aliases: ["pipe organ", "church organ", "cathedral organ"] }),
  "organ.reed": keys({ name: "Reed Organ", range: ["F1", "F6"], program: 20, sound: "keyboard.organ.reed", aliases: ["reed organ", "harmonium", "pump organ"] }),
  accordion: keys({ name: "Accordion", range: ["E1", "C7"], program: 21, sound: "keyboard.accordion", aliases: ["accordion", "accordian"] }),
  bandoneon: keys({ name: "Bandoneon", range: ["C2", "A6"], program: 23, sound: "keyboard.bandoneon", aliases: ["bandoneon", "bandoneón", "concertina"] }),
  // ---- synthesizers (§7.2, v0.1: lead, pad, bass) ----
  "synth.lead": synth({ name: "Synth Lead", range: ["A0", "C8"], program: 80, sound: "synth.tone.square", aliases: ["synth lead", "lead synth"] }),
  "synth.pad": synth({ name: "Synth Pad", range: ["A0", "C8"], program: 88, sound: "synth.pad", aliases: ["synth pad", "pad"] }),
  "synth.bass": synth({ name: "Synth Bass", range: ["A0", "C8"], program: 38, clef: "bass", sound: "synth.bass", aliases: ["synth bass", "bass synth", "808 bass"] }),
  "synth.brass": synth({ name: "Synth Brass", range: ["A0", "C8"], program: 62, aliases: ["synth brass", "brass synth"] }),
  "synth.strings": synth({ name: "Synth Strings", range: ["A0", "C8"], program: 50, aliases: ["synth strings", "string synth", "string machine"] }),
  "synth.choir": synth({ name: "Synth Voice", range: ["A0", "C8"], program: 54, aliases: ["synth voice", "synth choir", "vox synth"] }),
  "synth.pluck": synth({ name: "Synth Pluck", range: ["A0", "C8"], program: 84, aliases: ["synth pluck", "pluck synth", "arp synth"] }),
  "synth.fx": synth({ name: "Synth Effects", range: ["A0", "C8"], program: 99, aliases: ["synth fx", "atmosphere", "soundscape"] }),
  // ---- bowed strings ----
  "strings.violin": bowed({ name: "Violin", range: ["G3", "A7"], program: 40, sound: "strings.violin", aliases: ["violin", "vln", "vn"] }),
  "strings.viola": bowed({ name: "Viola", range: ["C3", "E6"], program: 41, clef: "alto", sound: "strings.viola", aliases: ["viola", "vla", "va"] }),
  "strings.cello": bowed({ name: "Cello", range: ["C2", "C6"], program: 42, clef: "bass", sound: "strings.cello", aliases: ["violoncello", "cello", "vc"] }),
  "strings.contrabass": bowed({ name: "Contrabass", range: ["E1", "G4"], transpose: t(12, 7), program: 43, clef: "bass", sound: "strings.contrabass", aliases: ["contrabass", "double bass", "doublebass", "kontrabass", "cb"] }),
  "strings.fiddle": bowed({ name: "Fiddle", range: ["G3", "A7"], program: 110, sound: "strings.fiddle", aliases: ["fiddle"] }),
  "strings.ensemble": bowed({ name: "String Ensemble", range: ["C2", "C7"], polyphony: undefined, staves: 2, program: 48, sound: "strings.group", aliases: ["string ensemble", "strings", "string section"] }),
  "strings.pizzicato": bowed({ name: "Pizzicato Strings", range: ["C2", "C7"], polyphony: undefined, staves: 2, program: 45, aliases: ["pizzicato strings", "pizz strings", "pizzicato"] }),
  "strings.tremolo": bowed({ name: "Tremolo Strings", range: ["C2", "C7"], polyphony: undefined, staves: 2, program: 44, aliases: ["tremolo strings"] }),
  // ---- woodwinds ----
  "woodwinds.piccolo": ww({ name: "Piccolo", range: ["D5", "C8"], transpose: t(-12, -7), program: 72, sound: "wind.flutes.flute.piccolo", aliases: ["piccolo", "picc"] }),
  "woodwinds.flute": ww({ name: "Flute", range: ["C4", "D7"], program: 73, sound: "wind.flutes.flute", aliases: ["flute", "fl"] }),
  "woodwinds.flute-alto": ww({ name: "Alto Flute", range: ["G3", "G6"], transpose: t(5, 3), program: 73, sound: "wind.flutes.flute.alto", aliases: ["alto flute"] }),
  "woodwinds.oboe": ww({ name: "Oboe", range: ["A#3", "A6"], program: 68, sound: "wind.reed.oboe", aliases: ["oboe", "ob"] }),
  "woodwinds.english-horn": ww({ name: "English Horn", range: ["E3", "C6"], transpose: t(7, 4), program: 69, sound: "wind.reed.english-horn", aliases: ["english horn", "cor anglais"] }),
  "woodwinds.clarinet": ww({ name: "Clarinet in B♭", range: ["D3", "A#6"], transpose: t(2, 1), program: 71, sound: "wind.reed.clarinet", aliases: ["clarinet in bb", "clarinet in b♭", "bb clarinet", "b♭ clarinet", "clarinet", "cl"] }),
  "woodwinds.clarinet-a": ww({ name: "Clarinet in A", range: ["C#3", "A6"], transpose: t(3, 2), program: 71, aliases: ["clarinet in a", "a clarinet"] }),
  "woodwinds.clarinet-eb": ww({ name: "Clarinet in E♭", range: ["G3", "C7"], transpose: t(-3, -2), program: 71, sound: "wind.reed.clarinet.eflat", aliases: ["clarinet in eb", "clarinet in e♭", "eb clarinet", "e♭ clarinet"] }),
  "woodwinds.clarinet-bass": ww({ name: "Bass Clarinet", range: ["A#1", "F5"], transpose: t(14, 8), program: 71, sound: "wind.reed.clarinet.bass", aliases: ["bass clarinet", "b. cl"] }),
  "woodwinds.bassoon": ww({ name: "Bassoon", range: ["A#1", "E5"], clef: "bass", program: 70, sound: "wind.reed.bassoon", aliases: ["bassoon", "fagott", "bsn"] }),
  "woodwinds.contrabassoon": ww({ name: "Contrabassoon", range: ["A#0", "A#3"], transpose: t(12, 7), clef: "bass", program: 70, sound: "wind.reed.contrabassoon", aliases: ["contrabassoon", "contrafagotto", "double bassoon"] }),
  "woodwinds.recorder": ww({ name: "Recorder", range: ["C5", "D7"], transpose: t(-12, -7), program: 74, sound: "wind.flutes.recorder", aliases: ["soprano recorder", "descant recorder", "recorder"] }),
  "woodwinds.recorder-alto": ww({ name: "Alto Recorder", range: ["F4", "G6"], program: 74, sound: "wind.flutes.recorder.alto", aliases: ["alto recorder", "treble recorder"] }),
  "woodwinds.pan-flute": ww({ name: "Pan Flute", range: ["C4", "C7"], program: 75, sound: "wind.flutes.panpipes", aliases: ["pan flute", "panpipes", "pan pipes", "zampoña"] }),
  "woodwinds.whistle": ww({ name: "Tin Whistle", range: ["D5", "D7"], transpose: t(-12, -7), program: 78, sound: "wind.flutes.whistle.tin", aliases: ["tin whistle", "penny whistle", "whistle"] }),
  "woodwinds.ocarina": ww({ name: "Ocarina", range: ["C5", "F6"], program: 79, sound: "wind.flutes.ocarina", aliases: ["ocarina"] }),
  "woodwinds.shakuhachi": ww({ name: "Shakuhachi", range: ["D4", "D6"], program: 77, sound: "wind.flutes.shakuhachi", aliases: ["shakuhachi"] }),
  "woodwinds.bagpipe": ww({ name: "Bagpipe", range: ["G4", "A5"], program: 109, sound: "wind.pipes.bagpipes", aliases: ["bagpipe", "bagpipes", "highland pipes", "uilleann"] }),
  harmonica: { family: "woodwind", name: "Harmonica", range: ["C4", "C7"], program: 22, sound: "wind.reed.harmonica", aliases: ["harmonica", "mouth organ", "blues harp"] },
  "sax.soprano": ww({ name: "Soprano Saxophone", range: ["G#3", "E6"], transpose: t(2, 1), program: 64, sound: "wind.reed.saxophone.soprano", aliases: ["soprano sax", "soprano saxophone", "s. sax"] }),
  "sax.alto": ww({ name: "Alto Saxophone", range: ["C#3", "G#5"], transpose: t(9, 5), program: 65, sound: "wind.reed.saxophone.alto", aliases: ["alto sax", "alto saxophone", "a. sax"] }),
  "sax.tenor": ww({ name: "Tenor Saxophone", range: ["G#2", "E5"], transpose: t(14, 8), program: 66, sound: "wind.reed.saxophone.tenor", aliases: ["tenor sax", "tenor saxophone", "t. sax"] }),
  "sax.baritone": ww({ name: "Baritone Saxophone", range: ["C2", "A4"], transpose: t(21, 12), program: 67, sound: "wind.reed.saxophone.baritone", aliases: ["baritone sax", "bari sax", "baritone saxophone", "b. sax"] }),
  // ---- brass ----
  "brass.trumpet": brass({ name: "Trumpet in B♭", range: ["E3", "A#5"], transpose: t(2, 1), program: 56, sound: "brass.trumpet", aliases: ["trumpet in bb", "trumpet in b♭", "bb trumpet", "b♭ trumpet", "trumpet", "tpt"] }),
  "brass.trumpet-c": brass({ name: "Trumpet in C", range: ["F#3", "C6"], program: 56, aliases: ["trumpet in c", "c trumpet"] }),
  "brass.cornet": brass({ name: "Cornet", range: ["E3", "A#5"], transpose: t(2, 1), program: 56, sound: "brass.cornet", aliases: ["cornet"] }),
  "brass.flugelhorn": brass({ name: "Flugelhorn", range: ["E3", "A#5"], transpose: t(2, 1), program: 56, placeholderProgram: true, sound: "brass.flugelhorn", aliases: ["flugelhorn", "flügelhorn"] }),
  "brass.horn": brass({ name: "Horn in F", range: ["B1", "F5"], transpose: t(7, 4), program: 60, sound: "brass.french-horn", aliases: ["french horn", "horn in f", "f horn", "horn", "hn"] }),
  "brass.trombone": brass({ name: "Trombone", range: ["E2", "F5"], clef: "bass", program: 57, sound: "brass.trombone", aliases: ["tenor trombone", "trombone", "tbn"] }),
  "brass.trombone-bass": brass({ name: "Bass Trombone", range: ["A#1", "A#4"], clef: "bass", program: 57, sound: "brass.trombone.bass", aliases: ["bass trombone"] }),
  "brass.euphonium": brass({ name: "Euphonium", range: ["A#1", "A#4"], clef: "bass", program: 58, placeholderProgram: true, sound: "brass.euphonium", aliases: ["euphonium", "baritone horn"] }),
  "brass.tuba": brass({ name: "Tuba", range: ["D1", "F4"], clef: "bass", program: 58, sound: "brass.tuba", aliases: ["tuba", "sousaphone", "tba"] }),
  "brass.section": { family: "brass", name: "Brass Section", range: ["E2", "C6"], program: 61, staves: 2, sound: "brass.group", aliases: ["brass section", "horn section", "brass ensemble"] },
  // ---- voices (§7.2, v0.1, plus mezzo, countertenor and choir) ----
  "voice.soprano": voice({ name: "Soprano", range: ["C4", "C6"], sound: "voice.soprano", aliases: ["soprano", "sop"] }),
  "voice.mezzo": voice({ name: "Mezzo-soprano", range: ["A3", "A5"], sound: "voice.mezzo-soprano", aliases: ["mezzo-soprano", "mezzo soprano", "mezzo"] }),
  "voice.alto": voice({ name: "Alto", range: ["F3", "F5"], sound: "voice.alto", aliases: ["alto", "contralto"] }),
  "voice.countertenor": voice({ name: "Countertenor", range: ["G3", "E5"], sound: "voice.countertenor", aliases: ["countertenor"] }),
  "voice.tenor": voice({ name: "Tenor", range: ["C3", "C5"], octaveUp: true, sound: "voice.tenor", aliases: ["tenor"] }),
  "voice.baritone": voice({ name: "Baritone", range: ["G2", "G4"], clef: "bass", sound: "voice.baritone", aliases: ["baritone"] }),
  "voice.bass": voice({ name: "Bass", range: ["E2", "E4"], clef: "bass", sound: "voice.bass", aliases: ["bass voice"] }),
  "voice.lead": voice({ name: "Vocals", range: ["C3", "C6"], octaveUp: true, sound: "voice.vocals", aliases: ["lead vocal", "lead vox", "vocals", "vocal", "voice", "vox", "singer", "melody"] }),
  "voice.choir": voice({ name: "Choir", range: ["E2", "C6"], polyphony: undefined, staves: 2, sound: "voice.choir", aliases: ["choir", "chorus", "satb", "backing vocals", "bvs"] }),
  // ---- pitched percussion ----
  "mallets.glockenspiel": mallets({ name: "Glockenspiel", range: ["G5", "C8"], transpose: t(-24, -14), program: 9, sound: "pitched-percussion.glockenspiel", aliases: ["glockenspiel", "glock", "orchestra bells", "bells"] }),
  "mallets.music-box": mallets({ name: "Music Box", range: ["C4", "C7"], program: 10, sound: "pitched-percussion.music-box", aliases: ["music box"] }),
  "mallets.vibraphone": mallets({ name: "Vibraphone", range: ["F3", "F6"], program: 11, polyphony: 4, sound: "pitched-percussion.vibraphone", aliases: ["vibraphone", "vibes", "vib."] }),
  "mallets.marimba": mallets({ name: "Marimba", range: ["C2", "C7"], program: 12, polyphony: 4, staves: 2, sound: "pitched-percussion.marimba", aliases: ["marimba"] }),
  "mallets.xylophone": mallets({ name: "Xylophone", range: ["F4", "C8"], transpose: t(-12, -7), program: 13, polyphony: 2, sound: "pitched-percussion.xylophone", aliases: ["xylophone", "xylo"] }),
  "mallets.tubular-bells": mallets({ name: "Tubular Bells", range: ["C4", "F5"], program: 14, polyphony: 2, sound: "pitched-percussion.tubular-bells", aliases: ["tubular bells", "chimes"] }),
  "mallets.dulcimer": mallets({ name: "Hammered Dulcimer", range: ["D3", "E6"], program: 15, sound: "pitched-percussion.hammer-dulcimer", aliases: ["hammered dulcimer", "dulcimer", "santur", "cimbalom"] }),
  "mallets.steel-drums": mallets({ name: "Steel Pan", range: ["C4", "E6"], program: 114, polyphony: 2, sound: "pitched-percussion.steel-drums", aliases: ["steel pan", "steel drums", "steelpan", "steel drum"] }),
  "mallets.kalimba": mallets({ name: "Kalimba", range: ["C4", "E6"], program: 108, sound: "pitched-percussion.kalimba", aliases: ["kalimba", "mbira", "thumb piano"] }),
  timpani: mallets({ name: "Timpani", range: ["D2", "C4"], clef: "bass", program: 47, polyphony: 2, sound: "drum.timpani", aliases: ["timpani", "kettle drums", "timp"] }),
  // ---- other plucked strings ----
  harp: plucked({ name: "Harp", range: ["B0", "G#7"], program: 46, staves: 2, sound: "pluck.harp", aliases: ["harp", "concert harp", "hp"] }),
  sitar: plucked({ name: "Sitar", range: ["C3", "C6"], program: 104, sound: "pluck.sitar", aliases: ["sitar"] }),
  koto: plucked({ name: "Koto", range: ["D3", "D6"], program: 107, sound: "pluck.koto", aliases: ["koto"] }),
  shamisen: plucked({ name: "Shamisen", range: ["C3", "C6"], program: 106, sound: "pluck.shamisen", aliases: ["shamisen"] }),
  // ---- drums (§7.4) ----
  "drums.kit": kit({ name: "Drums", program: 0, sound: "drum.group.set", aliases: ["drum kit", "drum set", "drumset", "drums", "kit"] }),
  "drums.brush": kit({ name: "Brush Kit", program: 40, aliases: ["brush kit", "brushes"] }),
  "drums.jazz": kit({ name: "Jazz Kit", program: 32, aliases: ["jazz kit"] }),
  "drums.electronic": kit({ name: "Electronic Kit", program: 24, aliases: ["electronic drums", "electronic kit", "e-drums"] }),
  "drums.808": kit({ name: "808 Kit", program: 25, aliases: ["808", "tr-808", "drum machine"] }),
  percussion: kit({ name: "Percussion", program: 0, aliases: ["percussion", "perc", "auxiliary percussion", "hand percussion"] }),
};

export const INSTRUMENTS: Record<string, InstrumentInfo> = Object.fromEntries(
  Object.entries(DEFS).map(([id, d]) => {
    const info: InstrumentInfo = { octaveUp: false, clef: "treble", ...d } as InstrumentInfo;
    if (info.polyphony === undefined) delete info.polyphony;
    return [id, info];
  }),
);

/** The instrument ids of v0.1, in catalogue order. */
export const INSTRUMENT_IDS = Object.keys(INSTRUMENTS);

/** Sounding pitch → written pitch interval of an instrument, octave clef included, in semitones. */
export function writtenOffset(info: InstrumentInfo): number {
  return (info.octaveUp ? 12 : 0) + (info.transpose?.chromatic ?? 0);
}

/** General MIDI level 1 program names, indexed by program number 0-127. */
export const GM_PROGRAMS: readonly string[] = [
  "Acoustic Grand Piano", "Bright Acoustic Piano", "Electric Grand Piano", "Honky-tonk Piano", "Electric Piano 1", "Electric Piano 2", "Harpsichord", "Clavi",
  "Celesta", "Glockenspiel", "Music Box", "Vibraphone", "Marimba", "Xylophone", "Tubular Bells", "Dulcimer",
  "Drawbar Organ", "Percussive Organ", "Rock Organ", "Church Organ", "Reed Organ", "Accordion", "Harmonica", "Tango Accordion",
  "Acoustic Guitar (nylon)", "Acoustic Guitar (steel)", "Electric Guitar (jazz)", "Electric Guitar (clean)", "Electric Guitar (muted)", "Overdriven Guitar", "Distortion Guitar", "Guitar Harmonics",
  "Acoustic Bass", "Electric Bass (finger)", "Electric Bass (pick)", "Fretless Bass", "Slap Bass 1", "Slap Bass 2", "Synth Bass 1", "Synth Bass 2",
  "Violin", "Viola", "Cello", "Contrabass", "Tremolo Strings", "Pizzicato Strings", "Orchestral Harp", "Timpani",
  "String Ensemble 1", "String Ensemble 2", "SynthStrings 1", "SynthStrings 2", "Choir Aahs", "Voice Oohs", "Synth Voice", "Orchestra Hit",
  "Trumpet", "Trombone", "Tuba", "Muted Trumpet", "French Horn", "Brass Section", "SynthBrass 1", "SynthBrass 2",
  "Soprano Sax", "Alto Sax", "Tenor Sax", "Baritone Sax", "Oboe", "English Horn", "Bassoon", "Clarinet",
  "Piccolo", "Flute", "Recorder", "Pan Flute", "Blown Bottle", "Shakuhachi", "Whistle", "Ocarina",
  "Lead 1 (square)", "Lead 2 (sawtooth)", "Lead 3 (calliope)", "Lead 4 (chiff)", "Lead 5 (charang)", "Lead 6 (voice)", "Lead 7 (fifths)", "Lead 8 (bass + lead)",
  "Pad 1 (new age)", "Pad 2 (warm)", "Pad 3 (polysynth)", "Pad 4 (choir)", "Pad 5 (bowed)", "Pad 6 (metallic)", "Pad 7 (halo)", "Pad 8 (sweep)",
  "FX 1 (rain)", "FX 2 (soundtrack)", "FX 3 (crystal)", "FX 4 (atmosphere)", "FX 5 (brightness)", "FX 6 (goblins)", "FX 7 (echoes)", "FX 8 (sci-fi)",
  "Sitar", "Banjo", "Shamisen", "Koto", "Kalimba", "Bag pipe", "Fiddle", "Shanai",
  "Tinkle Bell", "Agogo", "Steel Drums", "Woodblock", "Taiko Drum", "Melodic Tom", "Synth Drum", "Reverse Cymbal",
  "Guitar Fret Noise", "Breath Noise", "Seashore", "Bird Tweet", "Telephone Ring", "Helicopter", "Applause", "Gunshot",
];
