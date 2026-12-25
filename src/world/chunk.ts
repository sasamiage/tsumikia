import { chunkKey } from '../core/util';
import type { SectionMesh } from '../render/renderer';

export interface BE { type: string; x: number; y: number; z: number; [k: string]: any }
export const enum CS { LOADING, READY }

export class Chunk {
  key: number;
  state = CS.LOADING;
  blocks: Uint16Array = null;
  light: Uint8Array = null;
  biomes: Uint8Array = null;
  tint: Uint32Array = null;
  /** 空の光を最初にさえぎる高さ+1(雨・雪・敵の発生に使う) */
  top = new Uint8Array(256);
  be = new Map<number, BE>();
  /** 隣: 2北 3南 4西 5東 (DXの番号と同じ) */
  nb: (Chunk | null)[] = [null, null, null, null, null, null];
  /** 描き直しが必要な区画(ビット) */
  dirty = 0;
  /** すぐ描き直す区画 */
  urgent = 0;
  /** ブロックがある区画 / 時間で変化するブロックがある区画 */
  filled = 0;
  ticky = 0;
  modified = false;
  /** 保存済みから読んだか */
  saved = false;
  meshes: (SectionMesh | null)[] = new Array(16).fill(null);
  meshVer = new Uint32Array(16);
  /** 絵から一時的に外すブロック(開いたチェストなど) */
  hide: Set<number> = null;
  pendingEnts: any[] = null;
  ready8 = false;
  inhabited = 0;
  visFrame = 0;
  constructor(public cx: number, public cz: number) { this.key = chunkKey(cx, cz); }
}
