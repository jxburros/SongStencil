// Reference fingering profile default-0.1 (§17.3, §17.4, §17.5).
import { Frac } from "./fraction.js";
import type { Position } from "./musicstring.js";

export const RESOLVER_PROFILE = "default-0.1";

export interface Strings {
  tuning: number[]; // MIDI of open strings, lowest string first (as in the song file)
  capo: number;
  frets: number;
}

export interface OnsetNote {
  midi: number;
  fixed?: Position; // a position the resolver must not change
  start: Frac;
  end: Frac;
  voice: number;
  legato?: "hammer" | "pull" | "slide-in"; // destination of hammer/pull, or the note after a flag slide
}

export interface Onset {
  time: Frac;
  voice: number;
  notes: OnsetNote[]; // chord-member order
  /** For a chord-symbol event: candidate voicings (positions as given). When set, `notes` is ignored. */
  voicings?: { id: string; positions: Position[]; fixed?: boolean }[];
  end?: Frac;
}

export interface OnsetChoice {
  positions: Position[];
  voicing?: string;
}

/** String number (1 = highest) → MIDI of the open string with capo. */
function openMidi(s: Strings, string: number): number {
  return s.tuning[s.tuning.length - string] + s.capo;
}

export function noteOptions(s: Strings, midi: number): Position[] {
  const out: Position[] = [];
  for (let string = 1; string <= s.tuning.length; string++) {
    const fret = midi - openMidi(s, string);
    if (fret >= 0 && fret + s.capo <= s.frets) out.push({ string, fret });
  }
  return out;
}

export function spanOk(ps: Position[]): boolean {
  const fretted = ps.filter((p) => p.fret > 0).map((p) => p.fret);
  if (fretted.length < 2) return true;
  const lo = Math.min(...fretted);
  const hi = Math.max(...fretted);
  return hi - lo <= (hi > 12 ? 5 : 4);
}

interface State {
  mv: number;
  sum: number;
  seq: number[]; // flattened (string, fret) pairs
  ids: string[];
  hand: number; // lowest fretted position, 0 = at the nut
  active: { end: Frac; string: number }[];
  last: Map<number, Position>; // last position per voice
  choices: OnsetChoice[];
}

function better(a: State, b: State): boolean {
  if (a.mv !== b.mv) return a.mv < b.mv;
  if (a.sum !== b.sum) return a.sum < b.sum;
  const n = Math.min(a.seq.length, b.seq.length);
  for (let i = 0; i < n; i++) if (a.seq[i] !== b.seq[i]) return a.seq[i] < b.seq[i];
  for (let i = 0; i < Math.min(a.ids.length, b.ids.length); i++) if (a.ids[i] !== b.ids[i]) return a.ids[i] < b.ids[i];
  return false;
}

function stateKey(s: State, time: Frac): string {
  const act = s.active
    .filter((a) => a.end.gt(time))
    .map((a) => `${a.string}:${a.end}`)
    .sort()
    .join(",");
  const last = [...s.last.entries()].map(([v, p]) => `${v}:${p.string}.${p.fret}`).sort().join(",");
  return `${s.hand}|${act}|${last}`;
}

/** Chooses positions for a sequence of onsets. Returns the choices, or the index of the first unplayable onset. */
export function resolveFingering(strings: Strings, onsets: Onset[]): { choices: OnsetChoice[] } | { failedAt: number } {
  let states: State[] = [{ mv: 0, sum: 0, seq: [], ids: [], hand: 0, active: [], last: new Map(), choices: [] }];
  for (let i = 0; i < onsets.length; i++) {
    const on = onsets[i];
    const cands: { positions: Position[]; voicing?: string; ends: Frac[] }[] = [];
    if (on.voicings) {
      for (const v of on.voicings) cands.push({ positions: v.positions, voicing: v.id, ends: v.positions.map(() => on.end ?? on.time) });
    } else {
      const opts = on.notes.map((n) => (n.fixed ? [n.fixed] : noteOptions(strings, n.midi)));
      const rec = (k: number, acc: Position[]) => {
        if (k === opts.length) {
          if (new Set(acc.map((p) => p.string)).size === acc.length && spanOk(acc)) cands.push({ positions: [...acc], ends: on.notes.map((n) => n.end) });
          return;
        }
        for (const p of opts[k]) {
          acc.push(p);
          rec(k + 1, acc);
          acc.pop();
        }
      };
      rec(0, []);
    }
    const next = new Map<string, State>();
    for (const st of states) {
      const busy = new Set(st.active.filter((a) => a.end.gt(on.time)).map((a) => a.string));
      for (const c of cands) {
        if (c.positions.some((p) => busy.has(p.string))) continue;
        // legato constraints (§17.3 rule 4)
        let ok = true;
        if (!on.voicings) {
          on.notes.forEach((n, k) => {
            if (!n.legato) return;
            const prev = st.last.get(n.voice);
            if (!prev) return;
            const p = c.positions[k];
            if (prev.string !== p.string) ok = false;
            else if (n.legato === "hammer" && !(p.fret > prev.fret)) ok = false;
            else if (n.legato === "pull" && !(p.fret < prev.fret)) ok = false;
          });
        }
        if (!ok) continue;
        const fretted = c.positions.filter((p) => p.fret > 0).map((p) => p.fret);
        let mv = st.mv;
        let hand = st.hand;
        if (fretted.length) {
          const lo = Math.min(...fretted);
          mv += Math.abs(lo - st.hand);
          hand = lo;
        }
        const ns: State = {
          mv,
          sum: st.sum + c.positions.reduce((a, p) => a + p.fret, 0),
          seq: [...st.seq, ...c.positions.flatMap((p) => [p.string, p.fret])],
          ids: c.voicing ? [...st.ids, c.voicing] : st.ids,
          hand,
          active: [...st.active.filter((a) => a.end.gt(on.time)), ...c.positions.map((p, k) => ({ end: c.ends[k], string: p.string }))],
          last: new Map(st.last),
          choices: [...st.choices, { positions: c.positions, voicing: c.voicing }],
        };
        if (!on.voicings && c.positions.length) ns.last.set(on.voice, c.positions[c.positions.length - 1]);
        const nextTime = onsets[i + 1]?.time ?? on.time;
        const k = stateKey(ns, nextTime);
        const cur = next.get(k);
        if (!cur || better(ns, cur)) next.set(k, ns);
      }
    }
    if (next.size === 0) return { failedAt: i };
    states = [...next.values()];
  }
  let best = states[0];
  for (const s of states) if (better(s, best)) best = s;
  return { choices: best.choices };
}
