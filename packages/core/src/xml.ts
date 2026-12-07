// A small, strict-enough XML reader for MusicXML: elements, attributes, text, CDATA, comments,
// processing instructions, a DOCTYPE with an internal subset, and the predefined and numeric entities.

export interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  children: XmlElement[];
  /** Concatenated character data directly inside this element. */
  text: string;
}

export class XmlError extends Error {}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decode(s: string): string {
  if (!s.includes("&")) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*);/g, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

export function parseXml(input: string): XmlElement {
  const s = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  let i = 0;
  const root: XmlElement = { name: "#document", attrs: {}, children: [], text: "" };
  const stack: XmlElement[] = [root];
  const fail = (msg: string): never => {
    const line = s.slice(0, i).split("\n").length;
    throw new XmlError(`${msg} (line ${line})`);
  };
  while (i < s.length) {
    const lt = s.indexOf("<", i);
    if (lt < 0) {
      stack[stack.length - 1].text += decode(s.slice(i));
      break;
    }
    if (lt > i) stack[stack.length - 1].text += decode(s.slice(i, lt));
    i = lt;
    if (s.startsWith("<!--", i)) {
      const end = s.indexOf("-->", i + 4);
      if (end < 0) fail("unclosed comment");
      i = end + 3;
    } else if (s.startsWith("<![CDATA[", i)) {
      const end = s.indexOf("]]>", i + 9);
      if (end < 0) fail("unclosed CDATA section");
      stack[stack.length - 1].text += s.slice(i + 9, end);
      i = end + 3;
    } else if (s.startsWith("<?", i)) {
      const end = s.indexOf("?>", i + 2);
      if (end < 0) fail("unclosed processing instruction");
      i = end + 2;
    } else if (s.startsWith("<!", i)) {
      // DOCTYPE, possibly with an internal subset in brackets
      let depth = 0;
      let j = i + 2;
      for (; j < s.length; j++) {
        const c = s[j];
        if (c === "[") depth++;
        else if (c === "]") depth--;
        else if (c === ">" && depth <= 0) break;
      }
      if (j >= s.length) fail("unclosed declaration");
      i = j + 1;
    } else if (s[i + 1] === "/") {
      const end = s.indexOf(">", i);
      if (end < 0) fail("unclosed end tag");
      const name = s.slice(i + 2, end).trim();
      const top = stack.pop();
      if (!top || top.name !== name || stack.length === 0) fail(`unexpected </${name}>`);
      i = end + 1;
    } else {
      const m = /^<([A-Za-z_:][-A-Za-z0-9_:.]*)/.exec(s.slice(i, i + 200));
      if (!m) fail("malformed tag");
      const el: XmlElement = { name: m![1], attrs: {}, children: [], text: "" };
      i += m![0].length;
      for (;;) {
        while (i < s.length && /\s/.test(s[i])) i++;
        if (s[i] === ">" || s.startsWith("/>", i)) break;
        const am = /^([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)')/.exec(s.slice(i, i + 4096));
        if (!am) fail(`malformed attribute in <${el.name}>`);
        el.attrs[am![1]] = decode(am![3] ?? am![4] ?? "");
        i += am![0].length;
      }
      stack[stack.length - 1].children.push(el);
      if (s[i] === ">") {
        stack.push(el);
        i += 1;
      } else i += 2;
    }
  }
  if (stack.length !== 1) fail(`<${stack[stack.length - 1].name}> is not closed`);
  const top = root.children.filter((c) => c.name);
  if (top.length !== 1) throw new XmlError("an XML document has exactly one root element");
  return top[0];
}

// ---- convenience accessors ----

export function child(el: XmlElement | undefined, name: string): XmlElement | undefined {
  return el?.children.find((c) => c.name === name);
}

export function children(el: XmlElement | undefined, name?: string): XmlElement[] {
  if (!el) return [];
  return name ? el.children.filter((c) => c.name === name) : el.children;
}

export function textOf(el: XmlElement | undefined, name?: string): string | undefined {
  const e = name ? child(el, name) : el;
  return e ? e.text.trim() : undefined;
}

export function numberOf(el: XmlElement | undefined, name: string): number | undefined {
  const t = textOf(el, name);
  if (t === undefined || t === "") return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

// ---- compressed MusicXML (.mxl) ----

/**
 * Reads the root score of a compressed MusicXML (.mxl) file: a zip archive whose
 * META-INF/container.xml names the score. `inflateRaw` decompresses a deflate stream
 * (Node: zlib.inflateRawSync), so the core stays free of platform modules.
 */
export function readMxl(bytes: Uint8Array, inflateRaw: (data: Uint8Array) => Uint8Array): string {
  const files = unzipEntries(bytes);
  const td = new TextDecoder("utf-8");
  const read = (name: string): string => {
    const f = files.get(name);
    if (!f) throw new XmlError(`${name} is missing from the .mxl archive`);
    const data = f.method === 0 ? f.data : f.method === 8 ? inflateRaw(f.data) : null;
    if (!data) throw new XmlError(`${name} uses an unsupported zip compression method (${f.method})`);
    return decodeXmlBytes(data, td);
  };
  let rootPath: string | undefined;
  if (files.has("META-INF/container.xml")) {
    const c = parseXml(read("META-INF/container.xml"));
    const rf = children(child(c, "rootfiles"), "rootfile").find((r) => !r.attrs["media-type"] || /musicxml|xml/.test(r.attrs["media-type"]));
    rootPath = rf?.attrs["full-path"];
  }
  if (!rootPath) rootPath = [...files.keys()].find((n) => !n.startsWith("META-INF/") && /\.(musicxml|xml)$/i.test(n));
  if (!rootPath) throw new XmlError("the .mxl archive has no score");
  return read(rootPath);
}

/** Decodes XML bytes as UTF-8 or UTF-16 (by byte-order mark). */
export function decodeXmlBytes(data: Uint8Array, td = new TextDecoder("utf-8")): string {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder("utf-16le").decode(data.subarray(2));
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder("utf-16be").decode(data.subarray(2));
  return td.decode(data);
}

function unzipEntries(b: Uint8Array): Map<string, { method: number; data: Uint8Array }> {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // end of central directory: last occurrence of PK\x05\x06
  let eocd = -1;
  for (let p = b.length - 22; p >= Math.max(0, b.length - 65557); p--) {
    if (dv.getUint32(p, true) === 0x06054b50) {
      eocd = p;
      break;
    }
  }
  if (eocd < 0) throw new XmlError("not a zip archive (no end of central directory)");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = new Map<string, { method: number; data: Uint8Array }>();
  const td = new TextDecoder("utf-8");
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new XmlError("corrupt zip central directory");
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const xlen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = td.decode(b.subarray(p + 46, p + 46 + nlen));
    const lnlen = dv.getUint16(local + 26, true);
    const lxlen = dv.getUint16(local + 28, true);
    const start = local + 30 + lnlen + lxlen;
    out.set(name, { method, data: b.subarray(start, start + csize) });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}
