// 自然発生: 夜や暗いところの敵、動物、魚、行商タヌキ、カラス天狗、山賊の見回り
import { B, BLOCKS, OPAQUE, SOLID, WATERY } from '../world/blocks';
import { BIOMES, isOcean } from '../world/biomes';
import { structuresNear } from '../world/structures';
import { chance, hash3, pick, rfloat, rint, rrange } from '../core/util';
import { CS } from '../world/chunk';
import { Mob, SPEC } from './mob';
import { topOf } from './ai';
import type { World } from '../world/world';

type W = [string, number, number?, number?][]; // 種類, 重み, 群れの最少, 最多
const SEA = 71;
export interface Counts { hostile: number; animal: number; water: number; ambient: number; [k: string]: number }
export function counts(w: World): Counts { const c: Counts = { hostile: 0, animal: 0, water: 0, ambient: 0 }; for (const e of w.ents as any[]) { if (e.dead || !e.spec) continue; const k = e.spec.cat; if (k === 'hostile' && e.keep && !e.raid) { c.kept = (c.kept || 0) + 1; continue; } c[k] = (c[k] || 0) + 1; c['t:' + e.type] = (c['t:' + e.type] || 0) + 1; } return c; }
const roll = (t: W) => { let n = 0; for (const e of t) n += e[1]; let k = Math.random() * n; for (const e of t) { k -= e[1]; if (k <= 0) return e; } return t[t.length - 1]; };
/** その場所に体が入るか */
export function fits(w: World, type: string, x: number, y: number, z: number): boolean {
  const s = SPEC[type]; if (!s) return false; const q = s.w / 2, b: any = [x - q, y + 0.01, z - q, x + q, y + s.h, z + q];
  if (w.hits(b)) return false; if (s.aquatic) return w.inFluid(b, B.water) > s.h * 0.8; if (w.inFluid(b, B.lava) > 0) return type === 'magame'; return type === 'kappa' || type === 'kame' || w.inFluid(b, B.water) === 0;
}
const floorOk = (w: World, type: string, x: number, y: number, z: number) => { const s = w.get(x, y - 1, z), id = s >> 4; if (SPEC[type].fly || SPEC[type].aquatic) return true; if (type === 'magame') return id === B.lava || SOLID[id] > 0; if (id === B.bedrock || id === B.gate || BLOCKS[id].family === 'leaves' || id === B.glass || id === B.magma || id === B.cactus) return false; return topOf(s) >= 0.99 && (OPAQUE[s] > 0 || BLOCKS[id].family === 'slab' || BLOCKS[id].family === 'stairs'); };
/** 種類・場所の表。地上 */
function overHostile(w: World, x: number, y: number, z: number, bio: any): W {
  const n = bio.name; if (n === 'mushroom_isle') return null; const top = y >= w.topY(x, z), t: W = [];
  if (n === 'desert' && top) t.push(['sunabito', 100, 1, 3], ['dorobito', 15, 1, 2]); else t.push(['dorobito', 95, 1, 3]);
  if (bio.temp <= 0.06 && top) t.push(['yukionna', 25, 1, 1]);
  t.push(['kakashi', 80, 1, 3], ['bakudake', 80, 1, 2], ['suisho', 80, 1, 2], ['akarikui', 9, 1, 2], ['yakushi', 5, 1, 1]);
  if (n === 'swamp' && top) t.push(['purun', 60, 1, 3]); if (y < 46 && hash3(w.seed, x >> 4, 77, z >> 4) % 10 === 0) t.push(['purun', 120, 1, 3]);
  if (y < 44) t.push(['dokugumo', 14, 1, 2], ['ishimushi', 3, 1, 3]); return t;
}
function emberHostile(w: World, x: number, y: number, z: number, bio: any): W {
  if (structuresNear(w.gen, x >> 4, z >> 4).some((s: any) => s.type === 'ember_fort' && y > s.y - 8 && y < s.y + 16) && w.get(x, y - 1, z) >> 4 === B.scorched_bricks) return [['homusha', 8, 1, 3], ['rinen', 10, 1, 2], ['yoroi', 3, 1, 2], ['hipurun', 3, 1, 2], ['kakashi', 2, 1, 2]];
  switch (bio.name) { case 'ember_forest': return [['mogura', 9, 2, 4], ['hiuri', 9, 1, 3], ['mogura', 1, 1, 1]]; case 'azure_forest': return [['akarikui', 9, 1, 2]]; case 'ash_valley': return [['kakashi', 20, 1, 3], ['hifugu', 30, 1, 1], ['akarikui', 1, 1, 1]]; case 'basalt_land': return [['hipurun', 90, 1, 3], ['hifugu', 20, 1, 1]]; } return [['mogura', 80, 2, 4], ['hifugu', 35, 1, 1], ['hipurun', 14, 1, 2], ['akarikui', 1, 1, 1]];
}
const WATER: Record<string, W> = {
  ocean: [['aji', 10, 3, 6], ['ika', 4, 1, 3], ['maguro', 3, 1, 3], ['iruka', 1, 1, 2]], deep_ocean: [['maguro', 8, 2, 4], ['aji', 8, 3, 6], ['ika', 5, 1, 3], ['iruka', 1, 1, 2]], warm_ocean: [['fugu', 8, 1, 3], ['kurage', 8, 1, 4], ['aji', 6, 3, 6], ['iruka', 2, 1, 2]], frozen_ocean: [['sake', 10, 1, 4], ['ika', 2, 1, 2]],
  river: [['sake', 8, 1, 4], ['kingyo', 6, 2, 4], ['ika', 1, 1, 2], ['kappa', 0.5, 1, 1]], frozen_river: [['sake', 5, 1, 3]], swamp: [['kingyo', 6, 1, 3], ['kappa', 0.7, 1, 1]], beach: [['aji', 4, 1, 3]],
};
export class Spawner {
  c: Counts = { hostile: 0, animal: 0, water: 0, ambient: 0 }; cap = 34; n = 0;
  constructor(public g: any) {}
  tick(w: World) {
    const g = this.g, L = g.level, p = g.player; if (L.rules.doMobSpawning === false || !w.order.length) return; this.n++;
    if (this.n % 20 === 0) this.c = counts(w); const c = this.c, d = L.diff;
    if (d > 0 && c.hostile < this.cap + (d - 1) * 3) for (let k = 0; k < 3; k++) this.hostile(w, p);
    if (w.dim === 0) {
      if (this.n % 3 === 0 && c.water < 14) this.water(w, p); if (this.n % 5 === 0 && c.ambient < 6) this.bats(w, p); if (this.n % 160 === 0 && c.animal < 12) this.animals(w, p);
      if (this.n % 600 === 0) this.special(w, p);
      if (this.n % 20 === 0 && d > 0) { L.awake = (L.awake || 0) + 20; if (L.awake > 72000 && g.isNight() && L.time % 24000 > 13800 && this.n % 1200 === 0 && !(c['t:karasu'] > 3) && w.topY(Math.floor(p.x), Math.floor(p.z)) <= p.y + 1 && !p.creative && !p.spectator && rint(L.awake) > 60000) { const x = p.x + rfloat(-10, 10), y = p.y + 20 + rint(14), z = p.z + rfloat(-10, 10); for (let k = 1 + rint(d + 1); k > 0; k--) this.g.spawn(w, 'karasu', x + rfloat(-2, 2), y, z + rfloat(-2, 2), { natural: true }); g.toast('空からカラスの声がする…(3日以上眠っていない)'); } }
    }
    if (w.dim === 1 && this.n % 8 === 0 && (c['t:magame'] || 0) < 5) this.lavaTurtle(w, p);
  }
  /** 遊び手のまわりのマスを1つ選ぶ */
  spot(w: World, p: any, min: number, max: number): [number, number] { const R = Math.min(max, w.simR * 16 - 4), a = Math.random() * 6.283, d = min * 0.6 + Math.sqrt(Math.random()) * (R - min * 0.6), x = Math.floor(p.x + Math.cos(a) * d), z = Math.floor(p.z + Math.sin(a) * d), c = w.getChunk(x >> 4, z >> 4); return c && c.state === CS.READY ? [x, z] : null; }
  far(p: any, x: number, y: number, z: number, r: number) { return (x + 0.5 - p.x) ** 2 + (y - p.y) ** 2 + (z + 0.5 - p.z) ** 2 >= r * r; }
  hostile(w: World, p: any) {
    const q = this.spot(w, p, 24, 100); if (!q) return; const [x, z] = q, top = w.topY(x, z); let y: number;
    if (w.dim === 0) { const under = w.lit(Math.floor(p.x), Math.floor(Math.min(255, p.ey)), Math.floor(p.z)) >> 4 < 6; const k = Math.random(); y = !under && k < 0.55 ? top : under && k < 0.6 ? Math.floor(p.y) + rrange(-20, 24) : 5 + rint(Math.max(2, top)); } else y = w.dim === 1 ? 28 + rint(95) : top;
    if (y < 2 || y > 250) return; if (w.dim !== 0 || y < top) { if (SOLID[w.get(x, y, z) >> 4]) return; for (let k = 0; k < 14 && !SOLID[w.get(x, y - 1, z) >> 4]; k++) y--; }
    if (!SOLID[w.get(x, y - 1, z) >> 4] || !this.far(p, x, y, z, 24)) return; if (!this.dark(w, x, y, z)) return;
    const bio = BIOMES[w.biome(x, z)], t = w.dim === 0 ? overHostile(w, x, y, z, bio) : w.dim === 1 ? emberHostile(w, x, y, z, bio) : ([['akarikui', 10, 1, 3]] as W); if (!t) return;
    if (w.dim === 0 && structuresNear(w.gen, x >> 4, z >> 4).some((s: any) => s.type === 'ryugu')) { return; }
    const e = roll(t); this.pack(w, p, e, x, y, z, true);
  }
  dark(w: World, x: number, y: number, z: number) { const l = w.lit(x, y, z); if (w.dim === 1) return (l & 15) < 12; if (l & 15) return false; if (w.dim === 2) return true; return w.bright(x, y, z) <= rint(8) && (l >> 4) <= rint(36); }
  pack(w: World, p: any, e: W[0], x: number, y: number, z: number, dark: boolean) {
    let n = rrange(e[2] || 1, e[3] || 1), X = x, Z = z, made = 0; const [t] = e, sp = SPEC[t]; if (!sp) { console.warn('自然発生: 不明 ' + t); return; }
    for (let k = 0; k < n * 4 && made < n; k++) {
      if (k) { X = x + rrange(-4, 4); Z = z + rrange(-4, 4); } let Y = y; if (!w.loaded(X, Z)) continue; if (!sp.aquatic) { for (let q = 0; q < 4 && SOLID[w.get(X, Y, Z) >> 4]; q++) Y++; for (let q = 0; q < 5 && !SOLID[w.get(X, Y - 1, Z) >> 4]; q++) Y--; }
      if (sp.fly && t === 'hifugu') Y += 3 + rint(8);
      if (!floorOk(w, t, X, Y, Z) || !fits(w, t, X + 0.5, Y, Z + 0.5) || (dark && !this.dark(w, X, Y, Z)) || !this.far(p, X, Y, Z, 22)) continue;
      const m = this.g.spawn(w, t, X + 0.5, Y, Z + 0.5, { natural: true }); if (m) { m.yaw = m.pyaw = m.hyaw = m.bodyYaw = Math.random() * 6.28; made++; if (sp.cat === 'hostile') this.c.hostile++; else if (sp.cat === 'water') { this.c.water++; m.persist = false; } else this.c[sp.cat] = (this.c[sp.cat] || 0) + 1; }
    }
    return made;
  }
  water(w: World, p: any) {
    const q = this.spot(w, p, 12, 72); if (!q) return; const [x, z] = q, bio = BIOMES[w.biome(x, z)];
    if (chance(0.12)) { const y = 12 + rint(24); if (w.get(x, y, z) >> 4 === B.water && w.lit(x, y, z) === 0 && this.far(p, x, y, z, 14)) this.pack(w, p, ['hotaruika', 1, 1, 3], x, y, z, false); return; }
    let y = SEA - 1; if (w.get(x, y, z) >> 4 !== B.water) return; let lo = y; while (lo > 5 && (w.get(x, lo - 1, z) >> 4 === B.water || WATERY[w.get(x, lo - 1, z) >> 4])) lo--; if (!this.far(p, x, y, z, 12)) return;
    const fort = structuresNear(w.gen, x >> 4, z >> 4).find((s: any) => s.type === 'ryugu'); if (fort && this.g.level.diff > 0 && (this.c['t:ryuhei'] || 0) < 7 && chance(0.5)) { this.c['t:ryuhei'] = (this.c['t:ryuhei'] || 0) + 1; this.pack(w, p, ['ryuhei', 1, 1, 2], x, lo + rint(Math.max(1, y - lo)), z, false); return; }
    const t = WATER[bio.name] || (isOcean(bio.id) ? WATER.ocean : null); if (!t) return; const e = roll(t); if (e[0] === 'kappa') { if ((this.c['t:kappa'] || 0) < 2 && y - lo < 8) this.pack(w, p, e, x, y, z, false); return; } if (e[0] === 'iruka' && (this.c['t:iruka'] || 0) > 2) return; if (y - lo < 1) return; this.pack(w, p, e, x, lo + rint(y - lo + 1), z, false);
  }
  bats(w: World, p: any) { const q = this.spot(w, p, 10, 60); if (!q) return; const [x, z] = q; let y = 8 + rint(56); if (y > w.topY(x, z) - 4 || w.get(x, y, z) || (w.lit(x, y, z) & 15) > 3 || w.lit(x, y, z) >> 4 || !this.far(p, x, y, z, 10)) return; this.pack(w, p, ['koumori', 1, 1, 3], x, y, z, false); }
  animals(w: World, p: any) { const q = this.spot(w, p, 28, 90); if (!q) return; const [x, z] = q, y = w.surface(x, z), bio = BIOMES[w.biome(x, z)]; if (!bio.animals.length || !this.far(p, x, y, z, 24) || w.bright(x, y, z) < 9) return; const g = w.get(x, y - 1, z) >> 4; if (![B.grass, B.podzol, B.mycelium, B.snow_block, B.sand, B.red_sand, B.stone, B.coarse_dirt].includes(g)) return; this.pack(w, p, [...(roll(bio.animals as any) as any).slice(0, 2), 1, 3] as any, x, y, z, false); }
  lavaTurtle(w: World, p: any) { const q = this.spot(w, p, 16, 70); if (!q) return; const [x, z] = q; if (w.get(x, 31, z) >> 4 === B.lava && !w.get(x, 32, z) && !w.get(x, 33, z)) this.pack(w, p, ['magame', 1, 1, 2], x, 32, z, false); }
  /** たまに現れるもの */
  special(w: World, p: any) {
    const g = this.g, L = g.level, bio = BIOMES[w.biome(Math.floor(p.x), Math.floor(p.z))];
    if (p.spectator || w.kind !== 'normal') return;
    // 行商タヌキ
    L.gyo = (L.gyo ?? 24000) - 600; if (L.gyo <= 0 && L.time % 24000 < 11000 && !w.ents.some((e) => e.type === 'gyosho')) { L.gyo = 24000; if (chance(0.45)) { const s = this.land(w, p, 14, 34); if (s) { const m = g.spawn(w, 'gyosho', s[0] + 0.5, s[1], s[2] + 0.5, {}); if (m) { m.keep = m.persist = true; for (let k = 0; k < 2; k++) { const u = g.spawn(w, 'tanuki', s[0] + 0.5 + rfloat(-2, 2), s[1], s[2] + 0.5 + rfloat(-2, 2), {}); if (u) { u.leash = { p: m }; u.keep = true; } } g.toast('近くに行商タヌキが来たようだ'); g.sound('bell', s[0], s[1], s[2], 1.2, 1.5); } } } }
    // 見回りの山賊
    const day = Math.floor(L.time / 24000); if (L.diff > 0 && day >= 4) { L.patrol = (L.patrol ?? 12000) - 600; if (L.patrol <= 0) { L.patrol = 12000 + rint(6000); if (chance(0.3) && !w.near(p.x, p.y, p.z, 60, (e) => e.type === 'donguri').length) { const s = this.land(w, p, 36, 62); if (s) for (let k = 0, n = 2 + rint(2 + L.diff); k < n; k++) { const X = s[0] + rrange(-3, 3), Z = s[2] + rrange(-3, 3), Y = w.surface(X, Z); if (Math.abs(Y - s[1]) < 5) g.spawn(w, 'sanzoku', X + 0.5, Y, Z + 0.5, { elite: k === 0, natural: true }); } } } }
    if (['dark_forest', 'bamboo_grove', 'sakura_hills'].includes(bio.name) && (this.c['t:kodama'] || 0) < 2 && chance(0.12)) { const s = this.land(w, p, 14, 40); if (s) g.spawn(w, 'kodama', s[0] + 0.5, s[1] + 1.5, s[2] + 0.5, { natural: true }); }
    if ((bio.name === 'beach' || isOcean(bio.id)) && (this.c['t:kame'] || 0) < 3 && chance(0.35)) for (let k = 0; k < 20; k++) { const q = this.spot(w, p, 16, 70); if (!q || BIOMES[w.biome(q[0], q[1])].name !== 'beach') continue; const y = w.surface(q[0], q[1]); if (y <= SEA + 2 && w.get(q[0], y - 1, q[1]) >> 4 === B.sand) { this.pack(w, p, ['kame', 1, 1, 3], q[0], y, q[1], false); break; } }
    if (['snowy_plains', 'ice_spikes', 'frozen_ocean', 'taiga', 'snowy_taiga'].includes(bio.name) && (this.c['t:kuma'] || 0) < 2 && chance(0.1)) { const s = this.land(w, p, 28, 60); if (s) g.spawn(w, 'kuma', s[0] + 0.5, s[1], s[2] + 0.5, { natural: true }); }
  }
  land(w: World, p: any, a: number, b: number): [number, number, number] { for (let k = 0; k < 14; k++) { const q = this.spot(w, p, a, b); if (!q) continue; const [x, z] = q, y = w.surface(x, z); if (Math.abs(y - p.y) < 26 && this.far(p, x, y, z, a) && !w.get(x, y, z) || SOLID[w.get(x, y, z) >> 4] === 0 && w.get(x, y, z) >> 4 !== B.water && w.get(x, y, z) >> 4 !== B.lava) if (!w.get(x, y + 1, z)) return [x, y, z]; } return null; }
}
/** スポナーなど、場所を指定した発生 */
export function trySpawn(g: any, w: World, type: string, x: number, y: number, z: number, spawner: boolean): Mob {
  const s = SPEC[type]; if (!s) return null; const X = Math.floor(x), Z = Math.floor(z); let Y = Math.floor(y); if (!w.loaded(X, Z)) return null;
  if (!s.aquatic && !s.fly) { for (let q = 0; q < 3 && SOLID[w.get(X, Y, Z) >> 4]; q++) Y++; for (let q = 0; q < 3 && !SOLID[w.get(X, Y - 1, Z) >> 4]; q++) Y--; if (!SOLID[w.get(X, Y - 1, Z) >> 4]) return null; }
  if (!fits(w, type, x, Y, z)) return null; if (s.cat === 'hostile' && spawner) { if (g.level.diff === 0) return null; if (type !== 'rinen' && w.bright(X, Y, Z) > 9) return null; }
  const m = g.spawn(w, type, x, Y, z, { natural: true }); if (m) m.yaw = m.pyaw = m.bodyYaw = m.hyaw = Math.random() * 6.28; return m;
}
void pick;
