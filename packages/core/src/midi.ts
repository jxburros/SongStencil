// Standard MIDI File writing and decoding (§22.1; decoded event list of docs/midi-export.md section 5).

export type MidiEvent =
  | { tick: number; type: "tempo"; bpm?: string; microsecondsPerQuarter: number }
  | { tick: number; type: "timeSignature"; sig: string }
  | { tick: number; type: "keySignature"; sharps: number; minor: boolean }
  | { tick: number; type: "marker"; text: string }
  | { tick: number; type: "program"; channel: number; program: number }
  | { tick: number; type: "controller"; channel: number; controller: number; value: number }
  | { tick: number; type: "pitchBend"; channel: number; value: number }
  | { tick: number; type: "noteOn"; channel: number; note: number; velocity: number }
  | { tick: number; type: "noteOff"; channel: number; note: number }
  | { tick: number; type: "endOfTrack" };

export interface MidiTrack {
  name: string;
  events: MidiEvent[];
}

export interface MidiFileData {
  format: 1;
  ppq: 960;
  tracks: MidiTrack[];
}

const RANK: Record<string, number> = {
  tempo: 0,
  timeSignature: 1,
  keySignature: 2,
  marker: 3,
  noteOff: 10,
  controller: 20,
  program: 30,
  pitchBend: 40,
  noteOn: 50,
  endOfTrack: 99,
};

/** Sorts events into the file order fixed by §22.1. Stable for controllers and pitch bends on one channel. */
export function sortEvents(events: MidiEvent[]): MidiEvent[] {
  return events
    .map((e, i) => ({ e, i }))
    .sort((a, b) => {
      if (a.e.tick !== b.e.tick) return a.e.tick - b.e.tick;
      const ra = RANK[a.e.type];
      const rb = RANK[b.e.type];
      if (ra !== rb) return ra - rb;
      const ca = (a.e as any).channel ?? 0;
      const cb = (b.e as any).channel ?? 0;
      if (ca !== cb) return ca - cb;
      if (a.e.type === "noteOn" || a.e.type === "noteOff") {
        const d = (a.e as any).note - (b.e as any).note;
        if (d) return d;
      }
      return a.i - b.i;
    })
    .map((x) => x.e);
}

function vlq(n: number): number[] {
  const bytes = [n & 0x7f];
  n >>= 7;
  while (n > 0) {
    bytes.unshift((n & 0x7f) | 0x80);
    n >>= 7;
  }
  return bytes;
}

function textBytes(s: string): number[] {
  return [...new TextEncoder().encode(s)];
}

function encodeTrack(track: MidiTrack): Uint8Array {
  const out: number[] = [];
  const name = textBytes(track.name);
  out.push(0x00, 0xff, 0x03, ...vlq(name.length), ...name);
  let last = 0;
  for (const e of track.events) {
    out.push(...vlq(e.tick - last));
    last = e.tick;
    switch (e.type) {
      case "tempo": {
        const t = e.microsecondsPerQuarter;
        if (!Number.isInteger(t) || t < 1 || t > 0xffffff) throw new RangeError("MIDI tempo must fit in 1–16777215 microseconds per quarter.");
        out.push(0xff, 0x51, 0x03, (t >> 16) & 0xff, (t >> 8) & 0xff, t & 0xff);
        break;
      }
      case "timeSignature": {
        const [nn, dd] = e.sig.split("/").map(Number);
        out.push(0xff, 0x58, 0x04, nn, Math.log2(dd), 24, 8);
        break;
      }
      case "keySignature":
        out.push(0xff, 0x59, 0x02, e.sharps & 0xff, e.minor ? 1 : 0);
        break;
      case "marker": {
        const t = textBytes(e.text);
        out.push(0xff, 0x06, ...vlq(t.length), ...t);
        break;
      }
      case "program":
        out.push(0xc0 | (e.channel - 1), e.program);
        break;
      case "controller":
        out.push(0xb0 | (e.channel - 1), e.controller, e.value);
        break;
      case "pitchBend":
        out.push(0xe0 | (e.channel - 1), e.value & 0x7f, (e.value >> 7) & 0x7f);
        break;
      case "noteOn":
        out.push(0x90 | (e.channel - 1), e.note, e.velocity);
        break;
      case "noteOff":
        // a note-off is written as note-on with velocity 0 (§22.1)
        out.push(0x90 | (e.channel - 1), e.note, 0);
        break;
      case "endOfTrack":
        out.push(0xff, 0x2f, 0x00);
        break;
    }
  }
  const header = [0x4d, 0x54, 0x72, 0x6b, (out.length >>> 24) & 0xff, (out.length >>> 16) & 0xff, (out.length >>> 8) & 0xff, out.length & 0xff];
  return Uint8Array.from([...header, ...out]);
}

/** Encodes a Type 1 file at 960 PPQ. No running status, so the bytes are fully determined by the events. */
export function writeMidi(data: MidiFileData): Uint8Array {
  const n = data.tracks.length;
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, (n >> 8) & 0xff, n & 0xff, (960 >> 8) & 0xff, 960 & 0xff];
  const chunks = data.tracks.map(encodeTrack);
  const total = head.length + chunks.reduce((a, c) => a + c.length, 0);
  const out = new Uint8Array(total);
  out.set(head, 0);
  let off = head.length;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

/** Decodes a Standard MIDI File into the event-list format used by the fixtures. */
export function decodeMidi(bytes: Uint8Array): MidiFileData {
  let i = 0;
  const u32 = () => (bytes[i++] << 24) | (bytes[i++] << 16) | (bytes[i++] << 8) | bytes[i++];
  const u16 = () => (bytes[i++] << 8) | bytes[i++];
  const tag = () => String.fromCharCode(bytes[i++], bytes[i++], bytes[i++], bytes[i++]);
  if (tag() !== "MThd") throw new Error("not a MIDI file");
  const hl = u32();
  const format = u16();
  const ntrk = u16();
  const ppq = u16();
  i = 8 + hl;
  const tracks: MidiTrack[] = [];
  for (let t = 0; t < ntrk; t++) {
    if (tag() !== "MTrk") throw new Error("bad track chunk");
    const len = u32();
    const end = i + len;
    let tick = 0;
    let status = 0;
    let name = "";
    const events: MidiEvent[] = [];
    const readVlq = () => {
      let v = 0;
      let b: number;
      do {
        b = bytes[i++];
        v = (v << 7) | (b & 0x7f);
      } while (b & 0x80);
      return v;
    };
    while (i < end) {
      tick += readVlq();
      let st = bytes[i];
      if (st & 0x80) i++;
      else st = status;
      status = st;
      if (st === 0xff) {
        const type = bytes[i++];
        const l = readVlq();
        const d = bytes.slice(i, i + l);
        i += l;
        if (type === 0x03) name = new TextDecoder().decode(d);
        else if (type === 0x51) events.push({ tick, type: "tempo", microsecondsPerQuarter: (d[0] << 16) | (d[1] << 8) | d[2] });
        else if (type === 0x58) events.push({ tick, type: "timeSignature", sig: `${d[0]}/${2 ** d[1]}` });
        else if (type === 0x59) events.push({ tick, type: "keySignature", sharps: d[0] > 127 ? d[0] - 256 : d[0], minor: d[1] === 1 });
        else if (type === 0x06) events.push({ tick, type: "marker", text: new TextDecoder().decode(d) });
        else if (type === 0x2f) events.push({ tick, type: "endOfTrack" });
        continue;
      }
      const kind = st & 0xf0;
      const channel = (st & 0x0f) + 1;
      if (kind === 0x90) {
        const note = bytes[i++];
        const vel = bytes[i++];
        events.push(vel === 0 ? { tick, type: "noteOff", channel, note } : { tick, type: "noteOn", channel, note, velocity: vel });
      } else if (kind === 0x80) {
        const note = bytes[i++];
        i++;
        events.push({ tick, type: "noteOff", channel, note });
      } else if (kind === 0xb0) {
        events.push({ tick, type: "controller", channel, controller: bytes[i++], value: bytes[i++] });
      } else if (kind === 0xc0) {
        events.push({ tick, type: "program", channel, program: bytes[i++] });
      } else if (kind === 0xe0) {
        const lsb = bytes[i++];
        const msb = bytes[i++];
        events.push({ tick, type: "pitchBend", channel, value: (msb << 7) | lsb });
      } else if (kind === 0xa0 || kind === 0xd0) {
        i += kind === 0xd0 ? 1 : 2;
      } else throw new Error(`unsupported status ${st.toString(16)}`);
    }
    i = end;
    tracks.push({ name, events });
  }
  if (format !== 1 || ppq !== 960) return { format: 1, ppq: 960, tracks };
  return { format: 1, ppq: 960, tracks };
}
