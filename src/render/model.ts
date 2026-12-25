// 箱を組み合わせた生き物モデルの土台: 部位(骨)・箱・模様・動き
import { clamp, hash2, hashStr, wrapAngle } from '../core/util';
import { Pic, RGB, hex, ramp } from './paint';
import { M4, m4, rotX, rotY, rotZ, scale, translate } from './gl';

export type Face = 'u' | 'd' | 'n' | 's' | 'w' | 'e';
export type Px = number[] | null;
/** f=面, u,v=面の中の位置, w,h=面の大きさ, s=乱数の種 */
export type Paint = (f: Face, u: number, v: number, w: number, h: number, s: number) => Px;
export interface Bone { n: string; p: number; x: number; y: number; z: number; rx: number; ry: number; rz: number }
export interface Bx { b: number; g: number; x: number; y: number; z: number; w: number; h: number; d: number; gr: number; c: Paint; tu: number; tv: number }
export const SKIN = 128;
const FI: Record<Face, number> = { u: 1, d: 2, n: 3, s: 4, w: 5, e: 6 };
const N = (s: number, a: number, b: number) => hash2(s, a, b) / 4294967295;

// ======================== 模様 ========================
export interface Fur { sp?: number; n?: number; gr?: number; dye?: boolean; a?: number; edge?: number; big?: boolean }
/** 毛・布・石など、少しざらついた面 */
export function fur(c: string | RGB, o: Fur = {}): Paint {
  const rp = ramp(c, 7, o.sp ?? 0.36), nk = o.n ?? 0.95, gr = o.gr ?? 1.2, ed = o.edge ?? 1;
  return (f, u, v, w, h, s) => {
    const q = s + FI[f] * 131; let k = 3 + ((o.big ? N(q, u >> 1, v >> 1) * 0.6 + N(q, u, v) * 0.4 : N(q, u, v)) - 0.5) * 2 * nk;
    if (f === 'u') k += 0.7; else if (f === 'd') k -= 1.3; else { k += (0.5 - (v + 0.5) / Math.max(1, h)) * gr; if (h > 2 && v === 0) k += 0.6 * ed; if (h > 2 && v === h - 1) k -= 0.8 * ed; if (w > 2 && (u === 0 || u === w - 1)) k -= 0.35 * ed; }
    const r = rp[clamp(Math.round(k), 0, 6)]; if (o.dye) { const l = 0.3 * r[0] + 0.59 * r[1] + 0.11 * r[2]; return [l, l, l, 150]; } return o.a ? [r[0], r[1], r[2], o.a] : r;
  };
}
export const dye = (sp = 0.4, base = '#e4e4e4', n = 1): Paint => fur(base, { dye: true, sp, n });
export const flat = (c: string, a = 255): Paint => { const r = hex(c); return () => [r[0], r[1], r[2], a]; };
/** 光る面 */
export const glow = (c: string, sp = 0.3, n = 1.2): Paint => fur(c, { a: 230, sp, n });
export type Art = string[] | [number, number, string[]];
export type Pal = Record<string, string | [string, number] | null>;
const PAL0: Pal = { k: '#1d1722', w: '#ffffff', g: '#3a3440' };
/** 下地の上に文字の絵を重ねる。side は左右の面(wが前向き左、eは鏡写し) */
export function on(base: Paint, a: Partial<Record<Face | 'side' | 'all', Art>>, pal: Pal = {}): Paint {
  const P: Record<string, number[]> = {}, cv = (x: string | [string, number] | null) => { if (!x) return null; const t = typeof x === 'string' ? x : x[0], r = hex(t); return [r[0], r[1], r[2], typeof x === 'string' ? 255 : x[1]]; };
  for (const k in PAL0) P[k] = cv(PAL0[k]); for (const k in pal) P[k] = cv(pal[k]);
  const get = (r: Art, u: number, v: number): string => { let ox = 0, oy = 0, rows = r as string[]; if (typeof r[0] === 'number') { ox = r[0] as number; oy = r[1] as number; rows = r[2] as string[]; } const l = rows[v - oy]; return l ? l[u - ox] : undefined; };
  return (f, u, v, w, h, s) => {
    let r = a[f], U = u; if (!r && (f === 'w' || f === 'e') && a.side) { r = a.side; if (f === 'e') U = w - 1 - u; } if (!r && f !== 'u' && f !== 'd') r = a.all;
    if (r) { const c = get(r, U, v); if (c && c !== '.' && c !== ' ') { if (c === '*') return null; const q = P[c]; if (q !== undefined) return q; } }
    return base(f, u, v, w, h, s);
  };
}
/** 横しま・縦しま・点 */
export const stripe = (a: Paint, b: Paint, t: (f: Face, u: number, v: number, w: number, h: number) => boolean): Paint => (f, u, v, w, h, s) => (t(f, u, v, w, h) ? b : a)(f, u, v, w, h, s);
export const spots = (a: Paint, b: Paint, k = 0.12, sz = 1): Paint => (f, u, v, w, h, s) => (N(s + FI[f] * 7 + 5, Math.floor(u / sz), Math.floor(v / sz)) < k ? b : a)(f, u, v, w, h, s);
export const half = (a: Paint, b: Paint, k: number): Paint => (f, u, v, w, h, s) => (f === 'd' || (f !== 'u' && v >= h * k) ? b : a)(f, u, v, w, h, s);

// ======================== 組み立て ========================
export class MB {
  bones: Bone[] = [{ n: 'root', p: -1, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }]; boxes: Bx[] = []; groups: string[] = ['base']; cur = 0; grp = 0; idx: Record<string, number> = { root: 0 };
  /** 部位をつくる(支点は絶対座標。単位は1/16マス、足もと中央が原点、前が-z) */
  part(n: string, parent: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): this { this.idx[n] = this.cur = this.bones.length; this.bones.push({ n, p: this.idx[parent], x, y, z, rx, ry, rz }); return this; }
  at(n: string): this { this.cur = this.idx[n]; return this; }
  g(n = 'base'): this { let k = this.groups.indexOf(n); if (k < 0) { k = this.groups.length; this.groups.push(n); } this.grp = k; return this; }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: Paint, gr = 0): this { this.boxes.push({ b: this.cur, g: this.grp, x, y, z, w, h, d, gr, c, tu: 0, tv: 0 }); return this; }
  /** 左右対称に2つ */
  pair(x: number, y: number, z: number, w: number, h: number, d: number, c: Paint, gr = 0): this { return this.box(x, y, z, w, h, d, c, gr).box(-x - w, y, z, w, h, d, c, gr); }
}
export interface V { vr: number; col: number; k?: string; [k: string]: any }
export interface Grp { g: string; col?: number; a?: number; glow?: number }
export interface Def { scale?: number; build: (b: MB, v: V) => void; v?: (e: any) => V; pose?: (p: Pose, e: any) => void; show?: (e: any) => Grp[]; biped?: boolean; head?: number }
export interface Model { n: string; d: Def; bones: Bone[]; idx: Record<string, number>; boxes: Bx[]; groups: string[]; count: number[]; first: number[]; verts: Float32Array; index: Uint16Array; vao?: WebGLVertexArrayObject }
export const DEFS: Record<string, Def> = {};
export const model = (n: string, d: Def) => (DEFS[n] = d);
const cache: Record<string, Model> = {};
export const overflow: string[] = [];
const V0: V = { vr: 0, col: 0 };
/** 絵の置き場所を決める(棚づめ) */
function pack(bs: Bx[], name: string) { const l = bs.map((b) => ({ b, w: 2 * (Math.ceil(b.w) + Math.ceil(b.d)), h: Math.ceil(b.h) + Math.ceil(b.d) })).sort((p, q) => q.h - p.h || q.w - p.w); const sh: { y: number; h: number; x: number }[] = []; let y = 0; for (const q of l) { let s = sh.find((k) => k.h >= q.h && k.x + q.w <= SKIN); if (!s) { s = { y, h: q.h, x: 0 }; y += q.h; sh.push(s); } q.b.tu = s.x; q.b.tv = s.y; s.x += q.w; } if (y > SKIN) overflow.push(name + ':' + y); }
export function getModel(n: string): Model {
  if (cache[n]) return cache[n]; const d = DEFS[n]; if (!d) return null; const b = new MB(); d.build(b, V0); pack(b.boxes, n);
  const order = b.boxes.map((_, i) => i).sort((p, q) => b.boxes[p].g - b.boxes[q].g || p - q), v: number[] = [], ix: number[] = [], first: number[] = b.groups.map(() => 0), count = b.groups.map(() => 0);
  for (const i of order) { const x = b.boxes[i]; if (!count[x.g]) first[x.g] = ix.length; const n0 = ix.length; emit(x, v, ix); count[x.g] += ix.length - n0; }
  return (cache[n] = { n, d, bones: b.bones, idx: b.idx, boxes: b.boxes, groups: b.groups, first, count, verts: new Float32Array(v), index: new Uint16Array(ix) });
}
function emit(b: Bx, v: number[], ix: number[]) {
  const x0 = b.x - b.gr, y0 = b.y - b.gr, z0 = b.z - b.gr, x1 = b.x + b.w + b.gr, y1 = b.y + b.h + b.gr, z1 = b.z + b.d + b.gr, W = Math.ceil(b.w), H = Math.ceil(b.h), D = Math.ceil(b.d), k = 1 / SKIN;
  const quad = (p: number[][], nx: number, ny: number, nz: number, u: number, w0: number, w: number, h: number) => { if (w === 0 || h === 0) return; const i = v.length / 9, e = 0.02, U0 = (u + e) * k, U1 = (u + w - e) * k, V0 = (w0 + e) * k, V1 = (w0 + h - e) * k; const uv = [[U0, V0], [U1, V0], [U1, V1], [U0, V1]]; p.forEach((q, j) => v.push(q[0], q[1], q[2], nx, ny, nz, b.b, uv[j][0], uv[j][1])); ix.push(i, i + 2, i + 1, i, i + 3, i + 2); };
  const u = b.tu, t = b.tv; // 点の順: 左上 右上 右下 左下(外から見て)
  quad([[x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0]], 0, 0, -1, u + D, t + D, W, H); // 前
  quad([[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]], 0, 0, 1, u + 2 * D + W, t + D, W, H); // 後
  quad([[x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0]], -1, 0, 0, u, t + D, D, H); // 左(-x)
  quad([[x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1]], 1, 0, 0, u + D + W, t + D, D, H); // 右(+x)
  quad([[x1, y1, z1], [x0, y1, z1], [x0, y1, z0], [x1, y1, z0]], 0, 1, 0, u + D, t, W, D); // 上
  quad([[x1, y0, z0], [x0, y0, z0], [x0, y0, z1], [x1, y0, z1]], 0, -1, 0, u + D + W, t, W, D); // 下
}
/** 模様を描いた128x128の絵 */
export function paintSkin(n: string, v: V): Uint8ClampedArray {
  const m = getModel(n), d = DEFS[n], b = new MB(); d.build(b, v); const t = new Pic('skin:' + n, SKIN, SKIN), sd = hashStr(n + (v.k || ''));
  b.boxes.forEach((x, i) => { const o = m.boxes[i]; if (!o) return; const W = Math.ceil(x.w), H = Math.ceil(x.h), D = Math.ceil(x.d), s = sd + i * 7919; const face = (f: Face, u: number, q: number, w: number, h: number) => { for (let y = 0; y < h; y++) for (let k = 0; k < w; k++) { const c = x.c(f, k, y, w, h, s); if (c) t.px(u + k, q + y, c as any, c.length > 3 ? c[3] : 255); } }; face('n', o.tu + D, o.tv + D, W, H); face('s', o.tu + 2 * D + W, o.tv + D, W, H); face('w', o.tu, o.tv + D, D, H); face('e', o.tu + D + W, o.tv + D, D, H); face('u', o.tu + D, o.tv, W, D); face('d', o.tu + D + W, o.tv, W, D); });
  return t.d;
}

// ======================== 動き ========================
export const MAXB = 20;
export class Pose {
  rx = new Float32Array(MAXB); ry = new Float32Array(MAXB); rz = new Float32Array(MAXB); ox = new Float32Array(MAXB); oy = new Float32Array(MAXB); oz = new Float32Array(MAXB); sx = new Float32Array(MAXB); sy = new Float32Array(MAXB); sz = new Float32Array(MAXB); m: M4[] = Array.from({ length: MAXB }, m4); out = new Float32Array(MAXB * 16); mod: Model; abs: (M4 | null)[] = new Array(MAXB).fill(null);
  t = 0; ls = 0; la = 0; hy = 0; hp = 0; sw = 0; a = 1; dead = 0;
  begin(m: Model) { this.mod = m; this.rx.fill(0); this.ry.fill(0); this.rz.fill(0); this.ox.fill(0); this.oy.fill(0); this.oz.fill(0); this.sx.fill(1); this.sy.fill(1); this.sz.fill(1); this.abs.fill(null); return this; }
  i(n: string): number { const k = this.mod.idx[n]; return k === undefined ? MAXB - 1 : k; }
  has(n: string) { return this.mod.idx[n] !== undefined; }
  r(n: string, x = 0, y = 0, z = 0) { const k = this.mod.idx[n]; if (k !== undefined) { this.rx[k] += x; this.ry[k] += y; this.rz[k] += z; } return this; }
  set(n: string, x = 0, y = 0, z = 0) { const k = this.mod.idx[n]; if (k !== undefined) { this.rx[k] = x; this.ry[k] = y; this.rz[k] = z; } return this; }
  o(n: string, x = 0, y = 0, z = 0) { const k = this.mod.idx[n]; if (k !== undefined) { this.ox[k] += x; this.oy[k] += y; this.oz[k] += z; } return this; }
  s(n: string, x: number, y = x, z = x) { const k = this.mod.idx[n]; if (k !== undefined) { this.sx[k] *= x; this.sy[k] *= y; this.sz[k] *= z; } return this; }
  hide(n: string) { return this.s(n, 0.0001); }
  /** 骨の行列を計算する。rootは世界(カメラから見た相対)の行列 */
  calc(root: M4) { const b = this.mod.bones; for (let i = 0; i < b.length; i++) { const q = b[i], m = this.m[i]; m.set(this.abs[i] || (q.p < 0 ? root : this.m[q.p])); translate(m, q.x + this.ox[i], q.y + this.oy[i], q.z + this.oz[i]); rotZ(m, q.rz + this.rz[i]); rotY(m, q.ry + this.ry[i]); rotX(m, -(q.rx + this.rx[i])); if (this.sx[i] !== 1 || this.sy[i] !== 1 || this.sz[i] !== 1) scale(m, this.sx[i], this.sy[i], this.sz[i]); translate(m, -q.x, -q.y, -q.z); this.out.set(m, i * 16); } return this; }
  /** 首を向ける(xの回転は正=前かがみ) */
  look(n = 'head', k = 1) { return this.r(n, this.hp * k, this.hy * k); }
  /** 4本足で歩く */
  walk4(k = 1, sp = 0.6662) { const c = Math.cos(this.ls * sp) * 1.3 * this.la * k, d = Math.cos(this.ls * sp + Math.PI) * 1.3 * this.la * k; return this.r('l1', c).r('l2', d).r('l3', d).r('l4', c); }
}
/** 生き物の時刻・歩き・首などを入れる */
export function poseOf(p: Pose, m: Model, e: any, a: number): Pose {
  p.begin(m); p.a = a; p.t = e.age + a; p.la = e.pla === undefined ? 0 : e.pla + (e.la - e.pla) * a; p.ls = e.ls === undefined ? 0 : e.ls - e.la * (1 - a); if (e.la > 0.02 && e.baby) p.ls *= 2; const by = e.pbody + wrapAngle(e.bodyYaw - e.pbody) * a, hy = e.phyaw + wrapAngle(e.hyaw - e.phyaw) * a; p.hy = e.pbody === undefined ? 0 : clamp(wrapAngle((e.isPlayer ? e.pyaw + wrapAngle(e.yaw - e.pyaw) * a : hy) - by), -1.4, 1.4); p.hp = -((e.ppitch || 0) + ((e.pitch || 0) - (e.ppitch || 0)) * a); let sw = (e.sw || 0) - (e.psw || 0); if (sw < 0) sw += 1; p.sw = e.swinging || e.psw ? (e.psw || 0) + sw * a : 0; return p;
}
