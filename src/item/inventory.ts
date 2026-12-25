// 入れ物の共通の扱い
import { Stack, copy, maxOf, same } from './items';

export interface Inv {
  size: number; get(i: number): Stack; set(i: number, s: Stack): void;
  /** そのマスに入れてよいか / 取り出せるか(ホッパー用) */
  ok?(i: number, s: Stack): boolean; take?(i: number): boolean; dirty?(): void;
}
export class Bag implements Inv {
  constructor(public a: Stack[], public on?: () => void, public okf?: (i: number, s: Stack) => boolean, public takef?: (i: number) => boolean) {}
  get size() { return this.a.length; }
  get(i: number) { return this.a[i] || null; }
  set(i: number, s: Stack) { this.a[i] = s && s.n > 0 ? s : null; if (this.on) this.on(); }
  ok(i: number, s: Stack) { return this.okf ? this.okf(i, s) : true; }
  take(i: number) { return this.takef ? this.takef(i) : true; }
  dirty() { if (this.on) this.on(); }
}
/** 二つの入れ物を一つに見せる(大きいチェスト) */
export class Pair implements Inv {
  constructor(public a: Inv, public b: Inv) {}
  get size() { return this.a.size + this.b.size; }
  get(i: number) { return i < this.a.size ? this.a.get(i) : this.b.get(i - this.a.size); }
  set(i: number, s: Stack) { if (i < this.a.size) this.a.set(i, s); else this.b.set(i - this.a.size, s); }
  dirty() { this.a.dirty?.(); this.b.dirty?.(); }
}
/** 入れる。入りきらなかった残り(なければnull)を返す。sは変えない */
export function insert(v: Inv, s: Stack, slots?: number[], dry = false): Stack {
  if (!s || s.n <= 0) return null;
  let n = s.n; const mx = maxOf(s), idx = slots || Array.from({ length: v.size }, (_, i) => i);
  if (mx > 1) for (const i of idx) { if (n <= 0) break; const q = v.get(i); if (!q || !same(q, s) || q.n >= mx || (v.ok && !v.ok(i, s))) continue; const k = Math.min(n, mx - q.n); if (!dry) { q.n += k; v.set(i, q); } n -= k; }
  for (const i of idx) { if (n <= 0) break; if (v.get(i) || (v.ok && !v.ok(i, s))) continue; const k = Math.min(n, mx); if (!dry) v.set(i, copy(s, k)); n -= k; }
  return n > 0 ? copy(s, n) : null;
}
export function count(v: Inv, f: (s: Stack) => boolean): number { let n = 0; for (let i = 0; i < v.size; i++) { const s = v.get(i); if (s && f(s)) n += s.n; } return n; }
export function removeFrom(v: Inv, f: (s: Stack) => boolean, n: number): number { let k = n; for (let i = 0; i < v.size && k > 0; i++) { const s = v.get(i); if (s && f(s)) { const t = Math.min(k, s.n); s.n -= t; k -= t; v.set(i, s.n > 0 ? s : null); } } return n - k; }
export const fill15 = (v: Inv): number => { let a = 0, any = false; for (let i = 0; i < v.size; i++) { const s = v.get(i); if (s) { a += s.n / maxOf(s); any = true; } } return any ? Math.floor((a / v.size) * 14) + 1 : 0; };
/** きれいに並べる */
export function sortInv(v: Inv, from: number, to: number, order: (i: string) => number) {
  const all: Stack[] = []; for (let i = from; i < to; i++) { const s = v.get(i); if (s) all.push(s); v.set(i, null); }
  all.sort((p, q) => order(p.i) - order(q.i) || q.n - p.n);
  const slots = Array.from({ length: to - from }, (_, i) => from + i); for (const s of all) insert(v, s, slots);
}
