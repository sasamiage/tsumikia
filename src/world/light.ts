// 光の計算。空の光とブロックの光を 1バイト(空<<4|ブロック) で持つ
import { EMIT, OPACITY } from './blocks';
import type { Chunk } from './chunk';

/** チャンク1個だけで完結する最初の光(ワーカーで実行) */
export function initLight(b: Uint16Array, L: Uint8Array, top: Uint8Array, hasSky: boolean) {
  L.fill(0);
  const q = new Int32Array(1 << 18), M = (1 << 18) - 1;
  let h = 0, t = 0;
  let maxY = 255;
  for (; maxY > 0; maxY--) { let any = false; const o = maxY << 8; for (let i = 0; i < 256; i++) if (b[o + i]) { any = true; break; } if (any) break; }
  if (hasSky) {
    const start = Math.min(255, maxY + 1);
    if (start < 255) L.fill(0xf0, (start + 1) << 8);
    for (let c = 0; c < 256; c++) {
      let v = 15, y = start, tp = 0;
      for (; y >= 0; y--) {
        const i = (y << 8) | c, op = OPACITY[b[i]];
        if (op) { if (!tp) tp = y + 1; v -= op; if (v <= 0) break; }
        L[i] = v << 4;
        if (v < 15 && v > 1) q[t++ & M] = i;
      }
      top[c] = Math.min(255, tp);
    }
    // 高さの違う隣との境目から広げる
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const c = (z << 4) | x, a = top[c];
      let m = a;
      if (x > 0) m = Math.max(m, top[c - 1]); if (x < 15) m = Math.max(m, top[c + 1]); if (z > 0) m = Math.max(m, top[c - 16]); if (z < 15) m = Math.max(m, top[c + 16]);
      for (let y = a; y <= m && y < 256; y++) q[t++ & M] = (y << 8) | c;
    }
    while (h < t) {
      const i = q[h++ & M], v = L[i] >> 4;
      if (v < 2) continue;
      const x = i & 15, z = (i >> 4) & 15;
      const go = (j: number, down: boolean) => { const op = OPACITY[b[j]]; if (op >= 15) return; const nv = down && v === 15 && op === 0 ? 15 : v - (op > 1 ? op : 1); if (nv > L[j] >> 4) { L[j] = (L[j] & 15) | (nv << 4); q[t++ & M] = j; } };
      if (x > 0) go(i - 1, false); if (x < 15) go(i + 1, false); if (z > 0) go(i - 16, false); if (z < 15) go(i + 16, false);
      if (i >= 256) go(i - 256, true); if (i < 65280) go(i + 256, false);
    }
  } else for (let c = 0; c < 256; c++) { let y = 255; while (y > 0 && !OPACITY[b[(y << 8) | c]]) y--; top[c] = Math.min(255, y + 1); }
  h = t = 0;
  const end = (maxY + 1) << 8;
  for (let i = 0; i < end; i++) { const e = EMIT[b[i]]; if (e) { L[i] = (L[i] & 0xf0) | e; if (e > 1) q[t++ & M] = i; } }
  while (h < t) {
    const i = q[h++ & M], v = L[i] & 15;
    if (v < 2) continue;
    const x = i & 15, z = (i >> 4) & 15;
    const go = (j: number) => { const op = OPACITY[b[j]]; if (op >= 15) return; const nv = v - (op > 1 ? op : 1); if (nv > (L[j] & 15)) { L[j] = (L[j] & 0xf0) | nv; q[t++ & M] = j; } };
    if (x > 0) go(i - 1); if (x < 15) go(i + 1); if (z > 0) go(i - 16); if (z < 15) go(i + 16);
    if (i >= 256) go(i - 256); if (i < 65280) go(i + 256);
  }
}

// ---- 世界の中での更新(チャンクをまたぐ) ----
let ac: Chunk[] = [], ai: number[] = [], rc: Chunk[] = [], ri: number[] = [], rv: number[] = [];

/** 変わったマスのまわりの区画を描き直しにする */
export function markCell(c: Chunk, i: number, urgent = false) {
  const x = i & 15, z = (i >> 4) & 15, y = i >> 8, ys = y & 15;
  let m = 1 << (y >> 4);
  if (ys === 0 && y > 0) m |= m >> 1; else if (ys === 15 && y < 255) m |= m << 1;
  const nb = c.nb;
  const f = (k: Chunk) => { if (k) { k.dirty |= m; if (urgent) k.urgent |= m; } };
  f(c);
  if (x === 0) { f(nb[4]); if (nb[4]) { if (z === 0) f(nb[4].nb[2]); else if (z === 15) f(nb[4].nb[3]); } }
  else if (x === 15) { f(nb[5]); if (nb[5]) { if (z === 0) f(nb[5].nb[2]); else if (z === 15) f(nb[5].nb[3]); } }
  if (z === 0) f(nb[2]); else if (z === 15) f(nb[3]);
}

function step(c: Chunk, i: number, d: number): number {
  // 次のマスの添字。チャンクを出るときは NC に隣を入れる。-1なら無し
  NC = c;
  switch (d) {
    case 0: return i >= 256 ? i - 256 : -1;
    case 1: return i < 65280 ? i + 256 : -1;
    case 2: if (i & 0xf0) return i - 16; NC = c.nb[2]; return NC && NC.light ? i + 240 : -1;
    case 3: if ((i & 0xf0) !== 0xf0) return i + 16; NC = c.nb[3]; return NC && NC.light ? i - 240 : -1;
    case 4: if (i & 15) return i - 1; NC = c.nb[4]; return NC && NC.light ? i + 15 : -1;
    default: if ((i & 15) !== 15) return i + 1; NC = c.nb[5]; return NC && NC.light ? i - 15 : -1;
  }
}
let NC: Chunk = null;

function runAdd(sky: boolean, mark: boolean) {
  for (let h = 0; h < ai.length; h++) {
    const c = ac[h], i = ai[h], v = sky ? c.light[i] >> 4 : c.light[i] & 15;
    if (v < 2) continue;
    for (let d = 0; d < 6; d++) {
      const j = step(c, i, d);
      if (j < 0) continue;
      const n = NC, op = OPACITY[n.blocks[j]];
      if (op >= 15) continue;
      const nv = sky && d === 0 && v === 15 && op === 0 ? 15 : v - (op > 1 ? op : 1);
      const l = n.light[j];
      if (sky) { if (nv <= l >> 4) continue; n.light[j] = (l & 15) | (nv << 4); }
      else { if (nv <= (l & 15)) continue; n.light[j] = (l & 0xf0) | nv; }
      if (mark) markCell(n, j);
      ac.push(n); ai.push(j);
    }
  }
  ac = []; ai = [];
}
function runRemove(sky: boolean) {
  for (let h = 0; h < ri.length; h++) {
    const c = rc[h], i = ri[h], v = rv[h];
    for (let d = 0; d < 6; d++) {
      const j = step(c, i, d);
      if (j < 0) continue;
      const n = NC, l = n.light[j], nv = sky ? l >> 4 : l & 15;
      if (!nv) continue;
      if (nv < v || (sky && d === 0 && v === 15 && nv === 15)) {
        n.light[j] = sky ? l & 15 : l & 0xf0;
        markCell(n, j);
        rc.push(n); ri.push(j); rv.push(nv);
        if (!sky) { const e = EMIT[n.blocks[j]]; if (e) { n.light[j] = (n.light[j] & 0xf0) | e; ac.push(n); ai.push(j); } }
      } else { ac.push(n); ai.push(j); }
    }
  }
  rc = []; ri = []; rv = [];
}
/** ブロックが変わったときの光の直し */
export function relight(c: Chunk, i: number, oldS: number, newS: number, hasSky: boolean) {
  const oo = OPACITY[oldS], no = OPACITY[newS], oe = EMIT[oldS], ne = EMIT[newS];
  // 高さの表
  const ci = i & 255, y = i >> 8, tp = c.top[ci];
  if (no && y + 1 > tp) c.top[ci] = Math.min(255, y + 1);
  else if (!no && y + 1 === tp) { let k = y; while (k > 0 && !OPACITY[c.blocks[((k - 1) << 8) | ci]]) k--; c.top[ci] = k; }
  if (oo === no && oe === ne) return;
  for (let s = 0; s < 2; s++) {
    const sky = s === 0;
    if (sky && (!hasSky || oo === no)) continue;
    const l = c.light[i], v = sky ? l >> 4 : l & 15;
    if (v) { c.light[i] = sky ? l & 15 : l & 0xf0; markCell(c, i); rc.push(c); ri.push(i); rv.push(v); runRemove(sky); }
    if (!sky && ne) { c.light[i] = (c.light[i] & 0xf0) | ne; markCell(c, i); ac.push(c); ai.push(i); }
    if (sky && y === 255 && no < 15) { c.light[i] = (c.light[i] & 15) | ((15 - no) << 4); ac.push(c); ai.push(i); }
    if (no < 15) for (let d = 0; d < 6; d++) { const j = step(c, i, d); if (j >= 0) { ac.push(NC); ai.push(j); } }
    runAdd(sky, true);
  }
}
/** 読みこんだチャンクと隣の境目の光をつなぐ */
export function stitch(c: Chunk) {
  for (let s = 0; s < 2; s++) {
    const sky = s === 0;
    for (let d = 2; d < 6; d++) {
      const n = c.nb[d];
      if (!n || !n.light) continue;
      const La = c.light, Lb = n.light, a0 = d === 2 ? 0 : d === 3 ? 240 : d === 4 ? 0 : 15, b0 = d === 2 ? 240 : d === 3 ? 0 : d === 4 ? 15 : 0, st = d < 4 ? 1 : 16;
      for (let y = 0; y < 256; y++) for (let k = 0; k < 16; k++) {
        const i = (y << 8) | (a0 + k * st), j = (y << 8) | (b0 + k * st);
        const va = sky ? La[i] >> 4 : La[i] & 15, vb = sky ? Lb[j] >> 4 : Lb[j] & 15;
        if (va > vb + 1) { if (OPACITY[n.blocks[j]] < 15) { ac.push(c); ai.push(i); } } else if (vb > va + 1) { if (OPACITY[c.blocks[i]] < 15) { ac.push(n); ai.push(j); } }
      }
    }
    runAdd(sky, true);
  }
}
