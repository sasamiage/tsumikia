// 16x16x16の区画を描画用の頂点に変える。ワーカーでもメインでも動く。
import {
  B, BLOCKS, EMIT, LAYER, Layer, OPACITY, OPAQUE, SHAPE, STATE_ROT, STATE_TEX, Shape, TINT, Tint, WATERY, WAVE, Wave, tex, texFrozen, texOf, POT_PLANTS, FULLCUBE,
} from '../world/blocks';
import { Box, Get, Mode, getBoxes, rotY, wireConn, doorState } from '../world/shapes';
import { hash2 } from '../core/util';

export const PAD = 18;
export const PV = PAD * PAD * PAD;
export interface MeshIn {
  blk: Uint16Array; // 18^3
  lit: Uint8Array; // 18^3
  tint: Uint32Array; // 256*3 (草,葉,水)
  cx: number;
  cy: number;
  cz: number;
  fancy: boolean;
}
export interface MeshOut {
  data: Uint32Array;
  solid: number; // 面の数
  cut: number;
  trans: number;
  vis: number; // 面から面へ見通せるか(15bit)
}

class Buf {
  a = new Uint32Array(16 * 2048);
  n = 0;
  ensure(k: number) {
    if (this.n + k > this.a.length) {
      const b = new Uint32Array(Math.max(this.a.length * 2, this.n + k));
      b.set(this.a.subarray(0, this.n));
      this.a = b;
    }
  }
}
const bufs = [new Buf(), new Buf(), new Buf()];

let blk: Uint16Array, lit: Uint8Array, tint: Uint32Array;
let cur = bufs[0];
let CX = 0, CY = 0, CZ = 0, FANCY = true;

const SX = 1, SZ = PAD, SY = PAD * PAD;
const OFF = [-SY, SY, -SZ, SZ, -SX, SX];
// 面ごとの右・上のずれ
const ROFF = [SX, SX, -SX, SX, SZ, -SZ];
const UOFF = [SZ, -SZ, SY, SY, SY, SY];
const idx = (x: number, y: number, z: number) => (y + 1) * SY + (z + 1) * SZ + x + 1;

// 頂点を1つ書く
function vert(x: number, y: number, z: number, n: number, ao: number, layer: number, wave: number, u: number, v: number, sky: number, bl: number, tintc: number, edges: number) {
  const a = cur.a, i = cur.n;
  a[i] = (((x + 16) * 16 + 0.5) | 0) | ((((y + 16) * 16 + 0.5) | 0) << 13) | (n << 26) | (ao << 29);
  a[i + 1] = (((z + 16) * 16 + 0.5) | 0) | (layer << 13) | (wave << 25);
  a[i + 2] = (u & 511) | ((v & 511) << 9) | (sky << 18) | (bl << 24);
  a[i + 3] = (tintc & 0xffffff) | (edges << 24);
  cur.n = i + 4;
}

const aoc = [3, 3, 3, 3], skc = [0, 0, 0, 0], blc = [0, 0, 0, 0];
/** 面の四隅の明るさと陰。p=セルの番号 d=面の向き out=面が外側にあるか */
function corners(p: number, d: number, out: boolean) {
  const n = out ? p + OFF[d] : p;
  const R = ROFF[d], U = UOFF[d];
  const l0 = lit[n];
  const s0 = l0 >> 4, b0 = l0 & 15;
  const oL = OPAQUE[blk[n - R]], oR = OPAQUE[blk[n + R]], oD = OPAQUE[blk[n - U]], oU = OPAQUE[blk[n + U]];
  const lL = lit[n - R], lR = lit[n + R], lD = lit[n - U], lU = lit[n + U];
  for (let k = 0; k < 4; k++) {
    // 0:左下 1:右下 2:右上 3:左上
    const right = k === 1 || k === 2, up = k >= 2;
    const o1 = right ? oR : oL, o2 = up ? oU : oD;
    const c = n + (right ? R : -R) + (up ? U : -U);
    const oc = OPAQUE[blk[c]];
    let s = s0, b = b0, cnt = 1;
    if (!o1) { const l = right ? lR : lL; s += l >> 4; b += l & 15; cnt++; }
    if (!o2) { const l = up ? lU : lD; s += l >> 4; b += l & 15; cnt++; }
    if (!oc && !(o1 && o2)) { const l = lit[c]; s += l >> 4; b += l & 15; cnt++; }
    skc[k] = cnt === 4 ? s : ((s * 4) / cnt + 0.5) | 0;
    blc[k] = cnt === 4 ? b : ((b * 4) / cnt + 0.5) | 0;
    aoc[k] = o1 && o2 ? 0 : 3 - (o1 + o2 + oc);
  }
}
/** 角の縁取り 1:左 2:右 4:上 8:下 */
function edgeFlags(p: number, d: number): number {
  const n = p + OFF[d], R = ROFF[d], U = UOFF[d];
  let e = 0;
  if (!OPAQUE[blk[p - R]] && !OPAQUE[blk[n - R]] && !same(p, p - R)) e |= 1;
  if (!OPAQUE[blk[p + R]] && !OPAQUE[blk[n + R]] && !same(p, p + R)) e |= 2;
  if (!OPAQUE[blk[p + U]] && !OPAQUE[blk[n + U]] && !same(p, p + U)) e |= 4;
  if (!OPAQUE[blk[p - U]] && !OPAQUE[blk[n - U]] && !same(p, p - U)) e |= 8;
  return e;
}
const same = (a: number, b: number) => blk[a] >> 4 === blk[b] >> 4;
const rotEdges = (e: number, r: number) => {
  // 模様を回したぶん、縁の向きもテクスチャの座標に合わせる
  if (!e || !r) return e;
  const L = e & 1, R = (e >> 1) & 1, T = (e >> 2) & 1, Bt = (e >> 3) & 1;
  if (r === 1) return T | (Bt << 1) | (R << 2) | (L << 3); // u'=v v'=1-u
  if (r === 2) return R | (L << 1) | (Bt << 2) | (T << 3);
  return Bt | (T << 1) | (L << 2) | (R << 3); // r3: u'=1-v v'=u
};

/** 面を自分の平面の上でほんの少し広げて、継ぎ目のすき間を消す */
const EPS = 0.0625;
function facePosE(d: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const ax = d > 3 ? 0 : EPS, ay = d < 2 ? 0 : EPS, az = d === 2 || d === 3 ? 0 : EPS;
  facePos(d, x0 - ax, y0 - ay, z0 - az, x1 + ax, y1 + ay, z1 + az);
}
const PX = [0, 0, 0, 0], PY = [0, 0, 0, 0], PZ = [0, 0, 0, 0], PU = [0, 0, 0, 0], PVv = [0, 0, 0, 0];
/** 箱の面の四隅の位置(0:左下 1:右下 2:右上 3:左上) と模様の座標 */
function facePos(d: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  switch (d) {
    case 0: PX[0] = x0; PX[1] = x1; PX[2] = x1; PX[3] = x0; PZ[0] = z0; PZ[1] = z0; PZ[2] = z1; PZ[3] = z1; PY[0] = PY[1] = PY[2] = PY[3] = y0; break;
    case 1: PX[0] = x0; PX[1] = x1; PX[2] = x1; PX[3] = x0; PZ[0] = z1; PZ[1] = z1; PZ[2] = z0; PZ[3] = z0; PY[0] = PY[1] = PY[2] = PY[3] = y1; break;
    case 2: PX[0] = x1; PX[1] = x0; PX[2] = x0; PX[3] = x1; PY[0] = PY[1] = y0; PY[2] = PY[3] = y1; PZ[0] = PZ[1] = PZ[2] = PZ[3] = z0; break;
    case 3: PX[0] = x0; PX[1] = x1; PX[2] = x1; PX[3] = x0; PY[0] = PY[1] = y0; PY[2] = PY[3] = y1; PZ[0] = PZ[1] = PZ[2] = PZ[3] = z1; break;
    case 4: PZ[0] = z0; PZ[1] = z1; PZ[2] = z1; PZ[3] = z0; PY[0] = PY[1] = y0; PY[2] = PY[3] = y1; PX[0] = PX[1] = PX[2] = PX[3] = x0; break;
    case 5: PZ[0] = z1; PZ[1] = z0; PZ[2] = z0; PZ[3] = z1; PY[0] = PY[1] = y0; PY[2] = PY[3] = y1; PX[0] = PX[1] = PX[2] = PX[3] = x1; break;
  }
}
function faceUV(d: number, i: number): void {
  // セル内の位置(0..16)から模様の座標
  switch (d) {
    case 0: PU[i] = PX[i]; PVv[i] = 16 - PZ[i]; break;
    case 1: PU[i] = PX[i]; PVv[i] = PZ[i]; break;
    case 2: PU[i] = 16 - PX[i]; PVv[i] = 16 - PY[i]; break;
    case 3: PU[i] = PX[i]; PVv[i] = 16 - PY[i]; break;
    case 4: PU[i] = PZ[i]; PVv[i] = 16 - PY[i]; break;
    case 5: PU[i] = 16 - PZ[i]; PVv[i] = 16 - PY[i]; break;
  }
}
function rotUV(r: number) {
  if (!r) return;
  for (let i = 0; i < 4; i++) {
    const u = PU[i], v = PVv[i];
    if (r === 1) { PU[i] = v; PVv[i] = 16 - u; }
    else if (r === 2) { PU[i] = 16 - u; PVv[i] = 16 - v; }
    else { PU[i] = 16 - v; PVv[i] = u; }
  }
}
const lerpC = (a: number[], u: number, v: number) => {
  // a: 0:左下 1:右下 2:右上 3:左上
  const b = a[0] + (a[1] - a[0]) * u, t = a[3] + (a[2] - a[3]) * u;
  return b + (t - b) * v;
};
interface BoxOpt { rot?: number; tintc?: number; wave?: number; both?: boolean; flat?: boolean; skip?: number; uv?: number[]; self?: number; noEdge?: boolean }

const DDX = [0, 0, 0, 0, -1, 1], DDZ = [0, 0, -1, 1, 0, 0];
/** 前後に向きの違う階段がない(角にならない)階段か */
const straight = (p: number, s: number) => { const f = s & 3, o = DDX[f + 2] * SX + DDZ[f + 2] * SZ, a = blk[p + o], b = blk[p - o]; return !(SHAPE[a >> 4] === Shape.STAIRS && ((a & 3) >> 1) !== f >> 1) && !(SHAPE[b >> 4] === Shape.STAIRS && ((b & 3) >> 1) !== f >> 1); };
/** 隣の同じ形とぴったりくっついて見えない側面か */
function joined(p: number, d: number): boolean {
  if (d < 2) return false;
  const s = blk[p], n = blk[p + OFF[d]], a = SHAPE[s >> 4], b = SHAPE[n >> 4];
  switch (a) {
    case Shape.SNOW: return b === a && (n & 15) >= (s & 15);
    case Shape.CARPET: return b === a;
    case Shape.PATH: case Shape.FARMLAND: return b === Shape.PATH || b === Shape.FARMLAND;
    case Shape.SLAB: return b === a && (n & 3) === (s & 3);
    case Shape.STAIRS: return n === s && d >> 1 !== ((s & 3) + 2) >> 1 && straight(p, s) && straight(p + OFF[d], n);
  }
  return false;
}
/** 向きdの面を1枚。箱はセル内の1/16単位 */
function boxFace(cx: number, cy: number, cz: number, p: number, d: number, b: Box, layer: number, o: BoxOpt) {
  const outside = (d === 0 && b[1] <= 0) || (d === 1 && b[4] >= 16) || (d === 2 && b[2] <= 0) || (d === 3 && b[5] >= 16) || (d === 4 && b[0] <= 0) || (d === 5 && b[3] >= 16);
  if (outside && (OPAQUE[blk[p + OFF[d]]] || joined(p, d))) return;
  facePos(d, b[0], b[1], b[2], b[3], b[4], b[5]);
  const tc = o.tintc ?? 0xffffff;
  cur.ensure(32);
  if (o.flat) {
    const l = Math.max(lit[p] >> 4, 0) * 4, q = Math.max(lit[p] & 15, EMIT[blk[p]]) * 4;
    for (let i = 0; i < 4; i++) { skc[i] = l; blc[i] = q; aoc[i] = 3; }
  } else corners(p, d, outside || OPACITY[blk[p]] === 15);
  const em = EMIT[blk[p]] * 4;
  let e = 0;
  if (!o.flat && !o.noEdge) {
    // 面がセルの端まで届いている辺だけ縁取る
    const R = ROFF[d], U = UOFF[d];
    const full = [PX, PY, PZ];
    void full;
    for (let i = 0; i < 4; i++) faceUV(d, i);
    const uMin = Math.min(PU[0], PU[1]), uMax = Math.max(PU[0], PU[1]), vMin = Math.min(PVv[0], PVv[3]), vMax = Math.max(PVv[0], PVv[3]);
    if (uMin <= 0 && !OPAQUE[blk[p - R]] && !same(p, p - R)) e |= 1;
    if (uMax >= 16 && !OPAQUE[blk[p + R]] && !same(p, p + R)) e |= 2;
    if (vMin <= 0 && !OPAQUE[blk[p + U]] && !same(p, p + U)) e |= 4;
    if (vMax >= 16 && !OPAQUE[blk[p - U]] && !same(p, p - U)) e |= 8;
    if (uMin > 0 || uMax < 16) e &= ~0;
  }
  // 位置から明るさを補間
  const S = [0, 0, 0, 0], L = [0, 0, 0, 0], A = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    faceUV(d, i);
    const u = PU[i] / 16, v = 1 - PVv[i] / 16;
    const cu = u < 0 ? 0 : u > 1 ? 1 : u, cv = v < 0 ? 0 : v > 1 ? 1 : v;
    S[i] = lerpC(skc, cu, cv);
    L[i] = Math.max(em, lerpC(blc, cu, cv));
    A[i] = (lerpC(aoc, cu, cv) + 0.5) | 0;
  }
  if (o.uv) {
    const q = o.uv;
    PU[0] = q[0]; PVv[0] = q[3]; PU[1] = q[2]; PVv[1] = q[3]; PU[2] = q[2]; PVv[2] = q[1]; PU[3] = q[0]; PVv[3] = q[1];
  }
  if (o.rot) { rotUV(o.rot); e = rotEdges(e, o.rot); }
  const flip = A[0] + A[2] < A[1] + A[3] ? 1 : 0;
  const wave = o.wave ?? 0;
  for (let q = 0; q < 4; q++) {
    const i = (q + flip) & 3;
    vert(cx * 16 + PX[i], cy * 16 + PY[i], cz * 16 + PZ[i], d, A[i], layer, wave, PU[i], PVv[i], S[i] | 0, L[i] | 0, tc, e);
  }
  if (o.both) {
    for (let q = 3; q >= 0; q--) {
      const i = (q + flip) & 3;
      vert(cx * 16 + PX[i], cy * 16 + PY[i], cz * 16 + PZ[i], d, A[i], layer, wave, PU[i], PVv[i], S[i] | 0, L[i] | 0, tc, 0);
    }
  }
}

/** 位置を直接指定した四角(両面)。sky/blockはセルの値 */
function quad(cx: number, cy: number, cz: number, p: number, P: number[], uv: number[], layer: number, n: number, tc: number, wave: number, two = true) {
  cur.ensure(32);
  const l = lit[p];
  const s = (l >> 4) * 4, b = Math.max(l & 15, EMIT[blk[p]]) * 4;
  for (let i = 0; i < 4; i++) vert(cx * 16 + P[i * 3], cy * 16 + P[i * 3 + 1], cz * 16 + P[i * 3 + 2], n, 3, layer, wave, uv[i * 2], uv[i * 2 + 1], s, b, tc, 0);
  if (two) for (let i = 3; i >= 0; i--) vert(cx * 16 + P[i * 3], cy * 16 + P[i * 3 + 1], cz * 16 + P[i * 3 + 2], n, 3, layer, wave, uv[i * 2], uv[i * 2 + 1], s, b, tc, 0);
}
const UVF = [0, 16, 16, 16, 16, 0, 0, 0];
function cross(cx: number, cy: number, cz: number, p: number, layer: number, tc: number, wave: number, jitter: boolean, y0 = 0, h = 16, r = 7.2) {
  let ox = 8, oz = 8;
  if (jitter) {
    const q = hash2(77, CX * 16 + cx, CZ * 16 + cz);
    ox += ((q & 15) / 15 - 0.5) * 5;
    oz += (((q >> 4) & 15) / 15 - 0.5) * 5;
  }
  const s = r * 0.7071 * 1.38;
  quad(cx, cy, cz, p, [ox - s, y0, oz - s, ox + s, y0, oz + s, ox + s, y0 + h, oz + s, ox - s, y0 + h, oz - s], UVF, layer, 6, tc, wave);
  quad(cx, cy, cz, p, [ox - s, y0, oz + s, ox + s, y0, oz - s, ox + s, y0 + h, oz - s, ox - s, y0 + h, oz + s], UVF, layer, 6, tc, wave);
}
/** 井の字に並べる(作物) */
function hash4(cx: number, cy: number, cz: number, p: number, layer: number, tc: number, wave: number, y0: number, h = 16) {
  for (const k of [4, 12]) {
    quad(cx, cy, cz, p, [0, y0, k, 16, y0, k, 16, y0 + h, k, 0, y0 + h, k], UVF, layer, 6, tc, wave);
    quad(cx, cy, cz, p, [k, y0, 16, k, y0, 0, k, y0 + h, 0, k, y0 + h, 16], UVF, layer, 6, tc, wave);
  }
}

// 回した箱(たいまつ・レバー)。中心pvを軸に、軸ax(0:x 2:z)でang回す
function rotBox(cx: number, cy: number, cz: number, p: number, b: number[], pv: number[], ax: number, ang: number, yaw: number, layers: number[], uvs: (number[] | null)[]) {
  const c = Math.cos(ang), s = Math.sin(ang), cy2 = Math.cos(yaw), sy2 = Math.sin(yaw);
  const em = Math.max(lit[p] & 15, EMIT[blk[p]]) * 4, sk = (lit[p] >> 4) * 4;
  for (let d = 0; d < 6; d++) {
    if (layers[d] < 0) continue;
    facePos(d, b[0], b[1], b[2], b[3], b[4], b[5]);
    for (let i = 0; i < 4; i++) faceUV(d, i);
    const q = uvs[d];
    if (q) { PU[0] = q[0]; PVv[0] = q[3]; PU[1] = q[2]; PVv[1] = q[3]; PU[2] = q[2]; PVv[2] = q[1]; PU[3] = q[0]; PVv[3] = q[1]; }
    cur.ensure(16);
    for (let i = 0; i < 4; i++) {
      let x = PX[i] - pv[0], y = PY[i] - pv[1], z = PZ[i] - pv[2];
      if (ax === 0) { const t = y * c - z * s; z = y * s + z * c; y = t; }
      else if (ax === 2) { const t = x * c - y * s; y = x * s + y * c; x = t; }
      x += pv[0] - 8; y += pv[1]; z += pv[2] - 8;
      const xx = x * cy2 + z * sy2, zz = -x * sy2 + z * cy2;
      vert(cx * 16 + xx + 8, cy * 16 + y, cz * 16 + zz + 8, d, 3, layers[d], 0, PU[i], PVv[i], sk, em, 0xffffff, 0);
    }
  }
}

function resolveKey(s: number, k: any): number {
  if (k[0] === '#') return texFrozen(k.slice(1));
  return texOf(BLOCKS[s >> 4], k);
}
function boxes(cx: number, cy: number, cz: number, p: number, s: number, list: Box[], o: BoxOpt = {}) {
  const so = s * 6;
  for (const b of list) {
    const k = b[6];
    const kl = k ? resolveKey(s, k) : -1;
    for (let d = 0; d < 6; d++) {
      const layer = kl >= 0 ? kl : STATE_TEX[so + d];
      o.rot = kl >= 0 ? 0 : STATE_ROT[so + d];
      if (list.length > 1 && hiddenInside(b, d, list)) continue;
      boxFace(cx, cy, cz, p, d, b, layer, o);
    }
  }
}
/** 別の箱に完全に隠れる面か */
function hiddenInside(b: Box, d: number, list: Box[]): boolean {
  for (const a of list) {
    if (a === b) continue;
    switch (d) {
      case 0: if (a[4] === b[1] && a[0] <= b[0] && a[3] >= b[3] && a[2] <= b[2] && a[5] >= b[5]) return true; break;
      case 1: if (a[1] === b[4] && a[0] <= b[0] && a[3] >= b[3] && a[2] <= b[2] && a[5] >= b[5]) return true; break;
      case 2: if (a[5] === b[2] && a[0] <= b[0] && a[3] >= b[3] && a[1] <= b[1] && a[4] >= b[4]) return true; break;
      case 3: if (a[2] === b[5] && a[0] <= b[0] && a[3] >= b[3] && a[1] <= b[1] && a[4] >= b[4]) return true; break;
      case 4: if (a[3] === b[0] && a[1] <= b[1] && a[4] >= b[4] && a[2] <= b[2] && a[5] >= b[5]) return true; break;
      case 5: if (a[0] === b[3] && a[1] <= b[1] && a[4] >= b[4] && a[2] <= b[2] && a[5] >= b[5]) return true; break;
    }
  }
  return false;
}

// ---- 液体 ----
const isWater = (s: number) => WATERY[s >> 4] === 1;
const liqKind = (s: number) => (WATERY[s >> 4] ? 1 : s >> 4 === B.lava ? 2 : 0);
export function liquidLevelHeight(s: number): number {
  const id = s >> 4;
  if (id !== B.water && id !== B.lava) return 14.2; // 水草など=満タン
  const m = s & 15;
  return m >= 8 ? 14.2 : (14.2 * (8 - m)) / 8;
}
function cornerH(p: number, kind: number, ox: number, oz: number): number {
  let t = 0, n = 0;
  for (let k = 0; k < 4; k++) {
    const q = p + (k & 1 ? ox : 0) + (k & 2 ? oz : 0);
    if (liqKind(blk[q + SY]) === kind) return 16;
    const s = blk[q];
    if (liqKind(s) === kind) {
      const h = liquidLevelHeight(s);
      if (h >= 14) { t += h * 10; n += 10; } else { t += h; n++; }
    } else if (!OPAQUE[s] && !BLOCKS[s >> 4].solid) n++;
  }
  return n ? t / n : 14.2;
}
function liquid(x: number, y: number, z: number, p: number, kind: number) {
  const water = kind === 1;
  cur = bufs[water ? Layer.TRANS : Layer.SOLID];
  const above = liqKind(blk[p + SY]) === kind;
  const col = x + z * 16;
  const tc = water ? tint[512 + col] : 0xffffff;
  const still = tex(water ? 'water' : 'lava'), flow = tex(water ? 'water_flow' : 'lava_flow');
  const wave = water ? Wave.WATER : Wave.LAVA;
  let h00 = 16, h10 = 16, h01 = 16, h11 = 16;
  if (!above) {
    h00 = cornerH(p, kind, -SX, -SZ);
    h10 = cornerH(p, kind, SX, -SZ);
    h01 = cornerH(p, kind, -SX, SZ);
    h11 = cornerH(p, kind, SX, SZ);
  }
  const l = lit[p], lu = lit[p + SY];
  const sk = Math.max(l >> 4, lu >> 4) * 4, bl = Math.max(l & 15, lu & 15, water ? 0 : 15) * 4;
  cur.ensure(16 * 12);
  const emit = (P: number[], uv: number[], layer: number, n: number, w: number, rev: boolean) => {
    for (let q = 0; q < 4; q++) {
      const i = rev ? 3 - q : q;
      vert(x * 16 + P[i * 3], y * 16 + P[i * 3 + 1], z * 16 + P[i * 3 + 2], n, 3, layer, w, uv[i * 2], uv[i * 2 + 1], sk, bl, tc, 0);
    }
  };
  if (!above && !(OPAQUE[blk[p + SY]] && Math.min(h00, h10, h01, h11) >= 16)) {
    const dx = (h00 + h01 - h10 - h11), dz = (h00 + h10 - h01 - h11);
    let layer = still, uv = [0, 16, 16, 16, 16, 0, 0, 0];
    if (Math.abs(dx) + Math.abs(dz) > 0.5) {
      layer = flow;
      const a = Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) * (Math.PI / 4);
      const c = Math.cos(a), s = Math.sin(a);
      const f = (u: number, v: number) => [((u - 8) * c + (v - 8) * s + 8 + 16) | 0, (-(u - 8) * s + (v - 8) * c + 8 + 16) | 0];
      uv = [...f(0, 16), ...f(16, 16), ...f(16, 0), ...f(0, 0)];
    }
    const P = [0, h01, 16, 16, h11, 16, 16, h10, 0, 0, h00, 0];
    emit(P, uv, layer, 1, wave, false);
    if (water) emit(P, uv, layer, 1, wave, true);
  }
  const b = blk[p - SY];
  if (!OPAQUE[b] && liqKind(b) !== kind) emit([0, 0, 0, 16, 0, 0, 16, 0, 16, 0, 0, 16], UVF, still, 0, 0, false);
  for (let d = 2; d < 6; d++) {
    const nb = blk[p + OFF[d]];
    if (OPAQUE[nb] || liqKind(nb) === kind) continue;
    if (water && (nb >> 4 === B.ice)) continue;
    let a = 0, c = 0, P: number[];
    if (d === 2) { a = h10; c = h00; P = [16, 0, 0, 0, 0, 0, 0, c, 0, 16, a, 0]; }
    else if (d === 3) { a = h01; c = h11; P = [0, 0, 16, 16, 0, 16, 16, c, 16, 0, a, 16]; }
    else if (d === 4) { a = h00; c = h01; P = [0, 0, 0, 0, 0, 16, 0, c, 16, 0, a, 0]; }
    else { a = h11; c = h10; P = [16, 0, 16, 16, 0, 0, 16, c, 0, 16, a, 16]; }
    const uv = [0, 16, 16, 16, 16, (16 - c) | 0, 0, (16 - a) | 0];
    emit(P, uv, flow, d, wave === Wave.WATER ? Wave.WATER : wave, false);
    if (water) emit(P, uv, flow, d, wave, true);
  }
}

const wireOut = [0, 0, 0, 0];
function lerpColor(a: number, b: number, t: number): number {
  const f = (s: number) => (((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t) | 0;
  return f(0) | (f(8) << 8) | (f(16) << 16);
}

function special(x: number, y: number, z: number, p: number, s: number) {
  const id = s >> 4, m = s & 15, d = BLOCKS[id], sh = SHAPE[id];
  const col = x + z * 16;
  const tk = TINT[id];
  const tc = tk === Tint.GRASS ? tint[col] : tk === Tint.FOLIAGE ? tint[256 + col] : 0xffffff;
  const wave = WAVE[id];
  const get: Get = (dx, dy, dz) => blk[p + dx + dz * SZ + dy * SY];
  if (d.water) { liquid(x, y, z, p, 1); }
  cur = bufs[LAYER[id]];
  const jit = d.group === 'nature';
  switch (sh) {
    case Shape.CROSS: {
      let layer = STATE_TEX[s * 6 + 2];
      if (id === B.firefly_vine && m & 1) layer = texFrozen('firefly_vine_lit');
      cross(x, y, z, p, layer, tc, wave, jit && id !== B.sugar_cane && id !== B.firefly_vine);
      return;
    }
    case Shape.TALL: cross(x, y, z, p, texFrozen(d.name + (m & 8 ? '_top' : '_bottom')), tc, m & 8 ? Wave.LEAF : Wave.PLANT, true); return;
    case Shape.SEAGRASS: {
      let layer = STATE_TEX[s * 6 + 2];
      if (id === B.kelp && blk[p + SY] >> 4 === B.kelp) layer = texFrozen('kelp_body');
      cross(x, y, z, p, layer, tc, wave, false);
      return;
    }
    case Shape.BERRY: cross(x, y, z, p, texFrozen(d.name + '_' + (m & 3)), tc, Wave.PLANT, true); return;
    case Shape.CROP: hash4(x, y, z, p, texFrozen(d.name + '_' + (m & 7)), 0xffffff, Wave.PLANT, -1); return;
    case Shape.RICE: hash4(x, y, z, p, texFrozen(d.name + '_' + (m & 7)), 0xffffff, Wave.PLANT, 0); return;
    case Shape.STEM: {
      const g = m & 7;
      if (m >= 8) {
        // 実がついた: その方向へつるを曲げる
        const f = m & 3;
        const q = rotY([0, 0, 8, 16, 16, 8] as Box, f);
        void q;
        cross(x, y, z, p, texFrozen(d.name + '_8'), 0xffffff, 0, false, -1);
      } else cross(x, y, z, p, texFrozen(d.name + '_' + g), 0xffffff, Wave.PLANT, false, -1);
      return;
    }
    case Shape.LADDER: {
      const f = m & 3;
      const P = [[0, 0, 15, 16, 0, 15, 16, 16, 15, 0, 16, 15], [16, 0, 1, 0, 0, 1, 0, 16, 1, 16, 16, 1], [15, 0, 16, 15, 0, 0, 15, 16, 0, 15, 16, 16], [1, 0, 0, 1, 0, 16, 1, 16, 16, 1, 16, 0]][f];
      quad(x, y, z, p, P, UVF, STATE_TEX[s * 6 + 2], [2, 3, 4, 5][f], tc, 0);
      return;
    }
    case Shape.VINE: {
      const t = STATE_TEX[s * 6 + 2];
      const w = id === B.vine ? Wave.NONE : wave;
      if (m & 1) quad(x, y, z, p, [16, 0, 0.6, 0, 0, 0.6, 0, 16, 0.6, 16, 16, 0.6], UVF, t, 3, tc, w);
      if (m & 2) quad(x, y, z, p, [0, 0, 15.4, 16, 0, 15.4, 16, 16, 15.4, 0, 16, 15.4], UVF, t, 2, tc, w);
      if (m & 4) quad(x, y, z, p, [0.6, 0, 0, 0.6, 0, 16, 0.6, 16, 16, 0.6, 16, 0], UVF, t, 5, tc, w);
      if (m & 8) quad(x, y, z, p, [15.4, 0, 16, 15.4, 0, 0, 15.4, 16, 0, 15.4, 16, 16], UVF, t, 4, tc, w);
      if (!m) quad(x, y, z, p, [0, 15.4, 16, 16, 15.4, 16, 16, 15.4, 0, 0, 15.4, 0], UVF, t, 1, tc, w);
      return;
    }
    case Shape.LILY: {
      const r = hash2(5, CX * 16 + x, CZ * 16 + z) & 3;
      const uv = [0, 16, 16, 16, 16, 0, 0, 0];
      for (let i = 0; i < r; i++) uv.unshift(uv.pop()!, uv.pop()!), uv.splice(0, 2, uv[1], uv[0]);
      quad(x, y, z, p, [0, 0.4, 16, 16, 0.4, 16, 16, 0.4, 0, 0, 0.4, 0], UVF, STATE_TEX[s * 6 + 2], 1, tc, 0);
      if (id === B.lotus) cross(x, y, z, p, STATE_TEX[s * 6 + 1], 0xffffff, 0, false, 0.4, 11, 5);
      return;
    }
    case Shape.TORCH: {
      const t = STATE_TEX[s * 6 + 2];
      const L = [t, t, t, t, t, t];
      const side = [7, 6, 9, 16], top = [7, 6, 9, 8], bot = [7, 14, 9, 16];
      const U = [bot, top, side, side, side, side];
      if (m === 0) rotBox(x, y, z, p, [7, 0, 7, 9, 10, 9], [8, 0, 8], 0, 0, 0, L, U);
      else rotBox(x, y, z, p, [7, 3.5, 15, 9, 13.5, 17], [8, 3.5, 16], 0, -0.4, [0, Math.PI, Math.PI / 2, -Math.PI / 2][m - 1], L, U);
      return;
    }
    case Shape.RAIL: {
      const k = id === B.rail ? m : m & 7;
      const on = id !== B.rail && m & 8;
      const t = k >= 6 || on ? texOf(d, 'side') : texOf(d, 'all');
      const h = 0.8, H = 16.8;
      let P: number[], uv = UVF;
      if (k === 1) { P = [0, h, 16, 16, h, 16, 16, h, 0, 0, h, 0]; uv = [16, 16, 16, 0, 0, 0, 0, 16]; }
      else if (k === 2) { P = [0, h, 16, 16, H, 16, 16, H, 0, 0, h, 0]; uv = [16, 16, 16, 0, 0, 0, 0, 16]; }
      else if (k === 3) { P = [0, H, 16, 16, h, 16, 16, h, 0, 0, H, 0]; uv = [16, 16, 16, 0, 0, 0, 0, 16]; }
      else if (k === 4) P = [0, h, 16, 16, h, 16, 16, H, 0, 0, H, 0];
      else if (k === 5) P = [0, H, 16, 16, H, 16, 16, h, 0, 0, h, 0];
      else {
        P = [0, h, 16, 16, h, 16, 16, h, 0, 0, h, 0];
        // 曲がり: 絵は南と東をつなぐ形
        if (k === 7) uv = [16, 16, 0, 16, 0, 0, 16, 0];
        else if (k === 8) uv = [16, 0, 0, 0, 0, 16, 16, 16];
        else if (k === 9) uv = [0, 0, 16, 0, 16, 16, 0, 16];
      }
      quad(x, y, z, p, P, uv, t, 1, 0xffffff, 0);
      return;
    }
    case Shape.WIRE: {
      const c = lerpColor(0x0f2f4a, 0x4cf4ff, m === 0 ? 0 : 0.35 + (m / 15) * 0.65);
      // 色は 0xBBGGRR の並び
      const mask = wireConn(get, wireOut);
      const h = 0.35;
      const dot = texFrozen('wire_dot'), line = texFrozen('wire_line');
      const l = lit[p];
      void l;
      const n = (wireOut[0] ? 1 : 0) + (wireOut[1] ? 1 : 0) + (wireOut[2] ? 1 : 0) + (wireOut[3] ? 1 : 0);
      const straight = n === 2 && ((wireOut[0] && wireOut[1]) || (wireOut[2] && wireOut[3]));
      if (!straight || mask === 0) quad(x, y, z, p, [0, h, 16, 16, h, 16, 16, h, 0, 0, h, 0], UVF, dot, 1, c, 0, false);
      if (wireOut[0]) quad(x, y, z, p, [0, h, 8, 16, h, 8, 16, h, 0, 0, h, 0], [0, 8, 16, 8, 16, 0, 0, 0], line, 1, c, 0, false);
      if (wireOut[1]) quad(x, y, z, p, [0, h, 16, 16, h, 16, 16, h, 8, 0, h, 8], [0, 16, 16, 16, 16, 8, 0, 8], line, 1, c, 0, false);
      if (wireOut[2]) quad(x, y, z, p, [0, h, 16, 8, h, 16, 8, h, 0, 0, h, 0], [16, 0, 16, 8, 0, 8, 0, 0], line, 1, c, 0, false);
      if (wireOut[3]) quad(x, y, z, p, [8, h, 16, 16, h, 16, 16, h, 0, 8, h, 0], [16, 8, 16, 16, 0, 16, 0, 8], line, 1, c, 0, false);
      if (wireOut[0] === 2) quad(x, y, z, p, [0, 0, h, 16, 0, h, 16, 16, h, 0, 16, h], UVF, line, 3, c, 0, false);
      if (wireOut[1] === 2) quad(x, y, z, p, [16, 0, 16 - h, 0, 0, 16 - h, 0, 16, 16 - h, 16, 16, 16 - h], UVF, line, 2, c, 0, false);
      if (wireOut[2] === 2) quad(x, y, z, p, [h, 0, 16, h, 0, 0, h, 16, 0, h, 16, 16], UVF, line, 5, c, 0, false);
      if (wireOut[3] === 2) quad(x, y, z, p, [16 - h, 0, 0, 16 - h, 0, 16, 16 - h, 16, 16, 16 - h, 16, 0], UVF, line, 4, c, 0, false);
      return;
    }
    case Shape.REPEATER:
    case Shape.COMPARATOR: {
      const f = m & 3;
      const b: Box = [0, 0, 0, 16, 2, 16];
      const all = texOf(d, 'all');
      const rt = [0, 2, 3, 1][f];
      for (let q = 0; q < 6; q++) if (q !== 1) boxFace(x, y, z, p, q, b, all, {});
      boxFace(x, y, z, p, 1, b, texOf(d, 'top'), { rot: rt });
      const tOn = texOf(d, 'on'), tOff = texOf(d, 'off');
      const torch = (tx: number, tz: number, on: boolean, h: number) => {
        const t = on ? tOn : tOff;
        const c = rotY([tx - 1, 2, tz - 1, tx + 1, 2 + h, tz + 1] as Box, f);
        const q = rotBoxStatic(c, t);
        for (let k = 1; k < 6; k++) boxFace(x, y, z, p, k, c, t, { flat: true, uv: q[k] });
      };
      if (sh === Shape.REPEATER) {
        const on = id === B.repeater_on;
        torch(8, 3, on, 5);
        torch(8, 6 + ((m >> 2) & 3) * 2, on, 5);
      } else {
        const on = (m & 8) !== 0;
        torch(4, 12, on, 5);
        torch(12, 12, on, 5);
        torch(8, 3, (m & 4) !== 0, 3);
      }
      return;
    }
    case Shape.LEVER: {
      const at = Math.min(5, m & 7);
      boxes(x, y, z, p, s, getBoxes(get, s, Mode.VIS));
      const t = texOf(d, 'side');
      const on = (m & 8) !== 0;
      const L = [t, t, t, t, t, t];
      const sd = [7, 6, 9, 16], U = [[7, 14, 9, 16], [7, 6, 9, 8], sd, sd, sd, sd];
      const ang = on ? 0.75 : -0.75;
      if (at === 0) rotBox(x, y, z, p, [7, 1, 7, 9, 11, 9], [8, 1, 8], 0, ang, 0, L, U);
      else if (at === 1) rotBox(x, y, z, p, [7, 15, 7, 9, 5, 9].map((v, i) => [7, 5, 7, 9, 15, 9][i]), [8, 15, 8], 0, ang, 0, L, U);
      else {
        const yaw = [0, Math.PI, Math.PI / 2, -Math.PI / 2][at - 2];
        // 北側の壁についた形を基準に、手前へ倒す
        rotBox(x, y, z, p, [7, 8, 0, 9, 18, 2], [8, 8, 1], 0, Math.PI / 2 + (on ? 0.75 : -0.75), yaw, L, U);
      }
      return;
    }
    case Shape.FIRE: {
      const t = STATE_TEX[s * 6 + 2];
      cross(x, y, z, p, t, 0xffffff, Wave.FIRE, false, 0, 18, 7.6);
      const h = 20;
      quad(x, y, z, p, [0, 0, 1, 16, 0, 1, 16, h, 3, 0, h, 3], UVF, t, 6, 0xffffff, Wave.FIRE);
      quad(x, y, z, p, [16, 0, 15, 0, 0, 15, 0, h, 13, 16, h, 13], UVF, t, 6, 0xffffff, Wave.FIRE);
      quad(x, y, z, p, [1, 0, 16, 1, 0, 0, 3, h, 0, 3, h, 16], UVF, t, 6, 0xffffff, Wave.FIRE);
      quad(x, y, z, p, [15, 0, 0, 15, 0, 16, 13, h, 16, 13, h, 0], UVF, t, 6, 0xffffff, Wave.FIRE);
      return;
    }
    case Shape.CAMPFIRE:
      boxes(x, y, z, p, s, getBoxes(get, s, Mode.VIS));
      if (m & 4) cross(x, y, z, p, texFrozen('campfire_fire'), 0xffffff, Wave.FIRE, false, 1, 16, 6.5);
      return;
    case Shape.BAMBOO: {
      boxes(x, y, z, p, s, getBoxes(get, s, Mode.VIS).map((b) => [b[0], b[1], b[2], b[3], b[4], b[5], '#bamboo_stalk'] as Box));
      const lf = (m >> 1) & 3;
      if (lf) cross(x, y, z, p, texFrozen(lf === 1 ? 'bamboo_leaf_s' : 'bamboo_leaf_l'), 0xffffff, Wave.LEAF, false, 0, 16, 8);
      return;
    }
    case Shape.BED: {
      const f = m & 3, head = (m & 8) !== 0;
      const L = getBoxes(get, s, Mode.VIS)[0];
      void L;
      const rt = [0, 2, 3, 1][f];
      const top = texOf(d, head ? 'end' : 'all'), side = texOf(d, 'side'), bot = texFrozen('bed_bottom');
      const b: Box = head ? rotY([0, 0, 0, 16, 5, 16], f) : rotY([0, 0, 0, 16, 5, 16], f);
      for (let q = 0; q < 6; q++) {
        if (q === (head ? (f + 2) ^ 1 : f + 2)) continue; // つなぎ目
        boxFace(x, y, z, p, q, b, q === 1 ? top : q === 0 ? bot : side, { rot: q === 1 ? rt : 0 });
      }
      if (head) {
        const pl = rotY([2, 5, 1.5, 14, 7.5, 6.5], f);
        const w = texFrozen('white');
        for (let q = 1; q < 6; q++) boxFace(x, y, z, p, q, pl, w, { noEdge: true });
      }
      return;
    }
    case Shape.DOOR: {
      const [f, open, right] = doorState(get, s);
      const b = getBoxes(get, s, Mode.VIS)[0];
      const t = texOf(d, m & 8 ? 'top' : 'all');
      const flipU = right !== open;
      for (let q = 0; q < 6; q++) {
        const thin = q < 2 || (b[3] - b[0] < 4 ? q === 2 || q === 3 : q === 4 || q === 5);
        if (thin) boxFace(x, y, z, p, q, b, t, { uv: q < 2 ? [0, 0, 16, 3] : [0, 0, 3, 16] });
        else {
          // 表と裏で取っ手の側をそろえる
          const front = q === f + 2 || (open && false);
          const mir = (front ? 1 : 0) ^ (flipU ? 1 : 0);
          boxFace(x, y, z, p, q, b, t, { uv: mir ? [16, 0, 0, 16] : [0, 0, 16, 16], noEdge: true });
        }
      }
      return;
    }
    case Shape.SIGN: {
      const a = (-m * Math.PI) / 8;
      const t = STATE_TEX[s * 6 + 2];
      const L = [t, t, t, t, t, t];
      rotBox(x, y, z, p, [7.3, 0, 7.3, 8.7, 8, 8.7], [8, 0, 8], 0, 0, a, L, [null, null, null, null, null, null]);
      rotBox(x, y, z, p, [0, 7.5, 7.2, 16, 15.5, 8.8], [8, 0, 8], 0, 0, a, L, [null, null, null, null, null, null]);
      return;
    }
    case Shape.NOBORI: {
      const pole = texFrozen('planks_bamboo'), cl = STATE_TEX[s * 6 + 2];
      const a = (-m * Math.PI) / 8;
      const N = [null, null, null, null, null, null];
      if (!(blk[p - SY] >> 4 === id)) rotBox(x, y, z, p, [7.4, 0, 7.4, 8.6, 16, 8.6], [8, 0, 8], 0, 0, a, [pole, pole, pole, pole, pole, pole], N);
      else rotBox(x, y, z, p, [7.4, 0, 7.4, 8.6, 16, 8.6], [8, 0, 8], 0, 0, a, [pole, pole, pole, pole, pole, pole], N);
      rotBox(x, y, z, p, [8.6, 1, 7.7, 16, 15.5, 8.3], [8, 0, 8], 0, 0, a, [cl, cl, cl, cl, cl, cl], N);
      if (!(blk[p + SY] >> 4 === id)) rotBox(x, y, z, p, [7, 15.5, 7.5, 16, 16.4, 8.5], [8, 0, 8], 0, 0, a, [pole, pole, pole, pole, pole, pole], N);
      return;
    }
    case Shape.POT: {
      boxes(x, y, z, p, s, getBoxes(get, s, Mode.VIS));
      const n = POT_PLANTS[m];
      if (n) {
        if (n === 'cactus') boxes(x, y, z, p, B.cactus << 4, [[6, 5, 6, 10, 14, 10, 'side']]);
        else {
          const pd = BLOCKS[B[n]];
          cross(x, y, z, p, texOf(pd, 'side'), pd.tint === Tint.GRASS ? tint[col] : 0xffffff, 0, false, 4, 11, 5.2);
        }
      }
      return;
    }
    case Shape.CAULDRON: {
      boxes(x, y, z, p, s, getBoxes(get, s, Mode.VIS));
      const lv = m & 3;
      if (lv) {
        const lava = (m >> 2) === 1;
        const h = 4 + lv * 3.4;
        cur = bufs[lava ? 0 : 2];
        quad(x, y, z, p, [2, h, 14, 14, h, 14, 14, h, 2, 2, h, 2], [2, 14, 14, 14, 14, 2, 2, 2], tex(lava ? 'lava' : 'water'), 1, lava ? 0xffffff : tint[512 + col], lava ? Wave.LAVA : Wave.WATER, false);
      }
      return;
    }
    case Shape.COMPOSTER: {
      boxes(x, y, z, p, s, getBoxes(get, s, Mode.VIS));
      if (m) {
        const h = 2 + Math.min(7, m) * 1.8;
        quad(x, y, z, p, [2, h, 14, 14, h, 14, 14, h, 2, 2, h, 2], [2, 14, 14, 14, 14, 2, 2, 2], texFrozen(m >= 8 ? 'moss' : 'podzol_top'), 1, 0xffffff, 0, false);
      }
      return;
    }
    case Shape.BREWING: {
      boxes(x, y, z, p, s, getBoxes(get, s, Mode.VIS), { flat: false });
      const t = texFrozen('brewing');
      for (let k = 0; k < 3; k++) if (m & (1 << k)) {
        const a = (k * Math.PI * 2) / 3 + 0.5;
        const bx = 8 + Math.cos(a) * 4.5, bz = 8 + Math.sin(a) * 4.5;
        boxes(x, y, z, p, s, [[bx - 1.5, 2, bz - 1.5, bx + 1.5, 6, bz + 1.5, '#glass_pink'], [bx - 0.7, 6, bz - 0.7, bx + 0.7, 8, bz + 0.7, '#white']]);
      }
      void t;
      return;
    }
    case Shape.CLUSTER: {
      const at = Math.min(5, m & 7);
      const t = STATE_TEX[s * 6 + 2];
      const c = [[[1, 1], [15, 15]], [[1, 15], [15, 1]]];
      for (const [a, b] of c) {
        // at=支えの向き。そこから反対へ伸びる
        const mk = (u: number, w: number, h: number): number[] => (at === 0 ? [u, h, w] : at === 1 ? [u, 16 - h, w] : at === 2 ? [u, w, h] : at === 3 ? [u, w, 16 - h] : at === 4 ? [h, u, w] : [16 - h, u, w]);
        quad(x, y, z, p, [...mk(a[0], a[1], 0), ...mk(b[0], b[1], 0), ...mk(b[0], b[1], 16), ...mk(a[0], a[1], 16)], UVF, t, 6, 0xffffff, 0);
      }
      return;
    }
    case Shape.DRIPSTONE: {
      const t = texFrozen(['dripstone_tip', 'dripstone_mid', 'dripstone_mid', 'dripstone_base'][m >> 1]);
      const up = m & 1;
      const uv = up ? UVF : [0, 0, 16, 0, 16, 16, 0, 16];
      quad(x, y, z, p, [2, 0, 2, 14, 0, 14, 14, 16, 14, 2, 16, 2], uv, t, 6, 0xffffff, 0);
      quad(x, y, z, p, [2, 0, 14, 14, 0, 2, 14, 16, 2, 2, 16, 14], uv, t, 6, 0xffffff, 0);
      return;
    }
    case Shape.CANDLE: {
      const L = getBoxes(get, s, Mode.VIS);
      boxes(x, y, z, p, s, L, { noEdge: true });
      if (m & 4) for (const b of L) quad(x, y, z, p, [(b[0] + b[3]) / 2 - 1.5, b[4], (b[2] + b[5]) / 2, (b[0] + b[3]) / 2 + 1.5, b[4], (b[2] + b[5]) / 2, (b[0] + b[3]) / 2 + 1.5, b[4] + 4, (b[2] + b[5]) / 2, (b[0] + b[3]) / 2 - 1.5, b[4] + 4, (b[2] + b[5]) / 2], UVF, texFrozen('campfire_fire'), 6, 0xffffff, Wave.FIRE);
      return;
    }
    case Shape.STAR_GATE:
    case Shape.PORTAL: {
      const b = getBoxes(get, s, Mode.VIS)[0];
      const t = STATE_TEX[s * 6 + 2];
      for (let q = 0; q < 6; q++) {
        const nb = blk[p + OFF[q]];
        if (nb >> 4 === id) continue;
        if (sh === Shape.PORTAL && (m & 1 ? q === 2 || q === 3 : q === 4 || q === 5)) continue;
        boxFace(x, y, z, p, q, b, t, { wave: Wave.PORTAL, flat: true });
      }
      return;
    }
    case Shape.MOVING: return;
    case Shape.LECTERN: {
      boxes(x, y, z, p, s, getBoxes(get, s, Mode.VIS));
      return;
    }
    case Shape.SLAB:
    case Shape.STAIRS:
    default: {
      const L = getBoxes(get, s, Mode.VIS);
      const o: BoxOpt = { tintc: tc, wave: sh === Shape.PANE || sh === Shape.HEAD ? 0 : wave };
      if (sh === Shape.PANE) o.noEdge = true;
      if (sh === Shape.PISTON && m & 8) {
        const dir = Math.min(5, m & 7), so = s * 6;
        const b = L[0];
        for (let q = 0; q < 6; q++) boxFace(x, y, z, p, q, b, q === dir ? texOf(d, 'inner') : STATE_TEX[so + q], { rot: STATE_ROT[so + q] });
        return;
      }
      if (sh === Shape.PISTON_HEAD) {
        const dir = Math.min(5, m & 7);
        for (let q = 0; q < 6; q++) boxFace(x, y, z, p, q, L[0], q === dir ? texOf(d, m & 8 ? 'sticky' : 'front') : q === (dir ^ 1) ? texOf(d, 'back') : texOf(d, 'side'), {});
        boxes(x, y, z, p, s, [L[1]], { noEdge: true });
        return;
      }
      boxes(x, y, z, p, s, L, o);
      if (sh === Shape.HEAD) {
        const f = m & 3;
        void f;
      }
      return;
    }
  }
}
function rotBoxStatic(b: Box, _t: number): (number[] | undefined)[] {
  const h = b[4] - b[1];
  const sd = [7, 6, 9, 6 + h];
  return [undefined, [7, 6, 9, 8], sd, sd, sd, sd];
}

// 面の結合で使うマスク
const mKey = new Int32Array(256), mTint = new Int32Array(256), mLit = new Int32Array(256);
const visStack = new Int16Array(4096), visMark = new Uint8Array(4096);

/** 区画の中を空気が通り抜けられる面の組み合わせ */
function visibility(): number {
  visMark.fill(0);
  let res = 0;
  let opaqueN = 0;
  for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) {
    let p = idx(0, y, z);
    for (let x = 0; x < 16; x++, p++) if (OPAQUE[blk[p]]) { visMark[(y << 8) | (z << 4) | x] = 1; opaqueN++; }
  }
  if (opaqueN < 256) return 0x7fff;
  if (opaqueN === 4096) return 0;
  for (let i = 0; i < 4096; i++) {
    if (visMark[i]) continue;
    const x0 = i & 15, z0 = (i >> 4) & 15, y0 = i >> 8;
    if (x0 !== 0 && x0 !== 15 && y0 !== 0 && y0 !== 15 && z0 !== 0 && z0 !== 15) continue;
    let faces = 0, n = 0;
    visStack[n++] = i;
    visMark[i] = 1;
    while (n) {
      const c = visStack[--n];
      const x = c & 15, z = (c >> 4) & 15, y = c >> 8;
      if (y === 0) faces |= 1; else if (!visMark[c - 256]) { visMark[c - 256] = 1; visStack[n++] = c - 256; }
      if (y === 15) faces |= 2; else if (!visMark[c + 256]) { visMark[c + 256] = 1; visStack[n++] = c + 256; }
      if (z === 0) faces |= 4; else if (!visMark[c - 16]) { visMark[c - 16] = 1; visStack[n++] = c - 16; }
      if (z === 15) faces |= 8; else if (!visMark[c + 16]) { visMark[c + 16] = 1; visStack[n++] = c + 16; }
      if (x === 0) faces |= 16; else if (!visMark[c - 1]) { visMark[c - 1] = 1; visStack[n++] = c - 1; }
      if (x === 15) faces |= 32; else if (!visMark[c + 1]) { visMark[c + 1] = 1; visStack[n++] = c + 1; }
    }
    let k = 0;
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++, k++) if (faces & (1 << a) && faces & (1 << b)) res |= 1 << k;
    if (res === 0x7fff) return res;
  }
  return res;
}
const PAIR: number[][] = [];
{
  let k = 0;
  for (let a = 0; a < 6; a++) PAIR.push([0, 0, 0, 0, 0, 0]);
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++, k++) PAIR[a][b] = PAIR[b][a] = 1 << k;
}
export const canSee = (vis: number, a: number, b: number) => a === b || (vis & PAIR[a][b]) !== 0;

export function buildMesh(inp: MeshIn): MeshOut {
  blk = inp.blk; lit = inp.lit; tint = inp.tint;
  CX = inp.cx; CY = inp.cy; CZ = inp.cz; FANCY = inp.fancy;
  void CY;
  for (const b of bufs) b.n = 0;
  // 特別な形
  for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) {
    let p = idx(0, y, z);
    for (let x = 0; x < 16; x++, p++) {
      const s = blk[p];
      if (!s) continue;
      const sh = SHAPE[s >> 4];
      if (sh === Shape.CUBE || OPAQUE[s]) continue;
      if (sh === Shape.LIQUID) liquid(x, y, z, p, s >> 4 === B.water ? 1 : 2);
      else special(x, y, z, p, s);
    }
  }
  // 立方体
  const grassId = B.grass;
  const sideOv = texFrozen('grass_side_overlay');
  for (let d = 0; d < 6; d++) {
    const off = OFF[d];
    for (let sl = 0; sl < 16; sl++) {
      let any = false;
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
        // i=右方向 j=下方向 (面を正面から見て)
        let x = 0, y = 0, z = 0;
        switch (d) {
          case 0: x = i; y = sl; z = 15 - j; break;
          case 1: x = i; y = sl; z = j; break;
          case 2: x = 15 - i; y = 15 - j; z = sl; break;
          case 3: x = i; y = 15 - j; z = sl; break;
          case 4: z = i; y = 15 - j; x = sl; break;
          case 5: z = 15 - i; y = 15 - j; x = sl; break;
        }
        const p = idx(x, y, z), q = j * 16 + i;
        const s = blk[p];
        mKey[q] = -1;
        if (!s) continue;
        const id = s >> 4;
        if (SHAPE[id] !== Shape.CUBE && !OPAQUE[s]) continue;
        const nb = blk[p + off];
        if (OPAQUE[nb]) continue;
        if (!OPAQUE[s]) {
          const nid = nb >> 4;
          if (nid === id && (LAYER[id] === Layer.TRANS || !FANCY || id === B.glass || id === B.spawner)) continue;
          if (LAYER[id] === Layer.TRANS && LAYER[nid] === Layer.TRANS && FULLCUBE[nb] && nid === id) continue;
        }
        corners(p, d, true);
        const uni = aoc[0] === aoc[1] && aoc[0] === aoc[2] && aoc[0] === aoc[3] && skc[0] === skc[1] && skc[0] === skc[2] && skc[0] === skc[3] && blc[0] === blc[1] && blc[0] === blc[2] && blc[0] === blc[3];
        const so = s * 6 + d;
        const layer = STATE_TEX[so], rot = STATE_ROT[so];
        let e = edgeFlags(p, d);
        if (!OPAQUE[s]) e = 0;
        const L = LAYER[id];
        let tc = 0xffffff;
        const tk = TINT[id];
        const col = x + z * 16;
        if (tk === Tint.FOLIAGE) tc = tint[256 + col];
        else if (tk === Tint.GRASS && d === 1) tc = tint[col];
        const snowy = id === grassId && d > 1 && (blk[p + SY] >> 4 === B.snow || blk[p + SY] >> 4 === B.snow_block);
        const lay = snowy ? texFrozen('snow_side') : layer;
        const em = EMIT[s] * 4;
        if (uni) {
          const bl = blc[0] > em ? blc[0] : em;
          mKey[q] = lay | (WAVE[id] << 12) | (rot << 15) | (e << 17) | (L << 21) | ((id === grassId && d > 1 && !snowy ? 1 : 0) << 23);
          mTint[q] = id === grassId && d > 1 ? tint[col] : tc;
          mLit[q] = aoc[0] | (skc[0] << 2) | (bl << 8);
          any = true;
        } else {
          cur = bufs[L];
          (L === Layer.SOLID ? facePosE : facePos)(d, x * 16, y * 16, z * 16, x * 16 + 16, y * 16 + 16, z * 16 + 16);
          PU[0] = 0; PVv[0] = 16; PU[1] = 16; PVv[1] = 16; PU[2] = 16; PVv[2] = 0; PU[3] = 0; PVv[3] = 0;
          if (rot) { rotUV(rot); e = rotEdges(e, rot); }
          const flip = aoc[0] + aoc[2] < aoc[1] + aoc[3] || (aoc[0] + aoc[2] === aoc[1] + aoc[3] && skc[0] + skc[2] + blc[0] + blc[2] < skc[1] + skc[3] + blc[1] + blc[3]) ? 1 : 0;
          cur.ensure(16);
          for (let k = 0; k < 4; k++) {
            const c = (k + flip) & 3;
            vert(PX[c], PY[c], PZ[c], d, aoc[c], lay, WAVE[id], PU[c], PVv[c], skc[c], Math.max(em, blc[c]), tc, e);
          }
          if (id === grassId && d > 1 && !snowy) {
            cur = bufs[Layer.CUTOUT];
            cur.ensure(16);
            const g = tint[col];
            for (let k = 0; k < 4; k++) {
              const c = (k + flip) & 3;
              vert(PX[c], PY[c], PZ[c], d, aoc[c], sideOv, 0, PU[c], PVv[c], skc[c], blc[c], g, e);
            }
          }
        }
      }
      if (!any) continue;
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; ) {
        const q = j * 16 + i;
        const k = mKey[q];
        if (k < 0) { i++; continue; }
        const t = mTint[q], l = mLit[q];
        const wv = (k >> 12) & 7;
        let w = 1, h = 1;
        if (wv !== Wave.LEAF) {
          while (i + w < 16 && mKey[q + w] === k && mTint[q + w] === t && mLit[q + w] === l) w++;
          outer: while (j + h < 16) {
            const r = q + h * 16;
            for (let a = 0; a < w; a++) if (mKey[r + a] !== k || mTint[r + a] !== t || mLit[r + a] !== l) break outer;
            h++;
          }
        }
        for (let a = 0; a < h; a++) for (let b = 0; b < w; b++) mKey[q + a * 16 + b] = -1;
        // 位置
        let x0 = 0, y0 = 0, z0 = 0, x1 = 0, y1 = 0, z1 = 0;
        switch (d) {
          case 0: x0 = i; x1 = i + w; z1 = 16 - j; z0 = z1 - h; y0 = sl; y1 = sl + 1; break;
          case 1: x0 = i; x1 = i + w; z0 = j; z1 = j + h; y0 = sl; y1 = sl + 1; break;
          case 2: x1 = 16 - i; x0 = x1 - w; y1 = 16 - j; y0 = y1 - h; z0 = sl; z1 = sl + 1; break;
          case 3: x0 = i; x1 = i + w; y1 = 16 - j; y0 = y1 - h; z0 = sl; z1 = sl + 1; break;
          case 4: z0 = i; z1 = i + w; y1 = 16 - j; y0 = y1 - h; x0 = sl; x1 = sl + 1; break;
          case 5: z1 = 16 - i; z0 = z1 - w; y1 = 16 - j; y0 = y1 - h; x0 = sl; x1 = sl + 1; break;
        }
        (((k >> 21) & 3) === Layer.SOLID ? facePosE : facePos)(d, x0 * 16, y0 * 16, z0 * 16, x1 * 16, y1 * 16, z1 * 16);
        const W = w * 16, H = h * 16;
        const rot = (k >> 15) & 3;
        let e = (k >> 17) & 15;
        const setUV = () => {
          PU[0] = 0; PVv[0] = H; PU[1] = W; PVv[1] = H; PU[2] = W; PVv[2] = 0; PU[3] = 0; PVv[3] = 0;
          if (rot) for (let c = 0; c < 4; c++) {
            const u = PU[c], v = PVv[c];
            if (rot === 1) { PU[c] = v; PVv[c] = W - u; } else if (rot === 2) { PU[c] = W - u; PVv[c] = H - v; } else { PU[c] = H - v; PVv[c] = u; }
          }
        };
        setUV();
        if (rot) e = rotEdges(e, rot);
        const ov = (k >> 23) & 1;
        cur = bufs[(k >> 21) & 3];
        cur.ensure(16);
        const ao = l & 3, sk = (l >> 2) & 63, bl = (l >> 8) & 63;
        for (let c = 0; c < 4; c++) vert(PX[c], PY[c], PZ[c], d, ao, k & 4095, wv, PU[c], PVv[c], sk, bl, ov ? 0xffffff : t, e);
        if (ov) {
          cur = bufs[Layer.CUTOUT];
          cur.ensure(16);
          for (let c = 0; c < 4; c++) vert(PX[c], PY[c], PZ[c], d, ao, sideOv, 0, PU[c], PVv[c], sk, bl, t, e);
        }
        i += w;
      }
    }
  }
  const total = bufs[0].n + bufs[1].n + bufs[2].n;
  const data = new Uint32Array(total);
  data.set(bufs[0].a.subarray(0, bufs[0].n), 0);
  data.set(bufs[1].a.subarray(0, bufs[1].n), bufs[0].n);
  data.set(bufs[2].a.subarray(0, bufs[2].n), bufs[0].n + bufs[1].n);
  return { data, solid: bufs[0].n >> 4, cut: bufs[1].n >> 4, trans: bufs[2].n >> 4, vis: visibility() };
}
export { isWater };
