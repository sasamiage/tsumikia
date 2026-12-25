// ブロックの形。表示・当たり判定・選択枠で共通に使う。座標は1/16ブロック単位
import { BLOCKS, SHAPE, Shape, FULLCUBE, OPAQUE, B, SOLID } from './blocks';
import { DX, DY, DZ } from '../core/util';

export type Get = (dx: number, dy: number, dz: number) => number;
export type Box = [number, number, number, number, number, number, any?];
export const enum Mode { VIS, COL, SEL }

const FULL: Box = [0, 0, 0, 16, 16, 16];
/** 北向きの箱を向きfに回す */
export function rotY(b: Box, f: number): Box {
  switch (f) {
    case 1: return [16 - b[3], b[1], 16 - b[5], 16 - b[0], b[4], 16 - b[2], b[6]];
    case 2: return [b[2], b[1], 16 - b[3], b[5], b[4], 16 - b[0], b[6]];
    case 3: return [16 - b[5], b[1], b[0], 16 - b[2], b[4], b[3], b[6]];
  }
  return b;
}
/** 上向きの箱を向きdに回す */
export function rotDir(b: Box, d: number): Box {
  switch (d) {
    case 0: return [b[0], 16 - b[4], 16 - b[5], b[3], 16 - b[1], 16 - b[2], b[6]];
    case 2: return [b[0], b[2], 16 - b[4], b[3], b[5], 16 - b[1], b[6]];
    case 3: return [b[0], 16 - b[5], b[1], b[3], 16 - b[2], b[4], b[6]];
    case 4: return [16 - b[4], b[0], b[2], 16 - b[1], b[3], b[5], b[6]];
    case 5: return [b[1], 16 - b[3], b[2], b[4], 16 - b[0], b[5], b[6]];
  }
  return b;
}

const isLeavesOrGourd = (id: number) => {
  const d = BLOCKS[id];
  return d.family === 'leaves' || id === B.melon || id === B.pumpkin || id === B.carved_pumpkin || id === B.pumpkin_lantern;
};
/** 柵・塀・板が、その方向のブロックとつながるか */
export function connects(self: number, other: number, dir: number): boolean {
  const oid = other >> 4;
  if (!oid) return false;
  const sh = SHAPE[self >> 4], os = SHAPE[oid];
  if (FULLCUBE[other]) return !isLeavesOrGourd(oid);
  if (os === Shape.GATE) {
    if (sh === Shape.PANE) return false;
    const gf = other & 3; // 0,1=南北向き → 東西につながる
    return gf < 2 ? dir >= 4 : dir < 4;
  }
  if (sh === Shape.FENCE) return os === Shape.FENCE && (BLOCKS[self >> 4].mat === BLOCKS[oid].mat || true);
  if (sh === Shape.WALL) return os === Shape.WALL || os === Shape.PANE;
  if (sh === Shape.PANE) return os === Shape.PANE || os === Shape.WALL;
  return false;
}
export function connMask(get: Get, self: number): number {
  let m = 0;
  for (let d = 2; d < 6; d++) if (connects(self, get(DX[d], 0, DZ[d]), d)) m |= 1 << (d - 2);
  return m;
}

/** 階段の角の形 0:まっすぐ 1:外左 2:外右 3:内左 4:内右 */
export function stairShape(get: Get, s: number): number {
  const f = s & 3, up = s & 4, d = f + 2;
  const L = [2, 3, 1, 0][f]; // fから見て左の向き(北→西, 南→東, 西→南, 東→北)
  const fr = get(DX[d], 0, DZ[d]);
  if (SHAPE[fr >> 4] === Shape.STAIRS && (fr & 4) === up) {
    const g = fr & 3;
    if (g >> 1 !== f >> 1) {
      // 隣が同じ向きの階段なら角にしない
      const chk = get(-DX[g + 2], 0, -DZ[g + 2]);
      if (!(SHAPE[chk >> 4] === Shape.STAIRS && (chk & 7) === (s & 7))) return g === L ? 1 : 2;
    }
  }
  const bk = get(-DX[d], 0, -DZ[d]);
  if (SHAPE[bk >> 4] === Shape.STAIRS && (bk & 4) === up) {
    const g = bk & 3;
    if (g >> 1 !== f >> 1) {
      const chk = get(DX[g + 2], 0, DZ[g + 2]);
      if (!(SHAPE[chk >> 4] === Shape.STAIRS && (chk & 7) === (s & 7))) return g === L ? 3 : 4;
    }
  }
  return 0;
}

/** 戸の下半分・上半分の状態から [向き,開き,右づり] を求める */
export function doorState(get: Get, s: number): [number, boolean, boolean] {
  const upper = s & 8;
  const lo = upper ? get(0, -1, 0) : s;
  const hi = upper ? s : get(0, 1, 0);
  return [lo & 3, (lo & 4) !== 0, (hi & 1) !== 0];
}
function doorBox(f: number, open: boolean, right: boolean): Box {
  // f: 戸を閉めたとき板がある面の反対(=プレイヤーの向き)。板は手前の面
  let face = f; // 0..3
  if (open) {
    const cw = [3, 2, 0, 1][f], ccw = [2, 3, 1, 0][f];
    face = right ? ccw : cw;
  }
  // face方向と反対側の面に板を置く
  switch (face) {
    case 0: return [0, 0, 13, 16, 16, 16];
    case 1: return [0, 0, 0, 16, 16, 3];
    case 2: return [13, 0, 0, 16, 16, 16];
    default: return [0, 0, 0, 3, 16, 16];
  }
}

const AXB = (b: Box, ax: number): Box => (ax === 0 ? b : ax === 1 ? [b[1], b[0], b[2], b[4], b[3], b[5], b[6]] : [b[0], b[2], b[1], b[3], b[5], b[4], b[6]]);

const cache = new Map<number, Box[]>();
/** 周りを見なくても決まる形 */
function staticBoxes(s: number, mode: Mode): Box[] | null {
  const id = s >> 4, m = s & 15;
  const key = s * 4 + mode;
  const c = cache.get(key);
  if (c) return c;
  let r: Box[] | null = null;
  const V = mode === Mode.VIS;
  switch (SHAPE[id]) {
    case Shape.CUBE: r = [FULL]; break;
    case Shape.SLAB: r = [m === 0 ? [0, 0, 0, 16, 8, 16] : m === 1 ? [0, 8, 0, 16, 16, 16] : FULL]; break;
    case Shape.CARPET: r = [[0, 0, 0, 16, 1, 16]]; break;
    case Shape.SNOW: r = [[0, 0, 0, 16, mode === Mode.COL ? m * 2 : (m + 1) * 2, 16]]; if (mode === Mode.COL && m === 0) r = []; break;
    case Shape.CACTUS: r = [[1, 0, 1, 15, mode === Mode.COL ? 15 : 16, 15]]; break;
    case Shape.LADDER: {
      const f = m & 3;
      r = [rotY([0, 0, 13, 16, 16, 16], f)];
      break;
    }
    case Shape.TRAPDOOR: {
      const f = m & 3;
      if (m & 8) r = [rotY([0, 0, 0, 16, 16, 3], f)];
      else r = [m & 4 ? [0, 13, 0, 16, 16, 16] : [0, 0, 0, 16, 3, 16]];
      break;
    }
    case Shape.FARMLAND:
    case Shape.PATH: r = [[0, 0, 0, 16, 15, 16]]; break;
    case Shape.LILY: r = [mode === Mode.COL ? [1, 0, 1, 15, 1.5, 15] : [1, 0, 1, 15, 1.5, 15]]; break;
    case Shape.SENSOR: r = [[0, 0, 0, 16, 6, 16]]; break;
    case Shape.TABLE: r = [[0, 0, 0, 16, 12, 16]]; break;
    case Shape.REPEATER:
    case Shape.COMPARATOR: r = [[0, 0, 0, 16, 2, 16]]; break;
    case Shape.CHEST: {
      // bit0-1:向き bit2-3: 0=1つ 1=大きいチェストの左 2=右 (正面から見て)
      const p = m >> 2;
      const b: Box = p === 1 ? [0, 0, 1, 15, 14, 15] : p === 2 ? [1, 0, 1, 16, 14, 15] : [1, 0, 1, 15, 14, 15];
      r = [rotY(b, m & 3)];
      if (V) r.push(rotY(p === 1 ? [0, 7, 0, 1, 11, 1, 'latch'] : p === 2 ? [15, 7, 0, 16, 11, 1, 'latch'] : [7, 7, 0, 9, 11, 1, 'latch'], m & 3));
      break;
    }
    case Shape.BED: r = [[0, 0, 0, 16, 6, 16]]; break;
    case Shape.LANTERN: {
      const h = m & 1 ? 1 : 0, y = h * 1;
      if (BLOCKS[id].family === 'chochin') {
        r = [[4, 2 + y, 4, 12, 12 + y, 12, 'side']];
        if (V) r.push([5.5, 12 + y, 5.5, 10.5, 13 + y, 10.5, '#planks_ebony'], [5.5, 1 + y, 5.5, 10.5, 2 + y, 10.5, '#planks_ebony'], ...(h ? ([[7.5, 13 + y, 7.5, 8.5, 16, 8.5, '#planks_ebony']] as Box[]) : ([[7, 0, 7, 9, 1, 9, '#planks_ebony']] as Box[])));
      } else {
        r = [[5, y, 5, 11, 7 + y, 11, 'side']];
        if (V) r.push([6, 7 + y, 6, 10, 9 + y, 10, '#anvil'], ...(h ? ([[7.5, 9 + y, 7.5, 8.5, 16, 8.5, '#anvil']] as Box[]) : []));
      }
      break;
    }
    case Shape.CHAIN: r = [AXB(V ? [7, 0, 7, 9, 16, 9, '#chain'] : [6, 0, 6, 10, 16, 10], m & 3)]; break;
    case Shape.ANVIL:
      if ((m & 3) < 2) r = [[2, 0, 2, 14, 4, 14], [4, 4, 5, 12, 5, 11], [5, 5, 6, 11, 10, 10], [0, 10, 3, 16, 16, 13]];
      else r = ([[2, 0, 2, 14, 4, 14], [4, 4, 5, 12, 5, 11], [5, 5, 6, 11, 10, 10], [0, 10, 3, 16, 16, 13]] as Box[]).map((b) => rotY(b, 2));
      break;
    case Shape.HOPPER: {
      const d = m & 7;
      r = [[0, 10, 0, 16, 11, 16, '#hopper'], [0, 11, 0, 2, 16, 16], [14, 11, 0, 16, 16, 16], [2, 11, 0, 14, 16, 2], [2, 11, 14, 14, 16, 16], [4, 4, 4, 12, 10, 12, '#hopper']];
      if (d === 0 || d === 1) r.push([6, 0, 6, 10, 4, 10, '#hopper']);
      else r.push(rotY([6, 4, 0, 10, 8, 4, '#hopper'], d - 2));
      break;
    }
    case Shape.CAULDRON: r = [[0, 3, 0, 2, 16, 16], [14, 3, 0, 16, 16, 16], [2, 3, 0, 14, 16, 2], [2, 3, 14, 14, 16, 16], [2, 3, 2, 14, 4, 14], [0, 0, 0, 4, 3, 4], [12, 0, 0, 16, 3, 4], [0, 0, 12, 4, 3, 16], [12, 0, 12, 16, 3, 16]]; break;
    case Shape.COMPOSTER: r = [[0, 0, 0, 2, 16, 16], [14, 0, 0, 16, 16, 16], [2, 0, 0, 14, 16, 2], [2, 0, 14, 14, 16, 16], [2, 0, 2, 14, 1, 14, 'bottom']]; if (mode !== Mode.VIS) { const h = 2 + Math.min(7, m) * 2; if (m) r.push([2, 1, 2, 14, h, 14]); } break;
    case Shape.CAMPFIRE: r = V ? [[1, 0, 2, 5, 4, 14, '#campfire_log'], [11, 0, 2, 15, 4, 14, '#campfire_log'], [2, 3, 1, 14, 7, 5, '#campfire_log'], [2, 3, 11, 14, 7, 15, '#campfire_log'], [5, 0, 4, 11, 1, 12, m & 4 ? '#campfire_ember' : '#coal_block']] : [[0, 0, 0, 16, 7, 16]]; break;
    case Shape.CAKE: { const x = 1 + (m & 7) * 2; r = [[x, 0, 1, 15, 8, 15]]; break; }
    case Shape.BREWING: r = [[7, 0, 7, 9, 14, 9, 'all'], [2, 0, 2, 14, 2, 14, 'bottom']]; break;
    case Shape.STAR_PEDESTAL: r = [[0, 0, 0, 16, 13, 16]]; if (m & 4) r.push([4, 13, 4, 12, 16, 12, 'eye']); break;
    case Shape.STONE_LANTERN: r = V ? [[3, 0, 3, 13, 2, 13, 'all'], [6, 2, 6, 10, 6, 10, 'all'], [4, 6, 4, 12, 7, 12, 'all'], [4.5, 7, 4.5, 11.5, 12, 11.5, 'side'], [2, 12, 2, 14, 13.5, 14, 'all'], [4, 13.5, 4, 12, 14.5, 12, 'all'], [7, 14.5, 7, 9, 16, 9, 'all']] : [[3, 0, 3, 13, 16, 13]]; break;
    case Shape.ANDON: r = V ? [[3, 0, 3, 13, 1, 13, 'top'], [3.5, 1, 3.5, 12.5, 13, 12.5, 'side'], [3, 13, 3, 13, 14, 13, 'top']] : [[3, 0, 3, 13, 14, 13]]; break;
    case Shape.BELL: r = [[1, 0, 7, 3, 16, 9, 'side'], [13, 0, 7, 15, 16, 9, 'side'], [3, 13, 7, 13, 15, 9, 'side'], [5, 4, 5, 11, 11, 11, 'all'], [4, 3, 4, 12, 4, 12, 'all'], [7, 11, 7, 9, 13, 9, 'all']]; if ((m & 3) >= 2) r = r.map((b) => rotY(b, 2)); break;
    case Shape.GRINDSTONE: r = [[2, 0, 6, 4, 10, 10, 'side'], [12, 0, 6, 14, 10, 10, 'side'], [4, 4, 2, 12, 16, 14, 'all']]; if ((m & 3) >= 2) r = r.map((b) => rotY(b, 2)); break;
    case Shape.STONECUTTER: r = [[0, 0, 0, 16, 9, 16]]; if (V) r.push([1, 9, 7.9, 15, 14, 8.1, '#iron_bars']); if ((m & 3) >= 2) r = r.map((b) => rotY(b, 2)); break;
    case Shape.SCAFFOLD: r = V ? [[0, 14, 0, 16, 16, 16, 'top'], [0, 0, 0, 2, 14, 2, 'side'], [14, 0, 0, 16, 14, 2, 'side'], [0, 0, 14, 2, 14, 16, 'side'], [14, 0, 14, 16, 14, 16, 'side']] : mode === Mode.COL ? [[0, 14, 0, 16, 16, 16]] : [FULL]; break;
    case Shape.ROD: r = ([[7, 1, 7, 9, 16, 9], [6, 0, 6, 10, 1, 10]] as Box[]).map((b) => rotDir(b, (m & 7) ^ 1)); break;
    case Shape.EGG: r = [[6, 15, 6, 10, 16, 10], [5, 13, 5, 11, 15, 11], [4, 10, 4, 12, 13, 12], [2, 3, 2, 14, 10, 14], [3, 1, 3, 13, 3, 13], [5, 0, 5, 11, 1, 11]]; break;
    case Shape.BUNDLE: r = V ? [[2, 0, 2, 14, 9, 14], [4, 9, 4, 12, 11, 12], [6.5, 11, 6.5, 9.5, 13, 9.5], [2.5, 11.5, 7, 6.5, 14, 9], [9.5, 11.5, 7, 13.5, 14, 9]] : [[2, 0, 2, 14, 12, 14]]; break;
    case Shape.HEAD: r = [[3, 0, 3, 13, 11, 13]]; break;
    case Shape.LECTERN: r = [[0, 0, 0, 16, 2, 16, 'all'], [4, 2, 4, 12, 13, 12, 'side'], [1, 13, 1, 15, 15, 15, 'top']]; break;
    case Shape.PORTAL: r = [m & 1 ? [6, 0, 0, 10, 16, 16] : [0, 0, 6, 16, 16, 10]]; break;
    case Shape.STAR_GATE: r = [[0, 0, 0, 16, 12, 16]]; break;
    case Shape.POT: r = V ? [[5, 0, 5, 11, 6, 11]] : [[5, 0, 5, 11, 6, 11]]; break;
    case Shape.BAMBOO: r = [m & 1 ? [6.5, 0, 6.5, 9.5, 16, 9.5] : [7, 0, 7, 9, 16, 9]]; break;
    case Shape.PISTON: { const d = Math.min(5, m & 7); r = [rotDir(m & 8 ? [0, 0, 0, 16, 12, 16] : FULL, d)]; break; }
    case Shape.PISTON_HEAD: { const d = Math.min(5, m & 7); r = ([[0, 12, 0, 16, 16, 16], [6, -4, 6, 10, 12, 10, 'side']] as Box[]).map((b) => rotDir(b, d)); break; }
    case Shape.TORCH: {
      const f = m - 1;
      r = [m === 0 ? [6, 0, 6, 10, 10, 10] : rotY([5.5, 3, 11, 10.5, 13, 16], f)];
      break;
    }
    case Shape.LEVER: r = [rotDir([5, 0, 4, 11, 3, 12], (m & 7) ^ 1)]; if (!V) r = [rotDir([5, 0, 4, 11, 8, 12], (m & 7) ^ 1)]; break;
    case Shape.BUTTON: { const h = m & 8 ? 1 : 2; const d = (m & 7) ^ 1; r = [rotDir(d < 2 ? [5, 0, 6, 11, h, 10] : d < 4 ? [5, 0, 6, 11, h, 10] : [6, 0, 5, 10, h, 11], d)]; break; }
    case Shape.PLATE: r = [[1, 0, 1, 15, m ? 0.5 : 1, 15]]; break;
    case Shape.CLUSTER: r = [rotDir([3, 0, 3, 13, 9, 13], (m & 7) ^ 1)]; break;
    case Shape.DRIPSTONE: { const t = m >> 1; const w = [3, 4, 5, 6][t]; r = [[8 - w, 0, 8 - w, 8 + w, 16, 8 + w]]; break; }
    case Shape.CANDLE: { const n = m & 3; r = [[[7, 0, 7, 9, 6, 9]], [[5, 0, 7, 7, 6, 9], [9, 0, 6, 11, 5, 8]], [[7, 0, 9, 9, 3, 11], [5, 0, 6, 7, 5, 8], [9, 0, 6, 11, 6, 8]], [[5, 0, 5, 7, 3, 7], [9, 0, 5, 11, 6, 7], [5, 0, 9, 7, 5, 11], [9, 0, 9, 11, 4, 11]]][n] as Box[]; break; }
    case Shape.NOBORI: r = V ? [] : [[5, 0, 5, 11, 16, 11]]; break;
    case Shape.SIGN: r = [[4, 0, 4, 12, 16, 12]]; break;
    case Shape.WALL_SIGN: r = [rotY([0, 4.5, 14, 16, 12.5, 16], m & 3)]; break;
    case Shape.CROSS: r = [[2, 0, 2, 14, 13, 14]]; break;
    case Shape.TALL: r = [[2, 0, 2, 14, 16, 14]]; break;
    case Shape.BERRY: r = [[2, 0, 2, 14, 8 + (m & 3) * 2, 14]]; break;
    case Shape.CROP: r = [[0, 0, 0, 16, 2 + (m & 7) * 1.75, 16]]; break;
    case Shape.RICE: r = [[0, 0, 0, 16, 6 + (m & 7) * 1.4, 16]]; break;
    case Shape.STEM: r = [[6, 0, 6, 10, 2 + Math.min(7, m) * 1.75, 10]]; break;
    case Shape.SEAGRASS: r = [[2, 0, 2, 14, 14, 14]]; break;
    case Shape.RAIL: { const k = m & 7; r = [[0, 0, 0, 16, k >= 2 && k <= 5 && !(m & 8 && BLOCKS[id].name === 'rail') ? 8 : 2, 16]]; break; }
    case Shape.WIRE: r = [[1, 0, 1, 15, 1, 15]]; break;
    case Shape.FIRE: r = [[0, 0, 0, 16, 16, 16]]; break;
    case Shape.MOVING: r = [FULL]; break;
  }
  if (r) cache.set(key, r);
  return r;
}

const EMPTY: Box[] = [];
/** 箱のリスト。getは周りの状態を相対座標で返す */
export function getBoxes(get: Get, s: number, mode: Mode): Box[] {
  const id = s >> 4, m = s & 15, sh = SHAPE[id];
  if (mode === Mode.COL && !SOLID[id]) return EMPTY;
  switch (sh) {
    case Shape.NONE:
    case Shape.LIQUID: return EMPTY;
    case Shape.STAIRS: {
      const f = m & 3, up = (m & 4) !== 0;
      const y0 = up ? 0 : 8, y1 = up ? 8 : 16;
      const base: Box = up ? [0, 8, 0, 16, 16, 16] : [0, 0, 0, 16, 8, 16];
      const k = stairShape(get, s);
      const r: Box[] = [base];
      // 北向き基準: 高い側は z 0..8
      if (k === 0) r.push(rotY([0, y0, 0, 16, y1, 8], f));
      else if (k === 1) r.push(rotY([0, y0, 0, 8, y1, 8], f));
      else if (k === 2) r.push(rotY([8, y0, 0, 16, y1, 8], f));
      else if (k === 3) r.push(rotY([0, y0, 0, 16, y1, 8], f), rotY([0, y0, 8, 8, y1, 16], f));
      else r.push(rotY([0, y0, 0, 16, y1, 8], f), rotY([8, y0, 8, 16, y1, 16], f));
      return r;
    }
    case Shape.FENCE: {
      const c = connMask(get, s), h = mode === Mode.COL ? 24 : 16;
      const r: Box[] = [[6, 0, 6, 10, h, 10]];
      if (mode === Mode.VIS) {
        for (let d = 0; d < 4; d++) if (c & (1 << d)) r.push(rotY([7, 6, 0, 9, 9, 6], d), rotY([7, 12, 0, 9, 15, 6], d));
      } else for (let d = 0; d < 4; d++) if (c & (1 << d)) r.push(rotY([6, 0, 0, 10, h, 6], d));
      return r;
    }
    case Shape.WALL: {
      const c = connMask(get, s), h = mode === Mode.COL ? 24 : 16;
      const up = get(0, 1, 0);
      const straight = (c === 3 || c === 12) && !(SHAPE[up >> 4] === Shape.WALL || SHAPE[up >> 4] === Shape.TORCH || SHAPE[up >> 4] === Shape.LANTERN);
      const top = mode === Mode.COL ? 24 : OPAQUE[up] || SHAPE[up >> 4] === Shape.WALL ? 16 : 14;
      const r: Box[] = straight ? [] : [[4, 0, 4, 12, h, 12]];
      if (straight) r.push(c === 3 ? [5, 0, 0, 11, top, 16] : [0, 0, 5, 16, top, 11]);
      else for (let d = 0; d < 4; d++) if (c & (1 << d)) r.push(rotY([5, 0, 0, 11, top, 4], d));
      return r;
    }
    case Shape.PANE: {
      const c = connMask(get, s);
      const r: Box[] = [];
      if (c === 0) return [[7, 0, 7, 9, 16, 9]];
      if (c === 3) return [[7, 0, 0, 9, 16, 16]];
      if (c === 12) return [[0, 0, 7, 16, 16, 9]];
      r.push([7, 0, 7, 9, 16, 9]);
      for (let d = 0; d < 4; d++) if (c & (1 << d)) r.push(rotY([7, 0, 0, 9, 16, 7], d));
      return r;
    }
    case Shape.GATE: {
      const f = m & 3, open = (m & 4) !== 0;
      if (mode === Mode.COL) return open ? EMPTY : [f < 2 ? [0, 0, 6, 16, 24, 10] : [6, 0, 0, 10, 24, 16]];
      if (mode === Mode.SEL) return [f < 2 ? [0, 0, 6, 16, 16, 10] : [6, 0, 0, 10, 16, 16]];
      const r: Box[] = [[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9]];
      if (!open) r.push([2, 6, 7, 14, 9, 9], [2, 12, 7, 14, 15, 9], [6, 9, 7, 10, 12, 9]);
      else r.push([0, 6, 1, 2, 9, 7], [0, 12, 1, 2, 15, 7], [0, 9, 1, 2, 12, 3], [14, 6, 1, 16, 9, 7], [14, 12, 1, 16, 15, 7], [14, 9, 1, 16, 12, 3]);
      return r.map((b) => rotY(b, f));
    }
    case Shape.DOOR: {
      const [f, o, rt] = doorState(get, s);
      return [doorBox(f, o, rt)];
    }
    case Shape.VINE: {
      const r: Box[] = [];
      if (m & 1) r.push([0, 0, 0, 16, 16, 1]);
      if (m & 2) r.push([0, 0, 15, 16, 16, 16]);
      if (m & 4) r.push([0, 0, 0, 1, 16, 16]);
      if (m & 8) r.push([15, 0, 0, 16, 16, 16]);
      return r.length ? r : [[0, 15, 0, 16, 16, 16]];
    }
  }
  return staticBoxes(s, mode) || EMPTY;
}

/** 上の面が平らで、物を置けるか */
export function solidTop(s: number): boolean {
  const id = s >> 4, m = s & 15;
  if (OPAQUE[s]) return true;
  switch (SHAPE[id]) {
    case Shape.CUBE: return BLOCKS[id].family !== 'leaves';
    case Shape.SLAB: return m >= 1;
    case Shape.STAIRS: return (m & 4) !== 0;
    case Shape.HOPPER: case Shape.COMPOSTER: case Shape.CAULDRON: case Shape.SCAFFOLD: return true;
    case Shape.SNOW: return m === 7;
    case Shape.PISTON: return (m & 7) === 0 || !(m & 8);
    case Shape.TRAPDOOR: return (m & 12) === 4;
  }
  return false;
}
/** その向きの面全体が平らか(dは支える側のブロックの面の向き) */
export function solidFace(s: number, d: number): boolean {
  if (d === 1) return solidTop(s);
  const id = s >> 4, m = s & 15;
  if (OPAQUE[s]) return true;
  if (SHAPE[id] === Shape.CUBE) return BLOCKS[id].family !== 'leaves';
  if (SHAPE[id] === Shape.STAIRS) return d === 0 ? !(m & 4) : d === (m & 3) + 2;
  if (SHAPE[id] === Shape.SLAB) return d === 0 && m === 0;
  if (SHAPE[id] === Shape.FARMLAND || SHAPE[id] === Shape.PATH || SHAPE[id] === Shape.SNOW) return d === 0;
  if (SHAPE[id] === Shape.PISTON) return !(m & 8) || d === ((m & 7) ^ 1);
  return false;
}
/** 棒状のものを上に立てられるか(塀や柵の上など) */
export function centerTop(s: number): boolean {
  const sh = SHAPE[s >> 4];
  return solidTop(s) || sh === Shape.FENCE || sh === Shape.WALL || sh === Shape.ANVIL || sh === Shape.PANE || sh === Shape.STONE_LANTERN;
}

// ---- 雷石の粉のつながり ----
function wireLinks(o: number, d: number): boolean {
  const id = o >> 4, m = o & 15;
  switch (SHAPE[id]) {
    case Shape.WIRE: case Shape.LEVER: case Shape.BUTTON: case Shape.PLATE: case Shape.COMPARATOR: case Shape.SENSOR: return true;
    case Shape.REPEATER: return (m & 3) >> 1 === (d - 2) >> 1;
    case Shape.TORCH: return id === B.thunder_torch || id === B.thunder_torch_off;
    case Shape.CHEST: return id === B.trapped_chest;
    case Shape.RAIL: return id === B.detector_rail;
  }
  if (id === B.observer) return ((m & 7) ^ 1) === opposite(d);
  return id === B.thunder_block || id === B.target;
}
const opposite = (d: number) => d ^ 1;
/** 4方向(北南西東)のつながり 0:なし 1:横か下 2:上へのぼる */
export function wireConn(get: Get, out: number[]): number {
  const upOpen = !OPAQUE[get(0, 1, 0)];
  let mask = 0;
  for (let k = 0; k < 4; k++) {
    const d = k + 2, x = DX[d], z = DZ[d];
    const o = get(x, 0, z);
    out[k] = 0;
    if (wireLinks(o, d)) out[k] = 1;
    else if (!OPAQUE[o]) { if (SHAPE[get(x, -1, z) >> 4] === Shape.WIRE) out[k] = 1; }
    if (upOpen && out[k] !== 2 && (OPAQUE[o] || solidTop(o)) && SHAPE[get(x, 1, z) >> 4] === Shape.WIRE) out[k] = 2;
    if (out[k]) mask |= 1 << k;
  }
  if (mask === 0) { out[0] = out[1] = out[2] = out[3] = 1; return 0; }
  if (mask === 1 || mask === 2) { if (!out[0]) out[0] = 1; if (!out[1]) out[1] = 1; }
  if (mask === 4 || mask === 8) { if (!out[2]) out[2] = 1; if (!out[3]) out[3] = 1; }
  return mask;
}
