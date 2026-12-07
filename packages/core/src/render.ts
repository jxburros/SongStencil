// Rendering the resolved song to MIDI events (§16, §22.1).
import { Frac } from "./fraction.js";
import type { Ev, Position } from "./musicstring.js";
import type { Resolved, ResolvedBar } from "./resolve.js";
import { midiOf, keyFifths, MINOR_FLAG_MODES } from "./pitch.js";
import { DEFAULT_VELOCITY, DRUMS, DYNAMIC_LEVELS, instrumentInfo, partStrings } from "./vocab.js";
import { GM_PROGRAMS } from "./instruments.js";
import { meterLength, type Song } from "./song.js";
import { sortEvents, type MidiEvent, type MidiFileData, type MidiTrack } from "./midi.js";
import { sha256Bytes } from "./sha256.js";
import { diag, type Diagnostic } from "./diagnostics.js";

export const TICKS_PER_WHOLE = 3840n;

export interface ReportEntry {
  path: string;
  category: "inferred" | "approximated" | "omitted" | "requires-setup";
  explanation: string;
}

export interface RenderOptions {
  feel?: boolean; // false: written timing only (§22.1)
  parts?: string[]; // parts to include as tracks, in song order
  partial?: boolean;
}

export interface ChannelPlan {
  part: string;
  mode: "single" | "per-string" | "drums";
  channels: number[];
}

// ---------- timing ----------

class Ticker {
  maxError = Frac.ZERO;
  rounded: string[] = [];
  ticks(f: Frac, path?: string): number {
    const exact = f.mul(TICKS_PER_WHOLE);
    const t = exact.roundHalfUp();
    const err = exact.sub(new Frac(t)).cmp(Frac.ZERO) < 0 ? new Frac(t).sub(exact) : exact.sub(new Frac(t));
    if (!err.isZero()) {
      if (err.gt(this.maxError)) this.maxError = err;
      if (path && this.rounded.length < 1000) this.rounded.push(path);
    }
    return Number(t);
  }
}

function quarterBpm(tempo: any): Frac {
  const bpm = typeof tempo.bpm === "number" ? Frac.of(tempo.bpm) : Frac.parse(String(tempo.bpm));
  const unit = Frac.parse(tempo.unit ?? "1/4");
  return bpm.mul(unit).mul(4);
}

function usPerQuarter(qbpm: Frac): number {
  return Number(Frac.of(60000000).div(qbpm).roundHalfUp());
}

// ---------- seeded randomness (§16.7) ----------

function hash64(text: string): bigint {
  const h = sha256Bytes(new TextEncoder().encode(text));
  let v = 0n;
  for (let i = 0; i < 8; i++) v = (v << 8n) | BigInt(h[i]);
  return v;
}

function splitmix64(state: bigint): [bigint, bigint] {
  const M = (1n << 64n) - 1n;
  state = (state + 0x9e3779b97f4a7c15n) & M;
  let z = state;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & M;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & M;
  z = z ^ (z >> 31n);
  return [state, z];
}

/** A uniform value in [-1, 1] for a seed, event path and rule name. */
export function seededUnit(seed: number, path: string, rule: string): number {
  const [, z] = splitmix64(hash64(`${seed}|${path}|${rule}`));
  return Number(z >> 11n) / 2 ** 53 * 2 - 1;
}

// ---------- channel plan (§16.9) ----------

function sourceHasPositions(song: Song, partId: string): boolean {
  for (const s of song.sections ?? []) {
    const pe = s.parts?.[partId];
    if (!pe || pe === "tacet") continue;
    const text = JSON.stringify(pe);
    if (/@s[0-9]+f[0-9]+/.test(text) || /\{[^}]*\}:/.test(text) || /"position"|"symbol"/.test(text)) return true;
  }
  return false;
}

export function channelMode(song: Song, part: any): "single" | "per-string" | "drums" {
  const info = instrumentInfo(song, part.instrument);
  if (info.drums) return "drums";
  const explicit = part.render?.midi?.channelMode;
  if (explicit === "single" || explicit === "per-string") return partStrings(song, part) || explicit === "single" ? explicit : "single";
  if ((info.family === "guitar" || info.family === "bass") && partStrings(song, part) && sourceHasPositions(song, part.id)) return "per-string";
  return "single";
}

export function planChannels(song: Song, partIds: string[]): { plan: ChannelPlan[]; error?: Diagnostic } {
  const used = new Set<number>([10]);
  const plan: ChannelPlan[] = [];
  let next = 1;
  for (const pid of partIds) {
    const part = (song.parts ?? []).find((p: any) => p.id === pid);
    if (!part) return { plan: [], error: diag("E-REF", `*/${pid}`, "Unknown part.") };
    const mode = channelMode(song, part);
    if (mode === "drums") {
      plan.push({ part: pid, mode, channels: [10] });
      continue;
    }
    const need = mode === "per-string" ? partStrings(song, part)!.tuning.length : 1;
    const chans: number[] = [];
    let c = part.render?.midi?.channel ?? next;
    while (chans.length < need && c <= 16) {
      if (!used.has(c)) chans.push(c);
      c++;
    }
    if (chans.length < need) {
      return {
        plan,
        error: diag(
          "E-CHANNELS",
          `*/${pid}`,
          `${pid} needs ${need} channel${need > 1 ? "s" : ""} and only ${chans.length} are free. Export with --split parts, or set "channelMode": "single" on a part with no bends, vibrato or slides.`,
        ),
      };
    }
    for (const x of chans) used.add(x);
    next = Math.max(...chans) + 1;
    plan.push({ part: pid, mode, channels: chans });
  }
  return { plan };
}

// ---------- rendering ----------

interface Sound {
  start: Frac; // whole notes from song start (after feel)
  end: Frac;
  midi: number;
  channel: number;
  velocity: number;
  string?: number;
  bend?: number[] | number;
  vib?: number; // depth in semitones
  slideTo?: number; // semitones to glide over the last quarter
  slideIn?: number; // semitones below/above at the start
  slideOut?: number;
  path: string;
  letring?: boolean;
  instanceEnd?: Frac;
}

interface Ctx {
  song: Song;
  resolved: Resolved;
  barStarts: Frac[];
  ticker: Ticker;
  report: ReportEntry[];
  feel: boolean;
}

function patternDef(song: Song, id: string): { kind: string; grid: Frac; steps: string[]; spread: Frac; accent: number[] } | null {
  if (id === "strum4") return { kind: "strum", grid: Frac.parse("1/4"), steps: ["D", "D", "D", "D"], spread: Frac.ZERO, accent: [] };
  if (id === "block") return null;
  const d = song.definitions?.patterns?.[id];
  if (!d) return null;
  return {
    kind: d.kind,
    grid: Frac.parse(d.grid),
    steps: String(d.steps).split(/\s+/).filter(Boolean),
    spread: d.spread ? Frac.parse(d.spread) : Frac.ZERO,
    accent: d.accent ?? [],
  };
}

function clampVel(v: number): number {
  return Math.max(1, Math.min(127, Math.round(v)));
}

/** Dynamic level and hairpin velocity at a written position (§16.2). */
class DynamicsTrack {
  points: { t: Frac; mark: string }[] = [];
  starts: { t: Frac; level: string }[] = [];
  constructor(readonly velocities: Record<string, number>) {}
  levelAt(t: Frac): number {
    let level = "mf";
    let lt = Frac.of(-1);
    for (const s of this.starts) if (s.t.le(t) && s.t.ge(lt)) {
      level = s.level;
      lt = s.t;
    }
    let hairpin: { t: Frac; from: number } | null = null;
    for (const p of this.points) {
      if (p.t.gt(t)) break;
      if (DYNAMIC_LEVELS.includes(p.mark)) {
        if (p.t.ge(lt)) {
          level = p.mark;
          lt = p.t;
        }
        hairpin = null;
      } else if (p.mark === "cresc" || p.mark === "dim") hairpin = { t: p.t, from: this.velocities[level] };
    }
    if (hairpin) {
      const end = this.points.find((p) => p.t.gt(t) && DYNAMIC_LEVELS.includes(p.mark));
      if (end) {
        const to = this.velocities[end.mark];
        const frac = t.sub(hairpin.t).div(end.t.sub(hairpin.t)).toNumber();
        return hairpin.from + (to - hairpin.from) * frac;
      }
    }
    return this.velocities[level] ?? 80;
  }
}

function eventPathOf(bar: ResolvedBar, part: string, e: Ev): string {
  return `${bar.instance}/${part}/${bar.sectionBar === 0 ? "pickup" : `bar ${bar.sectionBar}`}/@${e.at}${(e.voice ?? 1) !== 1 ? `/v${e.voice}` : ""}`;
}

function renderPart(ctx: Ctx, part: any, plan: ChannelPlan): Sound[] {
  const { song, resolved, barStarts } = ctx;
  const sounds: Sound[] = [];
  const info = instrumentInfo(song, part.instrument);
  const strDef = partStrings(song, part);
  const seed = song.meta?.seed ?? 0;
  const channelFor = (pos?: Position | null): number => {
    if (plan.mode === "per-string" && pos) return plan.channels[pos.string - 1];
    return plan.channels[0];
  };
  const stringPitch = (pos: Position) => (strDef ? midiOf(strDef.tuning[strDef.tuning.length - pos.string]) + strDef.capo + pos.fret : 0);

  // instance end positions (for letring)
  const instEnd = new Map<string, Frac>();
  resolved.bars.forEach((b, i) => {
    const end = barStarts[i].add(barLength(b));
    const k = `${b.instance}|${b.pass}`;
    instEnd.set(k, end);
  });

  // dynamics
  const firstRender = resolved.bars[0]?.parts[part.id] ?? {};
  const velocities = { ...DEFAULT_VELOCITY, ...(firstRender.velocity ?? {}) };
  const dyn = new DynamicsTrack(velocities);
  resolved.bars.forEach((b, i) => {
    const entry = b.parts[part.id];
    if (!entry) return;
    dyn.starts.push({ t: barStarts[i], level: entry.dynamics });
    for (const e of entry.events) if (e.type === "dynamic") dyn.points.push({ t: barStarts[i].add(Frac.parse(e.at)), mark: e.mark });
  });
  dyn.points.sort((a, b) => a.t.cmp(b.t));

  // flatten events per voice, merging ties
  type Item = { bar: ResolvedBar; bi: number; e: Ev; start: Frac; written: Frac; tiedLen: Frac; skip?: boolean };
  const items: Item[] = [];
  resolved.bars.forEach((b, bi) => {
    const entry = b.parts[part.id];
    if (!entry) return;
    for (const e of entry.events as Ev[]) {
      if (e.type === "dynamic" || e.type === "rest") continue;
      const dur = e.dur === "grace" ? Frac.ZERO : Frac.parse(e.dur!);
      items.push({ bar: b, bi, e, start: barStarts[bi].add(Frac.parse(e.at)), written: dur, tiedLen: dur });
    }
  });
  const byVoice = new Map<number, Item[]>();
  for (const it of items) {
    const v = it.e.voice ?? 1;
    if (!byVoice.has(v)) byVoice.set(v, []);
    byVoice.get(v)!.push(it);
  }
  for (const list of byVoice.values()) {
    list.sort((a, b) => a.start.cmp(b.start));
    for (let i = 0; i < list.length; i++) {
      let j = i;
      while (list[j].e.mods?.tie && list[j + 1] && !list[j + 1].skip) {
        list[j + 1].skip = true;
        list[i].tiedLen = list[i].tiedLen.add(list[j + 1].written);
        j++;
      }
    }
  }

  const gateDefault = (entry: any) => (entry?.gate ? Frac.parse(entry.gate) : Frac.parse("9/10"));
  let sfzPending = new Set<string>();
  for (const b of resolved.bars) {
    const entry = b.parts[part.id];
    if (!entry) continue;
    let pendingSfz = false;
    for (const e of entry.events as Ev[]) {
      if (e.type === "dynamic" && e.mark === "sfz") pendingSfz = true;
      else if (e.type !== "dynamic" && pendingSfz) {
        sfzPending.add(eventPathOf(b, part.id, e));
        pendingSfz = false;
      }
    }
  }

  const all = [...byVoice.values()].flat().sort((a, b) => a.start.cmp(b.start) || (a.e.voice ?? 1) - (b.e.voice ?? 1));
  // previous note per voice for hammer/pull/slide
  const lastSound = new Map<number, Sound>();
  for (let idx = 0; idx < all.length; idx++) {
    const it = all[idx];
    if (it.skip) continue;
    const { e, bar } = it;
    const entry = bar.parts[part.id];
    const path = eventPathOf(bar, part.id, e);
    if (e.mods?.cue) {
      ctx.report.push({ path, category: "omitted", explanation: "A cue note is printed, not played." });
      continue;
    }
    // onset with feel
    let start = it.start;
    if (ctx.feel) start = applyFeel(start, it, entry, seed, path, barStarts[it.bi]);
    // velocity (§16.2, §11.1, §16.8)
    let vel = dyn.levelAt(it.start);
    const m = e.mods ?? {};
    if (sfzPending.has(path)) vel = velocities.ff;
    if (m.dyn) vel = velocities[m.dyn];
    if (m.ten) vel += 5;
    if (m.acc) vel += 20;
    if (m.marc) vel += 30;
    if (m.ghost) vel *= 0.5;
    if (m.pm) vel -= 15;
    if (m.dead) vel *= 0.6;
    if (m.tap) vel *= 0.8;
    if (m.hammer || m.pull) vel *= 0.7;
    if (ctx.feel && entry.humanize) {
      const h = humanizeOf(entry.humanize);
      if (h) vel += Math.round(seededUnit(seed, path, "humanize.velocity") * h.velocity);
    }
    if (typeof m.vel === "number") vel = m.vel;
    // length (§16.3)
    let gate = gateDefault(entry);
    if (m.tie || m.legato || m.letring || it.tiedLen.gt(it.written)) gate = Frac.ONE;
    if (m.stac) gate = gate.mul(Frac.parse("1/2"));
    if (m.stacc) gate = gate.mul(Frac.parse("1/4"));
    if (m.marc) gate = gate.mul(Frac.parse("3/4"));
    if (m.pm) gate = gate.mul(Frac.parse("1/2"));
    let length = it.tiedLen.mul(gate);
    if (m.legato) length = length.add(Frac.parse("1/64"));
    if (m.fermata) {
      length = length.mul(Frac.parse(entry.fermata ?? "2"));
      ctx.report.push({ path, category: "approximated", explanation: "The fermata is held longer; the tempo map is not paused." });
    }
    if (m.dead) length = Frac.parse("1/64");
    if (e.dur === "grace") {
      length = Frac.parse(entry.grace ?? "1/32");
    }
    // a grace note before this event steals time from its start
    const prevItem = all[idx - 1];
    if (prevItem && prevItem.e.dur === "grace" && (prevItem.e.voice ?? 1) === (e.voice ?? 1) && prevItem.start.eq(it.start)) {
      const g = Frac.parse(prevItem.bar.parts[part.id].grace ?? "1/32");
      start = start.add(g);
      length = length.sub(g).max(Frac.parse("1/128"));
    }
    const instanceEnd = instEnd.get(`${bar.instance}|${bar.pass}`)!;
    const end = m.letring ? instanceEnd : start.add(length);

    // hammer/pull: the previous note's gate is extended to meet this one (§16.8)
    if (m.hammer || m.pull) {
      const prev = lastSound.get(e.voice ?? 1);
      if (prev && prev.end.lt(start)) prev.end = start;
    }

    const base = { start, end, velocity: clampVel(vel), path, letring: !!m.letring, instanceEnd };
    const bendOf = () => (m.bend !== undefined ? (Array.isArray(m.bend) ? m.bend.map(Number) : Number(m.bend)) : undefined);
    const vibOf = () => (m.vib === undefined ? undefined : m.vib === "wide" ? 0.6 : m.vib === "light" ? 0.15 : 0.3);
    const slideOf = (s: Sound) => {
      if (m.slide === "in-below") s.slideIn = -3;
      if (m.slide === "in-above") s.slideIn = 3;
      if (m.slide === "out-down") s.slideOut = -3;
      if (m.slide === "out-up") s.slideOut = 3;
    };

    if (e.type === "note") {
      const midi = midiOf(e.pitch!);
      const s: Sound = { ...base, midi, channel: channelFor(e.position), string: e.position?.string, bend: bendOf(), vib: vibOf() };
      slideOf(s);
      if (m.slide === true) {
        const next = (byVoice.get(e.voice ?? 1) ?? []).find((x) => x.start.gt(it.start) && !x.skip && x.e.type === "note");
        if (next) s.slideTo = midiOf(next.e.pitch!) - midi;
      }
      if (m.trem) {
        const step = Frac.parse(String(m.trem));
        for (let t = start; t.lt(start.add(it.tiedLen)); t = t.add(step)) sounds.push({ ...s, start: t, end: t.add(step.mul(Frac.parse("9/10"))), bend: undefined });
      } else sounds.push(s);
      // a note after a flag slide is not re-attacked
      const prev = lastSound.get(e.voice ?? 1);
      if (prev?.slideTo !== undefined && prev.slideTo === midi - prev.midi) {
        s.velocity = clampVel(s.velocity * 0.6);
      }
      lastSound.set(e.voice ?? 1, s);
      if (e.mods?.keyswitch) {
        /* not a modifier; keyswitches come from render.keyswitch */
      }
      addKeyswitch(ctx, entry, m, s, sounds);
    } else if (e.type === "chord") {
      const order = e.pitches!.map((_, i) => i);
      const spread = m.arp ? Frac.parse("1/128") : Frac.ZERO;
      if (m.arp === "down") order.reverse();
      order.forEach((i, k) => {
        const pos = e.positions?.[i] ?? null;
        sounds.push({ ...base, start: start.add(spread.mul(k)), midi: midiOf(e.pitches![i]), channel: channelFor(pos), string: pos?.string, bend: bendOf(), vib: vibOf() });
      });
    } else if (e.type === "drum" || e.type === "drumset") {
      const kit = song.definitions?.instruments?.[part.instrument]?.drums ?? {};
      for (const d of e.type === "drum" ? [e.drum!] : e.drums!) {
        const note = kit[d] ?? DRUMS[d];
        const v = d === "snare.ghost" ? clampVel(vel * 0.4) : clampVel(vel);
        sounds.push({ ...base, velocity: v, midi: note, channel: 10 });
      }
    } else if (e.type === "symbol") {
      renderSymbol(ctx, part, plan, e, it, start, vel, path, sounds, channelFor, stringPitch);
    }
  }

  // a string sounds until it is struck again (per-string), and a note ends before it is struck again
  const byChan = new Map<string, Sound[]>();
  for (const s of sounds) {
    const k = plan.mode === "per-string" ? `${s.channel}` : `${s.channel}|${s.midi}`;
    if (!byChan.has(k)) byChan.set(k, []);
    byChan.get(k)!.push(s);
  }
  for (const list of byChan.values()) {
    list.sort((a, b) => a.start.cmp(b.start));
    for (let i = 0; i + 1 < list.length; i++) if (list[i].end.gt(list[i + 1].start)) list[i].end = list[i + 1].start;
  }
  return sounds;
}

function addKeyswitch(ctx: Ctx, entry: any, m: Record<string, any>, s: Sound, sounds: Sound[]) {
  const ks = entry.keyswitch;
  if (!ks) return;
  for (const tech of Object.keys(ks)) {
    if (!m[tech]) continue;
    sounds.push({ start: s.start, end: s.start.add(Frac.parse("1/128")), midi: ks[tech], channel: s.channel, velocity: 100, path: s.path });
  }
}

function humanizeOf(h: any): { timing: Frac; velocity: number } | null {
  const presets: Record<string, [string, number]> = { light: ["1/512", 4], medium: ["1/256", 8], heavy: ["1/128", 12] };
  if (typeof h === "string") return presets[h] ? { timing: Frac.parse(presets[h][0]), velocity: presets[h][1] } : null;
  if (h && typeof h === "object") return { timing: Frac.parse(h.timing ?? "0"), velocity: h.velocity ?? 0 };
  return null;
}

function applyFeel(start: Frac, it: { e: Ev }, entry: any, seed: number, path: string, barStart: Frac): Frac {
  let s = start;
  if (entry.swing) {
    const unit = Frac.parse(entry.swing.unit);
    const ratio = Frac.parse(String(entry.swing.ratio));
    const off = Frac.parse(it.e.at).div(unit);
    if (off.d === 1n && off.n % 2n === 1n) s = s.add(unit.mul(ratio.sub(Frac.ONE)).div(ratio.add(Frac.ONE)));
  }
  if (entry.offset) s = s.add(Frac.parse(entry.offset, true));
  if (entry.humanize) {
    const h = humanizeOf(entry.humanize);
    if (h && !h.timing.isZero()) {
      const u = seededUnit(seed, path, "humanize.timing");
      // quantise the random deviation to 1/3840 of a whole note so it stays exact
      const steps = Math.round(u * h.timing.mul(TICKS_PER_WHOLE).toNumber());
      s = s.add(Frac.of(steps, 3840));
    }
  }
  return s.lt(Frac.ZERO) ? Frac.ZERO : s;
}

function renderSymbol(
  ctx: Ctx,
  part: any,
  plan: ChannelPlan,
  e: Ev,
  it: { bar: ResolvedBar; bi: number; start: Frac; written: Frac },
  start: Frac,
  vel: number,
  path: string,
  sounds: Sound[],
  channelFor: (p?: Position | null) => number,
  stringPitch: (p: Position) => number,
) {
  const entry = it.bar.parts[part.id];
  const info = instrumentInfo(ctx.song, part.instrument);
  const patternId = e.mods?.pattern ?? entry.pattern ?? (info.family === "guitar" || info.family === "bass" ? "strum4" : "block");
  // the notes of the voicing: per string (positions) or pitches
  type V = { midi: number; pos: Position | null };
  let notes: V[] = [];
  if (e.positions) notes = e.positions.map((p) => ({ midi: stringPitch(p!), pos: p }));
  else if (e.pitches) notes = e.pitches.map((x) => ({ midi: midiOf(x), pos: null }));
  if (!notes.length) return;
  notes.sort((a, b) => a.midi - b.midi);
  const evStart = it.start;
  const evEnd = it.start.add(it.written);
  const shift = start.sub(it.start); // feel applied to the event onset moves every stroke
  const pat = patternDef(ctx.song, patternId);
  if (!pat) {
    for (const n of notes) sounds.push({ start, end: start.add(it.written), midi: n.midi, channel: channelFor(n.pos), string: n.pos?.string, velocity: clampVel(vel), path });
    return;
  }
  if (!pat.spread.isZero() && pat.spread.mul(TICKS_PER_WHOLE).roundHalfUp() === 0n)
    ctx.report.push({ path, category: "approximated", explanation: `The strum spread ${pat.spread} rounds to 0 ticks; the strum sounds as a block chord.` });
  const barStart = ctx.barStarts[it.bi];
  const cycle = pat.grid.mul(pat.steps.length);
  // first step at or after the event start
  let k = Number(evStart.sub(barStart).div(pat.grid).n / evStart.sub(barStart).div(pat.grid).d);
  if (barStart.add(pat.grid.mul(k)).lt(evStart)) k++;
  const sounding = new Map<number, Sound>(); // by string index in `notes`
  const stop = (t: Frac) => {
    for (const s of sounding.values()) if (s.end.gt(t)) s.end = t;
    sounding.clear();
  };
  for (;; k++) {
    const t = barStart.add(pat.grid.mul(k));
    if (t.ge(evEnd)) break;
    const stepIndex = Number(BigInt(k) % BigInt(pat.steps.length));
    const sym = pat.steps[stepIndex];
    let v = vel + (pat.accent.includes(stepIndex + 1) ? 12 : 0);
    let strikes: number[] = [];
    let dead = false;
    let order: "up" | "down" = "down";
    switch (sym) {
      case "D":
        strikes = notes.map((_, i) => i);
        break;
      case "U":
        strikes = notes.map((_, i) => i).reverse();
        order = "up";
        break;
      case "d":
        strikes = notes.map((_, i) => i).slice(-4);
        v *= 0.7;
        break;
      case "u":
        strikes = notes.map((_, i) => i).slice(-4).reverse();
        v *= 0.7;
        order = "up";
        break;
      case "X":
        strikes = notes.map((_, i) => i);
        dead = true;
        break;
      case ".":
        stop(t.add(shift));
        continue;
      case "-":
        continue;
      case "B":
        strikes = [0];
        break;
      default:
        if (/^[1-9]$/.test(sym)) {
          const sn = Number(sym);
          // a voicing in pitches (keyboards, harp, mallets) counts its notes from the top, like strings
          const i = notes.some((n) => n.pos) ? notes.findIndex((n) => n.pos?.string === sn) : notes.length - sn;
          if (i < 0) {
            ctx.report.push({ path, category: "omitted", explanation: `Pick step ${sym} names a ${notes.some((n) => n.pos) ? "string" : "note"} the voicing ${e.voicing ?? ""} does not use; it plays nothing.` });
            continue;
          }
          strikes = [i];
        }
    }
    void order;
    strikes.forEach((i, j) => {
      const n = notes[i];
      const on = t.add(pat.spread.mul(j)).add(shift);
      const prev = sounding.get(i);
      if (prev && prev.end.gt(on)) prev.end = on;
      const s: Sound = {
        start: on,
        end: dead ? on.add(Frac.parse("1/64")) : evEnd.add(shift),
        midi: n.midi,
        channel: channelFor(n.pos),
        string: n.pos?.string,
        velocity: clampVel(dead ? v * 0.6 : v),
        path,
      };
      sounds.push(s);
      if (!dead) sounding.set(i, s);
    });
  }
  void cycle;
}

function barLength(b: ResolvedBar): Frac {
  if (b.partial) {
    // a pickup: the longest voice of any part, or the harmony track
    let len = Frac.ZERO;
    for (const c of b.chords) len = len.max(Frac.parse(c.at).add(Frac.parse(c.dur)));
    for (const p of Object.values(b.parts)) for (const e of (p as any).events) if (e.dur && e.dur !== "grace") len = len.max(Frac.parse(e.at).add(Frac.parse(e.dur)));
    return len;
  }
  return meterLength(b.meter);
}

function pickupSig(len: Frac, meter: any): string {
  const unit = BigInt(meter.sig.split("/")[1]);
  const beats = len.mul(new Frac(unit));
  if (beats.d === 1n) return `${beats.n}/${unit}`;
  return `${len.n}/${len.d}`;
}

/** Track 0 and the tick timeline. */
function conductor(ctx: Ctx, title: string, partial: boolean): { track: MidiTrack; tempoMap: { tick: number; us: number }[] } {
  const { resolved, barStarts, ticker, song } = ctx;
  const ev: MidiEvent[] = [];
  const tempoMap: { tick: number; us: number }[] = [];
  let lastSig = "";
  let lastKey = "";
  let lastTempo = "";
  let tempoRounded = false;
  const counts = new Map<string, number>();
  for (const i of song.arrangement ?? []) counts.set(i.section, (counts.get(i.section) ?? 0) + 1);
  const seenInst = new Set<string>();
  const addTempo = (tick: number, q: Frac) => {
    const requested = usPerQuarter(q);
    const us = Math.max(1, Math.min(0xffffff, requested));
    if (requested !== us) ctx.report.push({ path: "song", category: "approximated", explanation: `Tempo ${q} quarter notes per minute exceeds the MIDI tempo range and is written as ${us} microseconds per quarter.` });
    if (!Frac.of(60000000).div(q).eq(Frac.of(us))) tempoRounded = true;
    ev.push({ tick, type: "tempo", bpm: q.toString(), microsecondsPerQuarter: us });
    tempoMap.push({ tick, us });
  };
  resolved.bars.forEach((b, i) => {
    const t = ticker.ticks(barStarts[i]);
    const len = barLength(b);
    const sig = b.partial ? pickupSig(len, b.meter) : b.meter.sig;
    if (sig !== lastSig) {
      ev.push({ tick: t, type: "timeSignature", sig });
      lastSig = sig;
    }
    const k = JSON.stringify(b.key);
    if (k !== lastKey) {
      const fifths = keyFifths(b.key);
      ev.push({ tick: t, type: "keySignature", sharps: fifths, minor: MINOR_FLAG_MODES.has(b.key?.mode) });
      lastKey = k;
    }
    const tk = JSON.stringify(b.tempo);
    if (tk !== lastTempo) {
      addTempo(t, quarterBpm(b.tempo));
      lastTempo = tk;
    }
    if (!seenInst.has(b.instance)) {
      seenInst.add(b.instance);
      const inst = (song.arrangement ?? []).find((x: any) => x.id === b.instance);
      const sec = (song.sections ?? []).find((s: any) => s.id === inst?.section);
      const n = b.instance.split(".").pop();
      const text = (sec?.name ?? b.instance) + ((counts.get(inst?.section ?? "") ?? 1) > 1 ? ` ${n}` : "");
      ev.push({ tick: t, type: "marker", text });
    }
    for (const e of b.events ?? []) {
      if (!e.tempo) continue;
      const at = barStarts[i].add(Frac.parse(e.at.offset));
      const from = quarterBpm(b.tempo);
      const to = quarterBpm(e.tempo);
      if (!e.ramp) {
        addTempo(ticker.ticks(at), to);
        continue;
      }
      // ramp: one tempo event per 1/16 note from its start to its end (§22.1)
      const ui = resolved.bars.findIndex((x) => x.instance === b.instance && x.pass === b.pass && x.sectionBar === e.ramp.until.bar);
      const until = ui >= 0 ? barStarts[ui].add(Frac.parse(e.ramp.until.offset)) : at;
      const step = Frac.parse("1/16");
      const span = until.sub(at);
      ctx.report.push({ path: `${b.instance}`, category: "approximated", explanation: `The tempo ramp to ${e.tempo.bpm} bpm is written as steps of one 1/16 note.` });
      for (let s = at; s.lt(until); s = s.add(step)) {
        const pos = s.add(step).min(until);
        const q = from.add(to.sub(from).mul(pos.sub(at).div(span)));
        addTempo(ticker.ticks(s), q);
      }
    }
  });
  const end = ticker.ticks(barStarts[barStarts.length - 1]);
  ev.push({ tick: end, type: "endOfTrack" });
  if (tempoRounded) ctx.report.push({ path: "song", category: "approximated", explanation: "Tempo values are written as whole microseconds per quarter note." });
  tempoMap.sort((a, b) => a.tick - b.tick);
  return { track: { name: title + (partial ? " (partial)" : ""), events: sortEvents(ev) }, tempoMap };
}

function secondsAt(tempoMap: { tick: number; us: number }[], tick: number): number {
  let s = 0;
  for (let i = 0; i < tempoMap.length; i++) {
    const t0 = tempoMap[i].tick;
    const t1 = i + 1 < tempoMap.length ? tempoMap[i + 1].tick : Infinity;
    if (tick <= t0) break;
    s += ((Math.min(tick, t1) - t0) * tempoMap[i].us) / 960 / 1e6;
  }
  return s;
}

function bendValue(x: number): number {
  const v = 8192 + Math.floor((x * 8192) / 12 + 0.5);
  return Math.max(0, Math.min(16383, v));
}

/** Converts sounds to MIDI events with pitch-bend curves (§16.8). */
function soundsToEvents(ctx: Ctx, sounds: Sound[], plan: ChannelPlan, program: number, tempoMap: { tick: number; us: number }[], songEnd: number): MidiEvent[] {
  const ev: MidiEvent[] = [];
  const bendChannels = new Set<number>();
  const curves: { channel: number; points: { tick: number; value: number }[]; on: number }[] = [];
  const notes: { on: number; off: number; s: Sound }[] = [];
  for (const s of sounds) {
    const on = ctx.ticker.ticks(s.start, s.path);
    let off = ctx.ticker.ticks(s.end, s.path);
    if (off <= on) off = on + 1;
    notes.push({ on, off, s });
    const curved = s.bend !== undefined || s.vib !== undefined || s.slideTo !== undefined || s.slideIn !== undefined || s.slideOut !== undefined;
    if (!curved) continue;
    bendChannels.add(s.channel);
    const len = off - on;
    const dev = (tick: number): number => {
      const r = len > 0 ? (tick - on) / len : 0;
      let x = 0;
      if (Array.isArray(s.bend)) {
        const pts = s.bend;
        if (pts.length === 1) x += pts[0];
        else {
          const pos = r * (pts.length - 1);
          const i = Math.min(Math.floor(pos), pts.length - 2);
          x += pts[i] + (pts[i + 1] - pts[i]) * (pos - i);
        }
      } else if (typeof s.bend === "number") x += s.bend;
      if (s.vib !== undefined && r >= 1 / 3) {
        const t0 = secondsAt(tempoMap, on + Math.round(len / 3));
        x += s.vib * Math.sin(2 * Math.PI * 5.5 * (secondsAt(tempoMap, tick) - t0));
      }
      if (s.slideTo !== undefined && r >= 3 / 4) x += s.slideTo * ((r - 3 / 4) / (1 / 4));
      const glide = Number(Frac.parse("1/32").mul(TICKS_PER_WHOLE).roundHalfUp());
      if (s.slideIn !== undefined && tick - on < glide) x += s.slideIn * (1 - (tick - on) / glide);
      if (s.slideOut !== undefined && off - tick < glide) x += s.slideOut * (1 - (off - tick) / glide);
      return x;
    };
    const points: { tick: number; value: number }[] = [];
    for (let t = on; t < off; t += 30) points.push({ tick: t, value: bendValue(dev(t)) });
    points.push({ tick: off, value: bendValue(dev(off)) });
    curves.push({ channel: s.channel, points, on });
  }
  for (const c of plan.channels) ev.push({ tick: 0, type: "program", channel: c, program });
  for (const c of [...bendChannels].sort((a, b) => a - b)) {
    ev.push({ tick: 0, type: "controller", channel: c, controller: 101, value: 0 });
    ev.push({ tick: 0, type: "controller", channel: c, controller: 100, value: 0 });
    ev.push({ tick: 0, type: "controller", channel: c, controller: 6, value: 12 });
    ev.push({ tick: 0, type: "controller", channel: c, controller: 38, value: 0 });
  }
  for (const n of notes) {
    ev.push({ tick: n.on, type: "noteOn", channel: n.s.channel, note: n.s.midi, velocity: n.s.velocity });
    ev.push({ tick: Math.min(n.off, songEnd), type: "noteOff", channel: n.s.channel, note: n.s.midi });
  }
  // pitch bends per channel: curves, resets before the next note-on and at the end of the song
  for (const ch of bendChannels) {
    const cs = curves.filter((c) => c.channel === ch).sort((a, b) => a.on - b.on);
    const ons = notes.filter((n) => n.s.channel === ch).map((n) => n.on).sort((a, b) => a - b);
    const out: { tick: number; value: number; force?: boolean }[] = [];
    let current = 8192;
    let ci = 0;
    const timeline = [...new Set([...ons, ...cs.flatMap((c) => c.points.map((p) => p.tick)), songEnd])].sort((a, b) => a - b);
    for (const t of timeline) {
      const curve = cs.find((c) => c.on === t);
      if (curve) {
        // onset sample always written
        for (const p of curve.points) {
          if (p.tick === curve.on || p.value !== current) {
            out.push({ tick: p.tick, value: p.value });
            current = p.value;
          }
        }
        ci++;
        continue;
      }
      if (ons.includes(t) || t === songEnd) {
        if (current !== 8192) {
          out.push({ tick: t, value: 8192 });
          current = 8192;
        }
      }
    }
    void ci;
    for (const p of out) ev.push({ tick: p.tick, type: "pitchBend", channel: ch, value: p.value });
  }
  return ev;
}

export interface RenderResult {
  data: MidiFileData;
  plan: ChannelPlan[];
  diagnostics: Diagnostic[];
  report: ReportEntry[];
}

/** Renders resolved bars to one MIDI file (all given parts). */
export function renderMidi(song: Song, resolved: Resolved, options: RenderOptions = {}): RenderResult {
  const partIds = options.parts ?? (song.parts ?? []).map((p: any) => p.id);
  const { plan, error } = planChannels(song, partIds);
  if (error) return { data: { format: 1, ppq: 960, tracks: [] }, plan, diagnostics: [error], report: [] };
  const barStarts: Frac[] = [Frac.ZERO];
  for (const b of resolved.bars) barStarts.push(barStarts[barStarts.length - 1].add(barLength(b)));
  const ctx: Ctx = { song, resolved, barStarts, ticker: new Ticker(), report: [], feel: options.feel !== false };
  const { track, tempoMap } = conductor(ctx, song.meta?.title ?? "Untitled", !!options.partial || resolved.partial);
  const songEnd = ctx.ticker.ticks(barStarts[barStarts.length - 1]);
  const tracks: MidiTrack[] = [track];
  for (const pl of plan) {
    const part = song.parts.find((p: any) => p.id === pl.part)!;
    const sounds = renderPart(ctx, part, pl);
    const info = instrumentInfo(song, part.instrument);
    const program = part.render?.midi?.program ?? info.program;
    const events = soundsToEvents(ctx, sounds, pl, program, tempoMap, songEnd);
    events.push({ tick: songEnd, type: "endOfTrack" });
    tracks.push({ name: part.name, events: sortEvents(events) });
    // report entries for this part (§22.1)
    const bends = sounds.filter((s) => s.bend !== undefined || s.vib !== undefined || s.slideTo !== undefined || s.slideIn !== undefined || s.slideOut !== undefined);
    if (bends.length) {
      ctx.report.push({
        path: `*/${pl.part}`,
        category: "requires-setup",
        explanation: `Pitch bends use a range of ±12 semitones on channel${pl.channels.length > 1 ? "s" : ""} ${pl.channels.join(", ")}. The receiving instrument must follow that range.`,
      });
      const where = [...new Set(bends.map((s) => s.path))];
      ctx.report.push({
        path: where.length === 1 ? where[0] : `*/${pl.part}`,
        category: "approximated",
        explanation: `${where.length} bend, vibrato or slide curve${where.length > 1 ? "s are" : " is"} written as pitch-bend events every 30 ticks.`,
      });
    }
    if (pl.mode === "per-string")
      ctx.report.push({
        path: `*/${pl.part}`,
        category: "requires-setup",
        explanation: `Per-string channels ${pl.channels.join(", ")}: route every channel of this track to the same sound so a bend on one string does not move the others.`,
      });
    if (info.placeholderProgram && part.render?.midi?.program === undefined)
      ctx.report.push({ path: `*/${pl.part}`, category: "requires-setup", explanation: info.family === "voice" ? `Program ${program} ("choir aahs") is a placeholder for a voice; replace the sound or mute the track.` : `Program ${program} ("${GM_PROGRAMS[program] ?? program}") stands in for ${info.name}, which General MIDI has no program for; replace the sound for a closer match.` });
    if (part.render?.keyswitch)
      for (const [tech, note] of Object.entries(part.render.keyswitch))
        ctx.report.push({ path: `*/${pl.part}`, category: "requires-setup", explanation: `Keyswitch note ${note} selects ${tech}; map it to that articulation in the patch.` });
    if (info.custom && info.custom.program === undefined)
      ctx.report.push({ path: `*/${pl.part}`, category: "requires-setup", explanation: `The custom instrument uses the program of its base, ${info.base}.` });
  }
  if (!ctx.ticker.maxError.isZero()) {
    const paths = [...new Set(ctx.ticker.rounded)];
    ctx.report.push({
      path: paths.length === 1 ? paths[0] : "song",
      category: "approximated",
      explanation: `${paths.length} position${paths.length === 1 ? "" : "s"} rounded to the nearest tick; the largest error is ${ctx.ticker.maxError.toNumber().toFixed(3)} tick.`,
    });
  }
  return { data: { format: 1, ppq: 960, tracks }, plan, diagnostics: [], report: groupReport(ctx.report) };
}

/** Groups repeated report entries with the same category and explanation (§22). */
export function groupReport(entries: ReportEntry[]): ReportEntry[] {
  const out: ReportEntry[] = [];
  const seen = new Map<string, ReportEntry & { paths: string[] }>();
  for (const e of entries) {
    const k = `${e.category}|${e.explanation}`;
    const g = seen.get(k);
    if (g) {
      if (!g.paths.includes(e.path)) g.paths.push(e.path);
    } else {
      const ng = { ...e, paths: [e.path] };
      seen.set(k, ng);
      out.push(ng);
    }
  }
  return out.map((g: any) => {
    const paths: string[] = g.paths;
    const path = paths.length === 1 ? paths[0] : groupPath(paths);
    return { path, category: g.category, explanation: paths.length > 1 ? `${g.explanation} (${paths.length} places)` : g.explanation };
  });
}

function groupPath(paths: string[]): string {
  const parts = paths.map((p) => p.split("/"));
  const part = parts[0][1];
  if (part && parts.every((p) => p[1] === part)) return `*/${part}`;
  return "song";
}
