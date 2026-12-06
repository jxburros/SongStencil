// Source document types for Song Stencil v0.1. Runtime constraints live in the published JSON Schema.

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

type Extensions = { [key: `x-${string}`]: JsonValue };

type RequireOne<T, K extends keyof T> = { [P in K]-?: T & Required<Pick<T, P>> }[K];

export type Song = Extensions & {
  songstencil: string;
  meta: Meta;
  global: Global;
  definitions?: Definitions;
  parts: Array<Part>;
  sections: Array<Section>;
  arrangement: Array<Instance>;
  annotations?: Array<Annotation>;
  locks?: Array<Lock>;
  provenance?: Array<Provenance>;
};

export type Fraction = string;

export type PositiveFraction = string;

export type SignedFraction = string;

export type Duration = string;

export type Pitch = string;

export type PitchClass = string;

export type DynamicLevel = "pp" | "p" | "mp" | "mf" | "f" | "ff" | "fff";

export type PartId = string;

export type SectionId = string;

export type InstanceId = string;

export type TagSlug = string;

export type PatternId = string;

export type VoicingId = string;

export type PositionString = string;

export type Path = string;

export type MusicString = string;

export type MusicBar = MusicString | ExpandedBar;

export type Author = "human" | `ai:${string}` | `import:${string}`;

export type Key = Extensions & {
  tonic: PitchClass;
  mode: "major" | "minor" | "ionian" | "dorian" | "phrygian" | "lydian" | "mixolydian" | "aeolian" | "locrian" | "harmonic-minor" | "melodic-minor";
} | Extensions & {
  tonic: null;
  mode: "none";
};

export type Meter = Extensions & {
  sig: string;
  groups?: Array<number>;
};

export type Tempo = Extensions & {
  bpm: number | PositiveFraction;
  unit?: PositiveFraction;
};

export type SectionPosition = Extensions & {
  bar: number;
  offset: Fraction;
};

export type Ramp = Extensions & {
  until: SectionPosition;
  curve?: "linear";
};

export type SectionEvent = Extensions & {
  at: SectionPosition;
  meter?: Meter;
  key?: Key;
  tempo?: Tempo;
  ramp?: Ramp;
};

export type Position = Extensions & {
  string: number;
  fret: number;
  auto?: boolean;
};

export type Positions = Array<Position | null>;

export type ModValue = true | number | string | Array<number | string>;

export type Mods = Record<string, ModValue>;

export type EventNote = Extensions & {
  type: "note";
  at: Fraction;
  voice?: number;
  mods?: Mods;
  tag?: TagSlug;
  dur: Duration;
  pitch: Pitch;
  position?: Position;
};

export type EventChord = Extensions & {
  type: "chord";
  at: Fraction;
  voice?: number;
  mods?: Mods;
  tag?: TagSlug;
  dur: Duration;
  pitches: Array<Pitch>;
  positions?: Positions;
};

export type EventRest = Extensions & {
  type: "rest";
  at: Fraction;
  voice?: number;
  mods?: Mods;
  tag?: TagSlug;
  dur: Duration;
};

export type EventSymbol = Extensions & {
  type: "symbol";
  at: Fraction;
  voice?: number;
  mods?: Mods;
  tag?: TagSlug;
  dur: Duration;
  symbol: string;
};

export type EventDrum = Extensions & {
  type: "drum";
  at: Fraction;
  voice?: number;
  mods?: Mods;
  tag?: TagSlug;
  dur: Duration;
  drum: DrumName;
};

export type EventDrumset = Extensions & {
  type: "drumset";
  at: Fraction;
  voice?: number;
  mods?: Mods;
  tag?: TagSlug;
  dur: Duration;
  drums: Array<DrumName>;
};

export type EventDynamic = Extensions & {
  type: "dynamic";
  at: Fraction;
  voice?: number;
  mods?: Mods;
  tag?: TagSlug;
  mark: "pp" | "p" | "mp" | "mf" | "f" | "ff" | "fff" | "cresc" | "dim" | "sfz";
};

export type Event = EventNote | EventChord | EventRest | EventSymbol | EventDrum | EventDrumset | EventDynamic;

export type ExpandedBar = Extensions & {
  events: Array<Event>;
};

export type RenderRuleKeys = {
  velocity?: Extensions & {
    pp?: number;
    p?: number;
    mp?: number;
    mf?: number;
    f?: number;
    ff?: number;
    fff?: number;
  };
  gate?: Fraction;
  grace?: Fraction;
  fermata?: Fraction;
  swing?: Extensions & {
    unit: PositiveFraction;
    ratio: PositiveFraction;
  };
  offset?: SignedFraction;
  humanize?: Extensions & {
    timing?: Fraction;
    velocity?: number;
  } | "light" | "medium" | "heavy";
  pattern?: PatternId;
  voicing?: VoicingId;
  keyswitch?: Record<string, number>;
  midi?: Extensions & {
    program?: number;
    channel?: number;
    channelMode?: "single" | "per-string";
  };
};

export type Render = Extensions & RenderRuleKeys;

export type SectionPartDefaults = Extensions & RenderRuleKeys & {
  dynamics?: DynamicLevel;
};

export type PatternDef = Extensions & {
  kind: "strum" | "pick";
  grid: PositiveFraction;
  steps: string;
  spread?: Fraction;
  accent?: Array<number>;
};

export type VoicingDef = Extensions & {
  chord: string;
  positions?: Array<PositionString>;
  pitches?: Array<Pitch>;
};

export type CustomModifierDef = Extensions & {
  description?: string;
  render?: Record<string, JsonValue>;
  fallback: string;
};

export type StringsSpec = Extensions & {
  tuning?: Array<Pitch>;
  capo?: number;
  frets?: number;
};

export type Range = [Pitch, Pitch];

export type InstrumentDef = Extensions & {
  base: StandardInstrument;
  strings?: StringsSpec;
  range?: Range;
  program?: number;
  lyrics?: boolean;
  drums?: Record<string, number>;
};

export type Definitions = Extensions & {
  tags?: Record<string, Path>;
  patterns?: Record<string, PatternDef>;
  voicings?: Record<string, VoicingDef>;
  articulations?: Record<string, CustomModifierDef>;
  techniques?: Record<string, CustomModifierDef>;
  instruments?: Record<string, InstrumentDef>;
};

export type Part = Extensions & {
  id: PartId;
  name: string;
  instrument: StandardInstrument | `x-${string}.${string}`;
  role?: "lead" | "rhythm" | "bass" | "harmony" | "melody" | "vocal-lead" | "vocal-backing" | "drums" | "percussion" | "pad" | "fx";
  range?: Range;
  strings?: StringsSpec;
  render?: Render;
};

export type SectionPart = "tacet" | Extensions & {
  defaults?: SectionPartDefaults;
  pickup?: MusicBar;
  bars: Array<MusicBar>;
};

export type LyricPart = Extensions & {
  pickup?: string;
  bars: Array<string>;
};

export type Chords = Array<MusicBar> | Extensions & {
  pickup?: MusicBar;
  bars: Array<MusicBar>;
};

export type Section = Extensions & {
  id: SectionId;
  name: string;
  bars: number;
  pickup?: PositiveFraction;
  meter?: Meter;
  key?: Key;
  tempo?: Tempo;
  events?: Array<SectionEvent>;
  chords: Chords;
  parts: Record<string, SectionPart>;
  lyrics?: Record<string, LyricPart>;
};

export type OpReplace = Extensions & {
  op: "replace";
  target: Path;
  with: MusicBar | Array<MusicBar>;
};

export type OpSet = RequireOne<Extensions & {
  op: "set";
  target: Path;
  dynamics?: DynamicLevel;
  pattern?: PatternId;
  voicing?: VoicingId;
  mods?: Mods;
  render?: Render;
  meter?: Meter;
  key?: Key;
  tempo?: Tempo;
}, "dynamics" | "pattern" | "voicing" | "mods" | "render" | "meter" | "key" | "tempo">;

export type OpUnset = Extensions & {
  op: "unset";
  target: Path;
  keys: Array<string>;
};

export type OpTranspose = Extensions & {
  op: "transpose";
  target: Path;
  by: number;
  spelling?: "key" | "sharps" | "flats" | "keep";
};

export type OpOctave = Extensions & {
  op: "octave";
  target: Path;
  by: number;
};

export type OpShift = Extensions & {
  op: "shift";
  target: Path;
  by: SignedFraction;
  spill?: boolean;
};

export type OpScale = Extensions & {
  op: "scale";
  target: Path;
  factor: PositiveFraction;
};

export type OpInsert = Extensions & {
  op: "insert";
  target: Path;
  events: MusicBar;
};

export type OpDelete = Extensions & {
  op: "delete";
  target: Path;
};

export type OpTacet = Extensions & {
  op: "tacet";
  target: Path;
};

export type OpLyrics = Extensions & {
  op: "lyrics";
  target: Path;
  bars: Array<string>;
  pickup?: string;
};

export type OpTag = Extensions & {
  op: "tag";
  target: Path;
  name: TagSlug;
};

export type OpUntag = Extensions & {
  op: "untag";
  target: Path;
  name: TagSlug;
};

export type OpFingering = Extensions & {
  op: "fingering";
  target: Path;
  positions: null | FixedPosition | PositionString | Array<FixedPosition | PositionString | null>;
};

export type OpInvert = Extensions & {
  op: "invert";
  target: Path;
  around: Pitch;
};

export type OpRetrograde = Extensions & {
  op: "retrograde";
  target: Path;
};

export type OpHumanize = Extensions & {
  op: "humanize";
  target: Path;
  amount: "light" | "medium" | "heavy";
};

export type Operation = OpReplace | OpSet | OpUnset | OpTranspose | OpOctave | OpShift | OpScale | OpInsert | OpDelete | OpTacet | OpLyrics | OpTag | OpUntag | OpFingering | OpInvert | OpRetrograde | OpHumanize;

export type Batch = Extensions & {
  batch: Array<Operation>;
  author?: Author;
  reason?: string;
};

export type Instance = Extensions & {
  id: InstanceId;
  section: SectionId;
  repeat?: number;
  overrides?: Array<Operation>;
  meter?: Meter;
  key?: Key;
  tempo?: Tempo;
};

export type Annotation = Extensions & {
  target: Path;
  kind?: "intent" | "performance" | "production" | "note";
  text?: string;
};

export type Lock = Extensions & {
  target: Path;
  reason?: string;
};

export type Provenance = Extensions & {
  target: Path;
  author: Author;
  note?: string;
};

export type Meta = Extensions & {
  title: string;
  artists?: Array<string>;
  composers?: Array<string>;
  lyricists?: Array<string>;
  copyright?: string;
  seed?: number;
  draft?: boolean;
  created?: string;
  modified?: string;
};

export type Global = Extensions & {
  key: Key;
  meter: Meter;
  tempo: Tempo;
  dynamics?: DynamicLevel;
};

export type StandardInstrument = "guitar.acoustic" | "guitar.electric" | "guitar.nylon" | "guitar.12string" | "bass.electric" | "bass.acoustic" | "ukulele" | "banjo" | "piano" | "keys.electric" | "organ" | "synth.lead" | "synth.pad" | "synth.bass" | "strings.violin" | "strings.viola" | "strings.cello" | "voice.soprano" | "voice.alto" | "voice.tenor" | "voice.baritone" | "voice.bass" | "voice.lead" | "drums.kit" | "percussion";

export type DrumName = "kick" | "kick.2" | "snare" | "snare.rim" | "snare.ghost" | "stick" | "clap" | "hh.closed" | "hh.pedal" | "hh.open" | "tom.high" | "tom.mid" | "tom.low" | "tom.floor" | "crash" | "crash.2" | "ride" | "ride.bell" | "china" | "splash" | "tamb" | "cowbell" | "shaker";

export type FixedPosition = Position & {
  auto?: false;
};
