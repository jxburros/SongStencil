// Exact rational arithmetic for durations, offsets and tempos (§5.1).
// Values are reduced bigint pairs; nothing here ever produces a float.

const LIMIT = 2n ** 31n;

function gcd(a: bigint, b: bigint): bigint {
  if (a < 0n) a = -a;
  if (b < 0n) b = -b;
  while (b !== 0n) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

export class FractionError extends Error {}

export class Frac {
  readonly n: bigint;
  readonly d: bigint;

  constructor(n: bigint, d: bigint = 1n) {
    if (d === 0n) throw new FractionError("zero denominator");
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d) || 1n;
    this.n = n / g;
    this.d = d / g;
    if (this.d > LIMIT) throw new FractionError("denominator exceeds 2^31");
  }

  static readonly ZERO = new Frac(0n);
  static readonly ONE = new Frac(1n);

  static of(n: number | bigint, d: number | bigint = 1): Frac {
    return new Frac(BigInt(n), BigInt(d));
  }

  /** Parses "n/d" or "n". With signed, a leading "-" is allowed (§5.1). */
  static parse(text: string, signed = false): Frac {
    const m = /^(-?)([0-9]+)(?:\/([0-9]+))?$/.exec(text);
    if (!m) throw new FractionError(`not a fraction: ${JSON.stringify(text)}`);
    if (m[1] && !signed) throw new FractionError(`a sign is not allowed here: ${text}`);
    const d = m[3] === undefined ? 1n : BigInt(m[3]);
    if (d === 0n) throw new FractionError(`zero denominator: ${text}`);
    const n = BigInt(m[2]);
    return new Frac(m[1] ? -n : n, d);
  }

  static isValid(text: string, signed = false): boolean {
    try {
      Frac.parse(text, signed);
      return true;
    } catch {
      return false;
    }
  }

  add(o: Frac): Frac {
    return new Frac(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o: Frac): Frac {
    return new Frac(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o: Frac | number | bigint): Frac {
    const f = o instanceof Frac ? o : Frac.of(o);
    return new Frac(this.n * f.n, this.d * f.d);
  }
  div(o: Frac | number | bigint): Frac {
    const f = o instanceof Frac ? o : Frac.of(o);
    if (f.n === 0n) throw new FractionError("division by zero");
    return new Frac(this.n * f.d, this.d * f.n);
  }
  cmp(o: Frac): number {
    const l = this.n * o.d;
    const r = o.n * this.d;
    return l < r ? -1 : l > r ? 1 : 0;
  }
  eq(o: Frac): boolean {
    return this.n === o.n && this.d === o.d;
  }
  lt(o: Frac): boolean {
    return this.cmp(o) < 0;
  }
  le(o: Frac): boolean {
    return this.cmp(o) <= 0;
  }
  gt(o: Frac): boolean {
    return this.cmp(o) > 0;
  }
  ge(o: Frac): boolean {
    return this.cmp(o) >= 0;
  }
  isZero(): boolean {
    return this.n === 0n;
  }
  isNegative(): boolean {
    return this.n < 0n;
  }
  min(o: Frac): Frac {
    return this.le(o) ? this : o;
  }
  max(o: Frac): Frac {
    return this.ge(o) ? this : o;
  }
  /** True when the denominator is a power of two. */
  isDyadic(): boolean {
    return (this.d & (this.d - 1n)) === 0n;
  }

  /** Canonical text: reduced, "-" only when negative, denominator omitted when 1. */
  toString(): string {
    return this.d === 1n ? `${this.n}` : `${this.n}/${this.d}`;
  }
  toJSON(): string {
    return this.toString();
  }

  /** Nearest integer to n/d, halves rounded up (toward +infinity). */
  roundHalfUp(): bigint {
    // floor((2n + d) / 2d)
    const num = 2n * this.n + this.d;
    const den = 2n * this.d;
    let q = num / den;
    if (num % den !== 0n && num < 0n) q -= 1n;
    return q;
  }

  /** Only for display or for non-musical quantities such as seconds. */
  toNumber(): number {
    return Number(this.n) / Number(this.d);
  }
}

export function frac(text: string | Frac): Frac {
  return text instanceof Frac ? text : Frac.parse(text);
}

export function sumFracs(values: Frac[]): Frac {
  return values.reduce((a, b) => a.add(b), Frac.ZERO);
}
