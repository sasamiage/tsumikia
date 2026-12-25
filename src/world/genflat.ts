// まっ平らな世界と、何もない世界
import { B } from './blocks';
import { BI, BIOMES } from './biomes';
import { hash2 } from '../core/util';
import type { GenOut } from './gen';
export class FlatGen {
  dim = 0;
  places: any[] = [];
  _temples: any[] = [];
  constructor(public seed: number, public kind: string) {}
  biomeAt() { return BI.plains; }
  heightAt() { return this.kind === 'flat' ? 74 : 0; }
  col() { return { m: 0, b: BI.plains, h: this.heightAt() }; }
  generate(cx: number, cz: number): GenOut {
    const blocks = new Uint16Array(65536), biomes = new Uint8Array(256).fill(BI.plains), tint = new Uint32Array(768), p = BIOMES[BI.plains];
    const rev = (c: number) => ((c >> 16) & 255) | (c & 0xff00) | ((c & 255) << 16);
    for (let i = 0; i < 256; i++) { tint[i] = rev(p.grass); tint[256 + i] = rev(p.leaf); tint[512 + i] = rev(p.water); }
    if (this.kind === 'flat') { const put = (y: number, s: number) => blocks.fill(s << 4, y << 8, (y + 1) << 8); put(0, B.bedrock); for (let y = 1; y < 71; y++) put(y, y < 24 ? B.deepstone : B.stone); for (let y = 71; y < 74; y++) put(y, B.dirt); put(74, B.grass); }
    else if (cx >= -1 && cx <= 0 && cz >= -1 && cz <= 0) { for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) { const wx = cx * 16 + x, wz = cz * 16 + z; if (wx * wx + wz * wz < 30) { blocks[(72 << 8) | (z << 4) | x] = B.grass << 4; blocks[(71 << 8) | (z << 4) | x] = B.dirt << 4; if (wx * wx + wz * wz < 12) blocks[(70 << 8) | (z << 4) | x] = B.stone << 4; } } }
    void hash2;
    return { blocks, biomes, tint, be: [], ents: [] };
  }
}
