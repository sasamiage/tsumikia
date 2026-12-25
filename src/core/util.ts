// 共通の小さな道具
// 向き: 0=下 1=上 2=北(-z) 3=南(+z) 4=西(-x) 5=東(+x)
export const DX = [0, 0, 0, 0, -1, 1];
export const DY = [-1, 1, 0, 0, 0, 0];
export const DZ = [0, 0, -1, 1, 0, 0];
export const opp = (d: number) => d ^ 1;
export const DIR_YAW = [0, 0, 0, Math.PI, Math.PI / 2, -Math.PI / 2];

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const mod = (a: number, n: number) => ((a % n) + n) % n;
export const wrapAngle = (a: number) => {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
};
export const angleLerp = (a: number, b: number, t: number) => a + wrapAngle(b - a) * t;
export const dist3 = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  Math.sqrt((x0 - x1) ** 2 + (y0 - y1) ** 2 + (z0 - z1) ** 2);

export function hash2(seed: number, x: number, z: number): number {
  let h = (seed | 0) ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export function hash3(seed: number, x: number, y: number, z: number): number {
  return hash2(hash2(seed, x, z), y | 0, 0x5bd1);
}
/** 文字列 → 32bitの種 */
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

/** 速くて再現できる乱数 */
export class RNG {
  s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 0x9e3779b9;
  }
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(n: number): number {
    return (this.next() * n) | 0;
  }
  /** a以上b以下の整数 */
  range(a: number, b: number): number {
    return a + ((this.next() * (b - a + 1)) | 0);
  }
  float(a: number, b: number): number {
    return a + this.next() * (b - a);
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(arr: ArrayLike<T>): T {
    return arr[(this.next() * arr.length) | 0];
  }
  gauss(): number {
    return (this.next() + this.next() + this.next() + this.next() - 2) * 1.0;
  }
}

/** ゲーム中のふつうの乱数(再現不要) */
export const rnd = Math.random;
export const rint = (n: number) => (Math.random() * n) | 0;
export const rrange = (a: number, b: number) => a + ((Math.random() * (b - a + 1)) | 0);
export const rfloat = (a: number, b: number) => a + Math.random() * (b - a);
export const chance = (p: number) => Math.random() < p;
export function pick<T>(a: ArrayLike<T>): T {
  return a[(Math.random() * a.length) | 0];
}

export type AABB = [number, number, number, number, number, number];

export const chunkKey = (cx: number, cz: number) => (cx + 0x8000) * 0x10000 + (cz + 0x8000);

export class Emitter {
  private m = new Map<string, Function[]>();
  on(ev: string, f: Function) {
    const a = this.m.get(ev);
    if (a) a.push(f);
    else this.m.set(ev, [f]);
  }
  emit(ev: string, ...args: any[]) {
    const a = this.m.get(ev);
    if (a) for (const f of a) f(...args);
  }
}
