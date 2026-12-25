// ゲーム本体(絵や音が無くても動く部分)。世界・時間・天気・生き物・アイテムの働きをつなぐ
import { B, BLOCKS, FULLCUBE, OPAQUE, SHAPE, SOLID, Shape, st } from './world/blocks';
import { BI, BIOMES, isOcean } from './world/biomes';
import { World, posKey } from './world/world';
import { Pool } from './worker';
import { DX, DY, DZ, chance, clamp, hash2, rfloat, rint, rrange } from './core/util';
import * as Rules from './world/rules';
import * as C from './world/circuit';
import { locateStruct, structuresNear } from './world/structures';
import { Entity, MAKE, create } from './entity/entity';
import { Living } from './entity/living';
import { Mob, SPEC } from './entity/mob';
import { setupMob } from './entity/mobs';
import { resetBudget } from './entity/ai';
import { Raid, startRaid, tickRaid } from './entity/villager';
import { Whale } from './entity/boss';
import { Spawner, trySpawn } from './entity/spawn';
import { GM, Player } from './entity/player';
import { Arrow, Blade, Bobber, EyeShot, Fireball, Mori, Rocket, Thrown } from './entity/projectiles';
import { ItemEnt, StarCrystal } from './entity/misc';
import { ITEM, POTIONS, Stack, copy, elv, mk } from './item/items';
import { RECIPES } from './item/recipes';
import { FX } from './item/effects';
import { dayLight } from './render/sky';
import { AW, AWARDS, GOT, PLACE_AW, PLACE_JA } from './play/awards';
import { WorldStore, dbPut } from './save/db';
import { STAR_Y } from './world/gen2';
import { runCommand } from './play/commands';
import { usingTick } from './play/use';
import './entity/vehicles';
import './entity/boss';
import './entity/villager';

export interface Level {
  id: string; name: string; seed: number; seedText: string; kind: string; mode: number; hard: boolean; diff: number; cheats: boolean; time: number; age: number; rain: number; thunder: number; raining: boolean; storm: boolean; rainT: number; stormT: number;
  rules: Record<string, any>; spawn: { x: number; y: number; z: number }; blockNames: string[]; player: any; star: any; awake: number; gyo?: number; patrol?: number; raid?: Raid; created: number; played: number; ticks: number; ver: number; marks: any[]; transfer: any[]; gates: any[]; seen: Record<string, number>; found: Record<string, number>; dead?: any; ended?: boolean; map?: any; bonus?: boolean;
}
export const RULES: [string, string, any][] = [['keepInventory', '倒れても持ち物を失わない', false], ['doDaylightCycle', '時間が進む', true], ['doWeatherCycle', '天気が変わる', true], ['doMobSpawning', '生き物が自然に現れる', true], ['mobGriefing', '生き物が地形をこわす', true], ['doMobLoot', '生き物が物を落とす', true], ['doTileDrops', 'ブロックが物を落とす', true], ['fireTick', '火が燃え広がる', true], ['fallDamage', '落ちるとダメージ', true], ['naturalRegen', '体力が自然に回復する', true], ['randomTickSpeed', '植物の育つ速さ', 3]];
export function newLevel(o: Partial<Level> & { name: string }): Level {
  const t = Date.now(); const rules: Record<string, any> = {}; for (const [k, , v] of RULES) rules[k] = v;
  return { id: 'w' + t.toString(36) + rint(1e6).toString(36), seed: rint(2147483647), seedText: '', kind: 'normal', mode: 0, hard: false, diff: 2, cheats: false, time: 600, age: 0, rain: 0, thunder: 0, raining: false, storm: false, rainT: 14000 + rint(60000), stormT: 60000 + rint(90000), spawn: null, blockNames: BLOCKS.map((b) => b.name), player: null, star: {}, awake: 0, created: t, played: t, ticks: 0, ver: 1, marks: [], transfer: [], gates: [], seen: {}, found: {}, ...o, rules: { ...rules, ...(o.rules || {}) } };
}
/** 描画なしで動かすときの代わり */
export const NULL_RENDER: any = { noMesh: true, opts: { fancy: true }, freeChunk() {}, upload() {}, dirtyVis: false };
/** 出発地点にしてよい土地と、えらばれやすさ */
const START_PLACES: Record<string, number> = { plains: 0, forest: 8, birch_forest: 8, sakura_hills: 12, flower_field: 8, taiga: 4, meadow: 0, maple_forest: 8, savanna: -4, onsen: 6 };
/** 木の一部。立つ場所をさがすとき、地面とみなさない */
const TREE = BLOCKS.map((b) => /_(log|leaves|mushroom_block)$|^(bamboo|mushroom_stem)$/.test(b?.name || ''));
const woodOf = (b: any) => { let n = 0; for (const t of b.trees || []) if (t[0] !== 'bamboo' && t[0] !== 'jbush' && t[0] !== 'bigshroom') n += t[1]; return Math.min(3, n); };

export class Game {
  r: any = NULL_RENDER; pool: Pool = null; store: WorldStore = null; level: Level = null; player: Player = null; world: World = null; spawner: Spawner = new Spawner(this);
  remap: Uint16Array = null; ui: any = null; audio: any = null; parts: any = null; maps: any = null; viewR = 8; simR = 6;
  trapPow = new Set<number>(); trip: any = null; bosses: Mob[] = []; flash = 0; shakeT = 0; fly2: { s: Stack; xp: number; x: number; y: number; z: number; t: number; to: any }[] = []; guide: any = null; saveT = 0; place = ''; placeT = 0; errN = 0; busy = false; lastErr = ''; warpLid = 0; sleepFade = 0;

  // ================================ 始める・終わる ================================
  async start(level: Level, store: WorldStore, pool: Pool, step?: (k: number, t: string) => void) {
    this.level = level; this.store = store; this.pool = pool; this.spawner = new Spawner(this); this.trapPow.clear(); this.bosses = []; this.errN = 0; this.guide = null; level.played = Date.now();
    this.remap = null; const old = level.blockNames || []; if (old.length !== BLOCKS.length || old.some((n, i) => BLOCKS[i].name !== n)) { const m = new Uint16Array(4096); for (let i = 0; i < 4096; i++) { const n = old[i]; m[i] = n ? (B as any)[n] ?? B.stone : i < BLOCKS.length && !old.length ? i : 0; } this.remap = m; level.blockNames = BLOCKS.map((b) => b.name); }
    for (const [k, , v] of RULES) if (level.rules[k] === undefined) level.rules[k] = v; level.star ||= {}; level.marks ||= []; level.transfer ||= []; level.gates ||= []; level.seen ||= {}; level.found ||= {};
    const p = (this.player = new Player()), d = level.player; let dim = 0; if (d) { p.load(d); dim = d.dim || 0; p.put(d.x, d.y, d.z); p.yaw = p.pyaw = d.yaw || 0; } else { p.mode = level.mode; p.canFly = p.mode === GM.CREATIVE || p.mode === GM.SPECTATOR; }
    if (level.hard) level.diff = 3;
    this.makeWorld(dim); if (!level.spawn) { step?.(0, '出発地点をさがしています'); await 0; level.spawn = this.findSpawn(); }
    if (!d) { p.put(level.spawn.x + 0.5, level.spawn.y, level.spawn.z + 0.5); }
    p.w = this.world; await this.ready(p.x, p.z, 2, step);
    if (!d) { const s = level.spawn; [s.x, s.y, s.z] = this.startSpot(s.x, s.z, s.y); p.put(s.x + 0.5, s.y + 0.01, s.z + 0.5); p.yaw = p.pyaw = this.openYaw(); if (level.bonus) this.bonusChest(); }
    this.enter(); if (p.hp <= 0) { p.deathT = 30; this.ui?.died?.(p, 'もう一度立ち上がろう'); }
  }
  makeWorld(dim: number) { const w = (this.world = new World(this, dim, this.level.seed, this.level.kind, this.pool)); w.viewR = this.viewR; w.simR = Math.min(this.simR, this.viewR); if (this.r) this.r.dirtyVis = true; return w; }
  /** まわりが読み込まれるのを待つ */
  async ready(x: number, z: number, r: number, step?: (k: number, t: string) => void, t?: string) {
    const w = this.world, t0 = performance.now(), names = ['ツミキアの大地', '灼熱界', '星界'];
    for (;;) { w.update(x, z, 24); const k = w.progress(r); step?.(k, t || names[w.dim] + 'をつくっています'); if (k >= 0.999 || (k > 0.6 && performance.now() - t0 > 25000) || performance.now() - t0 > 60000) break; await new Promise((q) => setTimeout(q, w.pool.ws.length ? 6 : 0)); if (this.world !== w) return; }
  }
  private enter() { const p = this.player, w = this.world; w.ents = w.ents.filter((e) => !e.isPlayer); w.ents.unshift(p); p.w = w; p.dead = false; p.portalCd = 40; this.bosses = []; if (w.dim === 2) this.starWorld(); if (this.level.raid && w.dim !== 0) this.level.raid = null; this.arrive(); }
  /** はじまりの場所を決める */
  /** 最初に立つ場所。なるべく近くで、平らで、まわりに木があり、竹やぶや海にとじこめられない所 */
  findSpawn(): { x: number; y: number; z: number } {
    const g: any = this.world.gen; if (this.level.kind !== 'normal') return { x: 0, y: g.heightAt(0, 0) + 1 || 73, z: 0 }; let best: any = null, bs = -1e9;
    for (let r = 0; r < 60; r++) {
      for (let k = 0; k < (r ? 10 : 1); k++) {
        const a = k * 0.6283 + r, x = Math.round(Math.cos(a) * r * 40) + 8, z = Math.round(Math.sin(a) * r * 40) + 8, b = BIOMES[g.biomeAt(x, z)]; if (isOcean(b.id)) continue;
        const h = g.heightAt(x, z), ok = b.name in START_PLACES; let f = 0; for (const [i, j] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) f += Math.abs(g.heightAt(x + i, z + j) - h);
        let s = (ok ? 100 + START_PLACES[b.name] : 0) - r * 2 - f * 3 - (h < 73 ? 60 : 0) - Math.max(0, h - 110);
        if (ok && s > bs - 24) { let w = 0, n = 0; for (const R of [16, 40]) for (let q = 0; q < 8; q++) { const c = BIOMES[g.biomeAt(Math.round(x + Math.cos(q * 0.7854) * R), Math.round(z + Math.sin(q * 0.7854) * R))]; if (isOcean(c.id) || c.name === 'bamboo_grove' || c.name === 'jungle') n += R < 20 ? 2 : 1; else w += woodOf(c); } s += Math.min(24, w * 0.8) - n * 5; }
        if (s > bs) { bs = s; best = { x, y: h + 1, z }; }
      }
      if (r >= 4 && bs > 96) break;
    }
    return best || { x: 0, y: 90, z: 0 };
  }
  standY(x: number, z: number): number { const w = this.world; for (let y = Math.min(254, w.topY(x, z) + 2); y > 1; y--) { const s = w.get(x, y - 1, z); if (SOLID[s >> 4] && !SOLID[w.get(x, y, z) >> 4] && !SOLID[w.get(x, y + 1, z) >> 4]) { const u = w.get(x, y, z) >> 4; return u === B.lava ? -1 : y; } } return -1; }
  /** 木の葉や幹を通りぬけて、自然の地面の高さを調べる */
  private ground(x: number, z: number): { y: number; sky: boolean } {
    const w = this.world; let sky = true; for (let y = Math.min(254, w.topY(x, z) + 2); y > 1; y--) { const s = w.get(x, y - 1, z), id = s >> 4; if (TREE[id]) { sky = false; continue; } if (id === B.water || id === B.lava) return null; if (!SOLID[id]) continue; const a = w.id(x, y, z); return FULLCUBE[s] && BLOCKS[id].group === 'nature' && !SOLID[a] && !SOLID[w.id(x, y + 1, z)] && a !== B.lava ? { y, sky } : null; } return null;
  }
  /** はじめに立つ所: 近くの、空が見えて動きやすい地面。なければ木の下の地面 */
  startSpot(X: number, Z: number, Y: number): [number, number, number] {
    let alt: [number, number, number] = null; for (let r = 0; r <= 14; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const x = X + i, z = Z + j, g = this.ground(x, z); if (!g) continue; let n = 0; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = this.ground(x + a, z + c); if (q && Math.abs(q.y - g.y) < 2 && !this.world.id(x + a, q.y + 1, z + c)) n++; } if (n < 3) continue; if (g.sky && !this.world.id(x, g.y + 1, z)) return [x, g.y, z]; alt ||= [x, g.y, z]; }
    if (alt) return alt; const y = this.standY(X, Z); return [X, y > 0 ? y : Y, Z];
  }
  /** いちばん遠くまで見える向き */
  private openYaw(): number { const p = this.player, w = this.world, y = Math.floor(p.y + 1.6); let best = 0, bd = -1; for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8; let d = 1; while (d < 48) { const id = w.id(Math.floor(p.x - Math.sin(a) * d), y, Math.floor(p.z - Math.cos(a) * d)); if (SOLID[id] || TREE[id]) break; d++; } if (d > bd) { bd = d; best = a; } } return best; }
  bonusChest() { const s = this.level.spawn, w = this.world; for (let r = 2; r < 8; r++) for (const [a, c] of [[r, 0], [0, r], [-r, 0], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]]) { const x = s.x + a, z = s.z + c, y = this.ground(x, z)?.y ?? this.standY(x, z); if (y < 1 || Math.abs(y - s.y) > 3) continue; w.set(x, y, z, st('chest', 1)); const b = w.be(x, y, z); if (b) { const l: [string, number][] = [['stone_axe', 1], ['stone_pickaxe', 1], ['oak_log', 6 + rint(5)], ['stick', 6], ['bread', 5], ['onigiri', 4], ['torch', 8], ['oak_sapling', 3], ['white_bed', 1]]; b.items ||= new Array(27).fill(null); for (const [i, n] of l) { let k = rint(27); while (b.items[k]) k = (k + 1) % 27; b.items[k] = mk(i, n); } } return; } }
  snapshot(): any { const p = this.player, L = this.level; const pd = { ...p.save(), dim: this.world.dim, y: p.y }; if (p.ride) pd.y = p.y + 0.4; const wh = this.whale(); if (wh) L.star.hp = wh.hp; return { ...L, player: JSON.parse(JSON.stringify(pd)) }; }
  async save(full = false): Promise<void> { if (!this.level || !this.world || this.busy) return; this.busy = true; try { this.world.saveAll(); const L = this.snapshot(); this.level.player = L.player; L.played = this.level.played = Date.now(); await dbPut('worlds', L.id, L); await this.maps?.save?.(); if (full) await this.store.flush(this.pool); } finally { this.busy = false; } }
  async stop() { await this.save(true); this.world.close(); await this.store.flush(this.pool); this.audio?.stopAll?.(); this.world = null; this.player = null; this.level = null; this.bosses = []; this.parts?.clear?.(); }

  // ================================ 1/20秒ごとの進行 ================================
  tick() {
    const w = this.world, p = this.player, L = this.level; if (!w || this.trip) return; resetBudget(); L.age++; L.ticks++;
    if (L.rules.doDaylightCycle !== false) L.time++; this.weather(); if (this.flash > 0) this.flash = Math.max(0, this.flash - 0.09); if (this.shakeT > 0) this.shakeT--;
    const R = (w.simR * 16 + 8) ** 2;
    for (let i = 0; i < w.ents.length; i++) {
      const e = w.ents[i]; if (e.dead) continue; if (!e.isPlayer) { const dx = e.x - p.x, dz = e.z - p.z; if (dx * dx + dz * dz > R && !(e as any).owner && e.type !== 'hoshikui') { if ((e as any).despawn && e.age % 20 === 0) (e as any).despawn(); e.age++; continue; } }
      try { e.tick(); } catch (x) { this.fail(e.type, x); if (!e.isPlayer) e.dead = true; }
    }
    if (p.using) try { usingTick(p); } catch (x) { this.fail('using', x); }
    for (const e of w.ents) if (e.ride && !e.dead) { const v = e.ride, q = v.seatPos(v.riders.indexOf(e), e); e.x = q[0]; e.y = q[1]; e.z = q[2]; }
    if (w.ents.some((e) => e.dead && !e.isPlayer)) { for (const e of w.ents) if (e.dead && !e.isPlayer) { for (const r of e.riders.slice()) r.dismount(); if (e.ride) e.dismount(); } w.ents = w.ents.filter((e) => !e.dead || e.isPlayer); }
    try { w.tick(); } catch (x) { this.fail('world', x); }
    try { this.spawner.tick(w); } catch (x) { this.fail('spawn', x); }
    this.sleeping(); if (L.age % 20 === 0) this.second(); if (L.raid) { if (w.dim !== 0 || !tickRaid(this, w, L.raid)) L.raid = null; }
    for (const f of this.fly2) f.t++; if (this.fly2.length) this.fly2 = this.fly2.filter((f) => f.t < 4);
    if (L.age % 5 === 0) this.bosses = w.ents.filter((e: any) => (e.spec?.cat === 'boss') && !e.dead) as Mob[];
    if (++this.saveT >= 900) { this.saveT = 0; if (this.store) this.save(); }
  }
  fail(where: string, x: any) { this.lastErr = where + ': ' + (x?.stack || x); if (this.errN++ < 20) console.error('エラー', where, x); }
  private second() {
    const p = this.player, w = this.world, L = this.level; const x = Math.floor(p.x), z = Math.floor(p.z), cx = x >> 4, cz = z >> 4;
    // 場所の発見
    for (const s of structuresNear(w.gen, cx, cz) as any[]) { if (x < s.x0 - 4 || x > s.x1 + 4 || z < s.z0 - 4 || z > s.z1 + 4 || (s.under && p.y > w.topY(x, z) - 3) || (w.dim && Math.abs(p.y - s.y) > 40)) continue; const k = w.dim + ':' + s.type + ':' + s.x + ',' + s.z; if (!L.found[k]) { L.found[k] = 1; if (PLACE_JA[s.type] && !p.spectator) { this.ui?.title?.(PLACE_JA[s.type], 'を見つけた'); this.sound('discover', p.x, p.y, p.z, 0.5, 1); if (PLACE_AW[s.type]) this.award(PLACE_AW[s.type]); } } if (s.type === 'village' && p.has('omen') && !L.raid && L.diff > 0 && w.near(p.x, p.y, p.z, 48, (e) => e.type === 'donguri').length) { const a = p.amp('omen'); p.delFx('omen'); L.raid = startRaid(this, w, s.x, w.surface(s.x, s.z), s.z, a); } }
    const b = BIOMES[w.biome(x, z)]; if (b && !L.seen[b.name]) { L.seen[b.name] = 1; if (L.age > 60) this.ui?.place?.(b.ja, true); this.place = b.name; } else if (b && this.place !== b.name) { if (++this.placeT > 2) { this.place = b.name; this.placeT = 0; this.ui?.place?.(b.ja, false); } } else this.placeT = 0;
    if (w.dim === 0 && Math.hypot(p.x - L.spawn.x, p.z - L.spawn.z) > 2000) this.award('far'); if (w.dim === 0 && p.y < 6 && !p.spectator) this.award('deep'); if (w.dim === 0 && p.y > 160 && p.ground) this.award('peak'); if (p.eq.slice(2).some((s) => s && s.i.startsWith('iron_'))) this.award('armor');
    if (this.guide && (this.guide.dim !== w.dim || p.dist2d(this.guide) < 24 || --this.guide.t <= 0)) this.guide = null;
    if (w.dim === 2 && !this.whale() && !L.star.dead && w.loaded(0, 0) && w.getChunk(0, 0)?.state === 1) this.starWorld();
    if (Math.random() < 0.02 && w.dim === 0 && p.y < 40 && !w.bright(x, Math.floor(p.ey), z)) this.audio?.cave?.();
  }
  weather() {
    const L = this.level; if (L.rules.doWeatherCycle !== false) { if (--L.rainT <= 0) { L.raining = !L.raining; L.rainT = L.raining ? 9000 + rint(9000) : 14000 + rint(130000); } if (--L.stormT <= 0) { L.storm = !L.storm; L.stormT = L.storm ? 4000 + rint(10000) : 40000 + rint(130000); } }
    L.rain = clamp(L.rain + (L.raining ? 0.01 : -0.01), 0, 1); L.thunder = clamp(L.thunder + (L.raining && L.storm ? 0.01 : -0.01), 0, 1);
    const w = this.world; if (w.dim === 0 && L.thunder > 0.9 && rint(1400) === 0) { const p = this.player, x = Math.floor(p.x + rfloat(-70, 70)), z = Math.floor(p.z + rfloat(-70, 70)); if (w.loaded(x, z) && BIOMES[w.biome(x, z)].rain) { let X = x, Z = z, y = w.topY(x, z); const rod = w.near(x, y, z, 24, (e: any) => e.living && e.y >= w.topY(Math.floor(e.x), Math.floor(e.z)) - 1 && chance(0.4))[0]; if (rod) { X = Math.floor(rod.x); Z = Math.floor(rod.z); y = Math.floor(rod.y); } this.lightning(w, X + 0.5, y, Z + 0.5); } }
  }
  setWeather(k: 'clear' | 'rain' | 'thunder', t = 12000) { const L = this.level; L.raining = k !== 'clear'; L.storm = k === 'thunder'; L.rainT = t; L.stormT = t; }
  private sleeping() { const p = this.player, L = this.level; if (!p.bed) { this.sleepFade = Math.max(0, this.sleepFade - 0.05); return; } this.sleepFade = Math.min(1, p.sleepT / 90); if (p.sleepT < 100) return; if (L.rules.doDaylightCycle !== false) L.time = Math.ceil(L.time / 24000) * 24000; if (L.rain > 0) this.setWeather('clear', 14000 + rint(100000)); L.awake = 0; p.wake(true); p.stat('slept'); this.sleepFade = 1; this.ui?.place?.(`${Math.floor(L.time / 24000) + 1}日目の朝`, true); this.save(); }

  // ================================ 時刻と空 ================================
  get dayT() { return this.level.time % 24000; } get day() { return Math.floor(this.level.time / 24000); }
  isNight() { const t = this.dayT; return this.world.dim === 0 && t > 12600 && t < 23400; }
  skyDark(): number { if (!this.world || this.world.dim !== 0) return 0; const L = this.level, d = dayLight(L.time % 24000) * (1 - L.rain * 0.3125) * (1 - L.thunder * 0.3125); return Math.floor((1 - d) * 11); }
  rainAt(x: number, y: number, z: number): boolean { const w = this.world; return w.dim === 0 && this.level.rain > 0.2 && w.topY(x, z) <= y && BIOMES[w.biome(x, z)]?.rain === 1 && y < 175; }

  // ================================ 音・見た目・知らせ ================================
  sound(n: string, x: number, y: number, z: number, vol = 1, pitch = 1) { this.audio?.play(n, x, y, z, vol, pitch); }
  fx(k: string, x: number, y: number, z: number, ...a: any[]) { this.parts?.emit(k, x, y, z, a); }
  toast(t: string) { this.ui?.toast?.(t); } vibrate(ms: number) { this.ui?.vibrate?.(ms); } shake(n: number) { this.shakeT = Math.max(this.shakeT, n); }
  blockSound(w: World, k: 'hit' | 'place' | 'break' | 'step', s: number, x: number, y: number, z: number, v = 1) { const m = BLOCKS[s >> 4].mat || 'stone'; this.sound(k + '_' + m, x + 0.5, y + 0.5, z + 0.5, (k === 'hit' ? 0.35 : k === 'step' ? 0.26 : 0.9) * v, k === 'hit' ? 0.6 : 0.9 + Math.random() * 0.15); }
  breakFx(w: World, x: number, y: number, z: number, s: number) { this.blockSound(w, 'break', s, x, y, z); this.fx('break', x, y, z, s); }
  award(id: string) { const p = this.player, a = AW[id]; if (!p || !a || p.done[id] || p.spectator) return; p.done[id] = Date.now(); this.ui?.award?.(a); if (AWARDS.every((q) => q.id === 'all' || p.done[q.id])) this.award('all'); }
  hurtFx(e: Living, k: string, n: number) { if (e.isPlayer) { this.ui?.hurt?.(n, k); this.vibrate(Math.min(120, 30 + n * 8)); } }
  onTotem(e: Living) { if (e.isPlayer) this.ui?.totem?.(); }
  gotItem(i: string) { const p = this.player; if (!p.seenRecipes.has(i)) { p.seenRecipes.add(i); const n = RECIPES.reduce((a, r) => a + (r.ing.some((q) => q && q === i) ? 1 : 0), 0); if (n) this.ui?.recipes?.(n, i); } if (GOT[i]) this.award(GOT[i]); if (i.endsWith('_log')) this.award('wood'); if (i === 'kusanagi') this.award('yamata'); }
  ate(i: string) { const p = this.player; p.stats['e:' + i] = (p.stats['e:' + i] || 0) + 1; let n = 0; for (const k in p.stats) if (k.startsWith('e:')) n++; if (n >= 20) this.award('feast'); }
  mined(n: string, x: number, y: number, z: number) {} placed(n: string, x: number, y: number, z: number) {}
  killed(m: Mob, by: Entity) { const p = this.player; if (m.spec.cat === 'hostile') { this.award('hunt'); let n = 0; for (const k in p.stats) if (k.startsWith('k:') && SPEC[k.slice(2)]?.cat === 'hostile') n++; if (n >= 15) this.award('hunter'); } }
  frameAt(w: World, x: number, y: number, z: number): number { const f: any = w.ents.find((e: any) => e.type === 'item_frame' && !e.dead && e.bx === x && e.by === y && e.bz === z && e.s); return f ? f.rot + 1 : 0; }
  isWoodDoor(s: number) { const b = BLOCKS[s >> 4]; return b.shape === Shape.DOOR && b.name !== 'iron_door'; }

  // ================================ 出す・落とす ================================
  drop(w: World, x: number, y: number, z: number, s: Stack, spread = 1): ItemEnt { if (!s || s.n <= 0 || !ITEM[s.i] || !w.loaded(Math.floor(x), Math.floor(z))) return null; const e = new ItemEnt(); e.s = copy(s); e.put(x + rfloat(-0.12, 0.12) * spread, y, z + rfloat(-0.12, 0.12) * spread); e.vx = rfloat(-0.1, 0.1) * spread; e.vy = 0.2 * spread; e.vz = rfloat(-0.1, 0.1) * spread; w.add(e); return e; }
  toss(p: Player, s: Stack) { if (!s) return; const e = this.drop(p.w, p.x, p.ey - 0.3, p.z, s, 0); if (!e) return; const [lx, ly, lz] = p.look(), a = Math.random() * 6.28, q = Math.random() * 0.02; e.vx = lx * 0.3 + Math.cos(a) * q; e.vy = ly * 0.3 + 0.1; e.vz = lz * 0.3 + Math.sin(a) * q; e.delay = 40; e.thrower = p; p.stat('dropped', s.n); }
  dropXp(w: World, x: number, y: number, z: number, n: number) { n = Math.floor(n); let k = 0; while (n > 0 && k++ < 40) { let v = 1; for (const q of [617, 307, 149, 73, 37, 17, 7, 3]) if (n >= q) { v = q; break; } n -= v; const e: any = create('xp', {}); e.n = v; e.put(x + rfloat(-0.2, 0.2), y, z + rfloat(-0.2, 0.2)); e.vx = rfloat(-0.1, 0.1); e.vy = rfloat(0.05, 0.25); e.vz = rfloat(-0.1, 0.1); w.add(e); } }
  collect(e: any, p: Entity) { this.fly2.push({ s: e.type === 'xp' ? null : e.s || e.item || e.st, xp: 0, x: e.x, y: e.y, z: e.z, t: 0, to: p }); }
  spawn(w: World, type: string, x: number, y: number, z: number, d: any = {}): any {
    if (!w.loaded(Math.floor(x), Math.floor(z))) return null; const e: any = create(type, d); if (!e) { console.warn('生き物なし: ' + type); return null; } e.put(x, y, z); w.add(e); if (d.yaw !== undefined) e.yaw = e.pyaw = d.yaw;
    if (e.spec) { if (d.natural === undefined && e.spec.cat !== 'boss') e.keep = e.persist = e.persist || e.spec.cat !== 'ambient'; setupMob(e, d, !!d.natural); if (d.natural && e.spec.cat === 'animal') e.persist = true; if (e.spec.cat === 'hostile' && !d.natural && !d.keep) e.keep = false; } else if (e.load) { e.load({ x, y, z, ...d }); e.init?.(d); }
    return e;
  }
  trySpawn(w: World, t: string, x: number, y: number, z: number, sp: boolean) { return trySpawn(this, w, t, x, y, z, sp); }
  loadEnts(w: World, es: any[], isNew: boolean, c: any) {
    for (const d of es) { try {
      if (!MAKE[d.type]) { console.warn('生き物なし: ' + d.type); continue; }
      if (isNew) { const q = { ...d }; delete q.x; delete q.y; delete q.z; if (q.home === true) q.home = [Math.floor(d.x), Math.floor(d.y), Math.floor(d.z)]; if (SPEC[d.type]) { const hos = SPEC[d.type].cat === 'hostile'; if (hos && this.level.diff === 0) continue; q.natural = true; const e = this.spawn(w, d.type, d.x, d.y, d.z, q); if (e) { e.yaw = e.pyaw = e.hyaw = e.bodyYaw = (hash2(d.x | 0, d.z | 0, 7) % 628) / 100; if (hos && (d.keep || ['ryuhei', 'homusha', 'mogura', 'hakogai', 'yakushi', 'sanzoku'].includes(d.type))) { e.keep = e.persist = true; } if (e.spec.cat !== 'ambient' && !hos) e.persist = true; } } else this.spawn(w, d.type, d.x, d.y, d.z, q); }
      else this.revive(w, d);
    } catch (x) { this.fail('loadEnts ' + d.type, x); } } void c;
  }
  revive(w: World, d: any): any { if (d.type === 'hoshikui' && this.whale()) return null; const e: any = create(d.type, d); if (!e) return null; w.add(e); e.loadBase(d); if (e.spec) { setupMob(e, { vr: 0, col: 0, sz2: 1, ...d }, false); e.loadBase(d); e.vr = d.vr || 0; e.col = d.col || 0; if (!d.eq) e.eq = new Array(6).fill(null); e.persist = true; e.hyaw = e.bodyYaw = e.phyaw = e.pbody = e.yaw; } return e; }

  // ================================ 爆発・雷 ================================
  explode(w: World, x: number, y: number, z: number, p: number, o: any = {}) { Rules.explode(w, x, y, z, p, o); const d = this.player.dist({ x, y, z }); if (d < 40) this.shake(Math.max(2, Math.round((1 - d / 40) * 14))); if (d < 16) this.vibrate(150); }
  falling(w: World, x: number, y: number, z: number, s: number) { if (w.get(x, y, z) !== s) return; w.set(x, y, z, 0); const e: any = create('falling', {}); e.s = s; e.put(x + 0.5, y, z + 0.5); w.add(e); }
  primed(w: World, x: number, y: number, z: number, fuse: number, by: any) { const e: any = create('primed', {}); e.fuse = fuse; e.by = by || null; e.put(x, y, z); e.vy = 0.2; const a = Math.random() * 6.28; e.vx = -Math.sin(a) * 0.02; e.vz = -Math.cos(a) * 0.02; w.add(e); return e; }
  lightning(w: World, x: number, y: number, z: number, show = false) {
    const b: any = create('bolt', {}); b.put(x, y, z); w.add(b); const d = this.player.dist({ x, y, z }); if (this.player.w === w && w.dim === 0) this.flash = Math.max(this.flash, clamp(1.2 - d / 160, 0.25, 1)); this.sound('thunder', x, y, z, 12, 0.8 + Math.random() * 0.2); if (d < 30) this.sound('thunder_near', x, y, z, 2, 1); if (show) return;
    if (this.level.diff >= 2 && this.level.rules.fireTick !== false) { Rules.setFire(w, Math.floor(x), Math.floor(y), Math.floor(z)); for (let k = 0; k < 3; k++) Rules.setFire(w, Math.floor(x) + rint(3) - 1, Math.floor(y) + rint(3) - 1, Math.floor(z) + rint(3) - 1); }
    for (const e of w.near(x, y + 1, z, 3.6, (q) => q !== b) as any[]) { if (e.type === 'bakudake') { e.charged = true; continue; } if (e.type === 'uribo') { const m = this.spawn(w, 'mogura', e.x, e.y, e.z, {}); if (m) e.dead = true; continue; } if (e.type === 'keushi') { e.vr ^= 1; } if (e.type === 'donguri' && !e.baby && this.level.diff > 0) { const m = this.spawn(w, 'yakushi', e.x, e.y, e.z, { keep: true }); if (m) e.dead = true; continue; } if (e.type === 'item') continue; e.hurt?.(5, 'fire'); if (!e.fireproof) e.fire = Math.max(e.fire, 160); }
  }

  // ================================ 移動・別世界 ================================
  teleport(p: Living, x: number, y: number, z: number, force = false): boolean { const w = p.w, q = p.width / 2; if (!w.loaded(Math.floor(x), Math.floor(z))) return false; const b = (Y: number): any => [x - q, Y + 0.01, z - q, x + q, Y + p.h, z + q]; let Y = y, ok = !w.hits(b(Y)); if (!ok) for (let k = 1; k < (force ? 4 : 2) && !ok; k++) { Y = Math.floor(y) + k; ok = !w.hits(b(Y)); } if (!ok && !force) return false; this.fx('warp', p.x, p.y + 1, p.z, 20); this.sound('warp', p.x, p.y, p.z, 0.8, 1); if (p.ride) p.dismount(); p.put(x, Y, z); p.vx = p.vy = p.vz = 0; p.fall = 0; this.fx('warp', x, Y + 1, z, 20); this.sound('warp', x, Y, z, 0.8, 1.1); return true; }
  inGate(e: Entity, x: number, y: number, z: number) {
    if (e.portalCd > 0) { if (e.portalCd < 20) e.portalCd = 20; return; } const p: any = e; if (e.isPlayer) { if (p.gateAge === e.age) return; p.gateAge = e.age; e.portalT += 1; this.gateT = e.portalT; this.gateAt = e.age; if (e.portalT >= (p.creative ? 6 : 80)) { e.portalT = 0; this.useGate(x, y, z); } return; }
    if (e.ghost && e.type !== 'item') return; if ((e as any).spec?.cat === 'boss' || e.ride || e.riders.length) return; const to = this.world.dim === 0 ? 1 : 0, k = to ? 0.125 : 8, d = e.save(); if (!d) return; this.level.transfer.push({ dim: to, x: x * k, z: z * k, d }); if (this.level.transfer.length > 60) this.level.transfer.shift(); e.dead = true;
  }
  gateT = 0; gateAt = 0;
  useGate(x: number, y: number, z: number) {
    const w = this.world, to = w.dim === 0 ? 1 : 0, k = to ? 0.125 : 8; let X = Math.floor(x * k), Z = Math.floor(z * k), Y = y; this.noteGate(w.dim, x, y, z);
    // 覚えている門のうち、いちばん近いものへ
    let bd = to ? 25 : 200; for (const g of this.level.gates) if (g.dim === to) { const d = Math.hypot(g.x - X, g.z - Z); if (d < bd) { bd = d; X = g.x; Z = g.z; Y = g.y; } } this.travel(to, X, Y, Z, 'gate'); this.award('ember');
  }
  noteGate(dim: number, x: number, y: number, z: number) { const l = this.level.gates; if (l.some((g) => g.dim === dim && Math.abs(g.x - x) < 5 && Math.abs(g.z - z) < 5 && Math.abs(g.y - y) < 6)) return; l.push({ dim, x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) }); if (l.length > 200) l.shift(); }
  inStarGate(e: Entity, x: number, y: number, z: number) { if (!e.isPlayer) { if (e.type === 'item') return; return; } if (e.portalCd > 0 || this.trip) { e.portalCd = Math.max(e.portalCd, 10); return; } if (this.world.dim === 2) { if (!this.level.ended) { this.level.ended = true; this.ui?.ending?.(); } this.travel(0, 0, 0, 0, 'home'); } else { this.award('star'); this.travel(2, 100, STAR_Y + 1, 0, 'star'); } }
  /** 別の世界へ */
  async travel(dim: number, x: number, y: number, z: number, how: string) {
    if (this.trip) return; const p = this.player, old = this.world; this.trip = { dim, how }; if (p.ride) p.dismount(); p.hook = null; p.using = null; p.dig = null;
    try {
      if (how === 'home') { const s = this.homeSpot(); x = s.x; y = s.y; z = s.z; }
      const same = dim === old.dim; this.ui?.loading?.(0, ''); if (!same) { old.ents = old.ents.filter((e) => !e.isPlayer); old.close(); this.parts?.clear?.(); this.makeWorld(dim); }
      const w = this.world; p.w = w; await this.ready(x, z, 2, (k, t) => this.ui?.loading?.(k, t)); if (this.world !== w) return;
      let q: [number, number, number] = [x + 0.5, y, z + 0.5]; if (how === 'gate') q = await this.arriveGate(x, y, z); else if (how === 'star') q = this.starPad(x, y, z); else if (how === 'home') q = this.respawnSpot(x, y, z); else if (how === 'top') { const Y = this.standY(x, z); q[1] = Y > 0 ? Y : y; }
      p.put(q[0], q[1] + 0.01, q[2]); p.vx = p.vy = p.vz = 0; p.fall = 0; p.portalT = 0; if (same) p.portalCd = 40; else this.enter(); p.portalCd = 60; w.update(p.x, p.z, 30); this.sound(how === 'home' ? 'warp' : 'travel', p.x, p.y, p.z, 0.6, 1);
    } catch (x) { this.fail('travel', x); } finally { this.trip = null; this.ui?.loading?.(-1, ''); }
  }
  /** 着いた先の門をさがす。無ければ作る */
  async arriveGate(x: number, y: number, z: number): Promise<[number, number, number]> {
    const w = this.world; let best: number[] = null, bd = 1e9; const R = w.dim ? 24 : 128; for (const c of w.chunks.values()) { if (Math.abs(c.cx * 16 + 8 - x) > R + 8 || Math.abs(c.cz * 16 + 8 - z) > R + 8) continue; for (let i = 0; i < 65536; i++) if (c.blocks[i] >> 4 === B.gate) { const X = c.cx * 16 + (i & 15), Y = i >> 8, Z = c.cz * 16 + ((i >> 4) & 15), d = (X - x) ** 2 + (Z - z) ** 2 + (Y - y) ** 2 * 0.25; if (d < bd) { bd = d; best = [X, Y, Z, c.blocks[i] & 1]; } } }
    if (best) { let [X, Y, Z] = best; while (w.get(X, Y - 1, Z) >> 4 === B.gate) Y--; this.noteGate(w.dim, X, Y, Z); return [X + 0.5, Y, Z + 0.5]; }
    this.level.gates = this.level.gates.filter((g) => !(g.dim === w.dim && Math.hypot(g.x - x, g.z - z) < 6));
    // 置けそうな所: 4x3の床と、上に4マスの空き
    let q: number[] = null; bd = 1e9; const lo = w.dim ? 33 : 60, hi = w.dim ? 110 : 200;
    for (let dx = -14; dx <= 14; dx++) for (let dz = -14; dz <= 14; dz++) { const X = x + dx, Z = z + dz; let air = 0; for (let Y = hi; Y >= lo; Y--) { const s = w.get(X, Y, Z); if (!s) { air++; continue; } if (air >= 5 && SOLID[s >> 4] && FULLCUBE[s]) { const d = dx * dx + dz * dz + (Y + 1 - y) ** 2 * (w.dim ? 0.3 : 0.02); if (d < bd) { let ok = true; for (let a = -1; a <= 2 && ok; a++) for (let c = -1; c <= 1 && ok; c++) { const f = w.get(X + a, Y, Z + c); if (!SOLID[f >> 4] || f >> 4 === B.magma) ok = false; for (let k = 1; k < 5 && ok; k++) if (SOLID[w.get(X + a, Y + k, Z + c) >> 4] || w.get(X + a, Y + k, Z + c) >> 4 === B.lava || w.get(X + a, Y + k, Z + c) >> 4 === B.water) ok = false; } if (ok) { bd = d; q = [X, Y + 1, Z]; } } } air = 0; } }
    let made = false; if (!q) { q = [x, clamp(y, lo + 5, hi - 10), z]; if (w.dim === 0) { const Y = w.surface(x, z); q[1] = clamp(Y, 73, 200); } made = true; } const [X, Y, Z] = q, O = st('obsidian');
    for (let a = -1; a <= 2; a++) for (let c = -1; c <= 1; c++) for (let k = -1; k < 4; k++) { const edge = c === 0 && (a === -1 || a === 2 || k === -1 || k === 3); if (edge) w.set(X + a, Y + k, Z + c, O); else if (k === -1) { if (made || !SOLID[w.get(X + a, Y + k, Z + c) >> 4]) w.set(X + a, Y + k, Z + c, O); } else if (made || c !== 0) { if (w.get(X + a, Y + k, Z + c)) w.set(X + a, Y + k, Z + c, 0); } }
    for (let a = 0; a <= 1; a++) for (let k = 0; k < 3; k++) w.set(X + a, Y + k, Z, B.gate << 4, 0); this.noteGate(w.dim, X, Y, Z); return [X + 0.5, Y, Z + 0.5];
  }
  starPad(x: number, y: number, z: number): [number, number, number] { const w = this.world; for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) { w.set(x + a, y - 1, z + c, st('obsidian')); for (let k = 0; k < 4; k++) if (w.get(x + a, y + k, z + c)) w.set(x + a, y + k, z + c, 0); } this.player.yaw = this.player.pyaw = Math.PI / 2; return [x + 0.5, y, z + 0.5]; }
  /** 送られていた生き物や物を出す */
  private arrive() { const L = this.level, w = this.world; if (!L.transfer.length) return; const l = L.transfer.filter((t) => t.dim === w.dim); L.transfer = L.transfer.filter((t) => t.dim !== w.dim); const p = this.player; for (const t of l) { if (Math.hypot(t.x - p.x, t.z - p.z) > 60) { L.transfer.push(t); continue; } const e = this.revive(w, { ...t.d, x: p.x + rfloat(-0.4, 0.4), y: p.y + 0.1, z: p.z + rfloat(-0.4, 0.4) }); if (e) e.portalCd = 300; } }
  homeSpot() { const p = this.player, s = p.spawn; return s && s.dim === 0 ? { x: s.x, y: s.y, z: s.z, bed: true } : { ...this.level.spawn, bed: false }; }
  respawnSpot(x: number, y: number, z: number): [number, number, number] {
    const w = this.world, p = this.player; if (p.spawn) { const s = w.get(p.spawn.x, p.spawn.y, p.spawn.z); if (SHAPE[s >> 4] === Shape.BED) { const o = [p.x, p.y, p.z]; p.standNear(p.spawn.x, p.spawn.y, p.spawn.z); const q: [number, number, number] = [p.x, p.y, p.z]; void o; return q; } this.toast('寝床がなくなっていたので、はじまりの場所に戻った'); p.spawn = null; }
    const L = this.level.spawn; if (Math.abs(x - L.x) > 60 || Math.abs(z - L.z) > 60) return [L.x + 0.5, L.y, L.z + 0.5]; const id = (d: number) => w.id(L.x, L.y + d, L.z); if (SOLID[id(-1)] && !SOLID[id(0)] && !SOLID[id(1)] && id(0) !== B.lava) return [L.x + 0.5, L.y, L.z + 0.5]; const q = this.startSpot(L.x, L.z, L.y); return [q[0] + 0.5, q[1], q[2] + 0.5];
  }
  // ================================ 倒れる・よみがえる ================================
  /** 湧き出し口の中で回る生き物の形 */
  modelOf(n: string) { return SPEC[n]?.model; }
  playerDied(p: Player, kind: string, by: any) {
    (p as any).lv0 = p.lv;
    const L = this.level, w = p.w; const who = by ? (by.isPlayer ? '自分' : by.owner?.nm || by.nm || SPEC[by.type]?.ja || '何か') : ''; const M: Record<string, string> = { fall: '高いところから落ちた', fire: '火にのまれた', lava: '溶岩に落ちた', drown: 'おぼれてしまった', starve: '空腹で力つきた', void: '世界の外へ落ちた', magic: 'ふしぎな力にたおれた', wither: '衰弱してたおれた', poison: '毒にやられた', suffocate: '壁に埋まって息ができなかった', fly: '勢いよく壁にぶつかった', kill: '世界からはずれた', explode: '爆発に巻きこまれた', cactus: 'サボテンに刺さった', freeze: '雪の中でこごえてしまった', berry: '茂みのとげに刺さった', anvil: '金床の下じきになった', sonic: '衝撃波にたおれた', thorns: 'いばらに刺された' };
    p.deathMsg = by ? `${who}に${kind === 'explode' ? 'ばくはされた' : kind === 'arrow' || kind === 'shot' ? '撃たれた' : 'たおされた'}` : M[kind] || '力つきた'; p.stat('deaths'); L.dead = { x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z), dim: w.dim, t: L.age }; p.using = null; p.dig = null; p.hook = null; if (p.bed) p.bed = null;
    if (!L.rules.keepInventory && !p.creative) { for (let k = 0; k < 36; k++) { const s = p.inv[k]; if (s && !elv(s, 'vanishing')) this.scatter(w, p, s); p.inv[k] = null; } for (let k = 1; k < 6; k++) { const s = p.eq[k]; if (s && !elv(s, 'vanishing')) this.scatter(w, p, s); p.eq[k] = null; } this.dropXp(w, p.x, p.y + 0.5, p.z, Math.min(100, p.lv * 7)); p.lv = 0; p.xp = 0; p.xpTotal = 0; p.invDirty = true; }
    this.sound('death', p.x, p.y, p.z, 1, 1); this.vibrate(300); this.ui?.died?.(p, p.deathMsg);
  }
  private scatter(w: World, p: Player, s: Stack) { const e = this.drop(w, p.x, Math.max(1, p.y + 0.6), p.z, s, 0); if (e) { const a = Math.random() * 6.28, q = Math.random() * 0.35; e.vx = Math.cos(a) * q; e.vz = Math.sin(a) * q; e.vy = 0.2; e.delay = 40; e.life = 24000; } }
  async respawn() { const p = this.player, L = this.level; if (this.trip) return; if (L.hard) { p.mode = GM.SPECTATOR; p.canFly = true; } p.hp = p.maxHp; p.deathT = 0; p.dead = false; p.food = 20; p.sat = 5; p.exh = 0; p.fire = 0; p.air = 300; p.fall = 0; p.fx.clear(); p.fxDirty = true; p.absorb = 0; p.arrows = 0; p.hurtT = 0; p.glide = p.swim = false; if (L.hard) { this.ui?.loading?.(-1, ''); return; } const s = this.homeSpot(); p.hurtT = 40; await this.travel(0, s.x, s.y, s.z, 'home'); p.hurtT = 40; }
  setMode(m: GM) { const p = this.player; p.mode = m; p.canFly = m === GM.CREATIVE || m === GM.SPECTATOR; if (!p.canFly) p.flying = false; if (m === GM.SPECTATOR) { p.flying = true; if (p.ride) p.dismount(); } p.noClip = m === GM.SPECTATOR; p.ghost = m === GM.SPECTATOR; if (m === GM.CREATIVE) { p.fire = 0; p.hp = p.max(); p.food = 20; } p.invDirty = true; this.level.mode = m; }

  // ================================ 星界の主 ================================
  whale(): Whale { return this.world?.ents.find((e) => e.type === 'hoshikui' && !e.dead) as Whale; }
  starWorld() { const L = this.level, w = this.world; if (L.star.dead || this.whale() || !w.loaded(0, 0)) return; const e = this.spawn(w, 'hoshikui', 0, 100, 30, {}); if (e) { e.persist = false; if (L.star.hp) e.hp = L.star.hp; } }
  gateRing(on: boolean) { const w = this.world, y = STAR_Y + 7; for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) { const d = a * a + c * c; if (d <= 9 && d > 0) { const s = w.get(a, y, c) >> 4; if (on ? !s : s === B.star_gate) w.set(a, y, c, on ? B.star_gate << 4 : 0, 0); } } }
  whaleDead(m: Mob) { const L = this.level, w = this.world, first = !L.star.first; L.star = { dead: true, first: true, n: (L.star.n || 0) + 1 }; this.gateRing(true); if (first) { w.set(0, STAR_Y + 11, 0, st('whale_egg')); this.dropXp(w, 0, STAR_Y + 14, 0, 6000); } this.award('whale'); this.ui?.title?.('星喰いをしずめた', '帰り道の門がひらいた'); this.sound('raid_win', 0, STAR_Y + 10, 0, 6, 0.8); for (let k = 0; k < 24; k++) this.fx('firework', rfloat(-20, 20), STAR_Y + 25 + rfloat(0, 12), rfloat(-20, 20), [[0xc8a0ff], [0xffe08a], [0x8ae0ff]][k % 3], 1); void m; this.save(); }
  crystalPlaced(w: World, x: number, y: number, z: number) { if (w.dim !== 2 || !this.level.star.dead) return; const Y = STAR_Y + 8, at = [[3, 0], [-3, 0], [0, 3], [0, -3]]; const l = at.map(([a, c]) => w.ents.find((e) => e.type === 'star_crystal' && !e.dead && Math.abs(e.x - a - 0.5) < 0.8 && Math.abs(e.z - c - 0.5) < 0.8 && Math.abs(e.y - Y) < 2)); if (!l.every((e) => e)) return; for (const e of l) e.dead = true; this.explode(w, 0.5, Y + 3, 0.5, 0.1, { blocks: false }); this.gateRing(false); for (const e of w.ents) if (e.type === 'star_crystal') e.dead = true; for (const q of STAR_PILLAR(this.level.seed)) { if (!w.loaded(q.x, q.z)) continue; const e: any = new StarCrystal(); e.put(q.x + 0.5, q.h + 2, q.z + 0.5); w.add(e); } this.level.star.dead = false; this.level.star.hp = 0; this.starWorld(); this.toast('星喰いクジラがよみがえった!'); void x; void y; void z; }
  crystalDead(e: Entity, by: any) { const m = this.whale(); if (m && m.healBy === e) { m.healBy = null; m.hurt(10, 'magic', this.player); } void by; }
  bossDown(k: string) { this.ui?.title?.(k === 'yamata' ? 'ヤマタをしずめた' : '勝利', ''); this.save(); }
  summonYamata(w: World, x: number, y: number, z: number) { if (this.level.diff === 0) { this.toast('平和な世界では大蛇は現れない'); return; } if (w.ents.some((e) => e.type === 'yamata' && !e.dead)) { this.toast('大蛇はすでに目覚めている'); return; } for (let k = 0; k < 40; k++) { const a = Math.random() * 6.28, d = 8 + rint(8), X = Math.floor(x + Math.cos(a) * d), Z = Math.floor(z + Math.sin(a) * d), Y = w.surface(X, Z); if (Math.abs(Y - y) > 10) continue; const e = this.spawn(w, 'yamata', X + 0.5, Y + 0.1, Z + 0.5, {}); if (e) { e.hp = 1; this.setWeather('thunder', 6000); for (let q = 0; q < 5; q++) this.lightning(w, X + rfloat(-6, 6), Y, Z + rfloat(-6, 6), true); this.ui?.title?.('ヤマタノオロチ', '八つ首の大蛇がめざめた'); return; } } this.toast('広い場所が必要だ'); }

  // ================================ 道具の働き ================================
  throwItem(p: Player, s: Stack, hand: number) {
    if (p.cool.has(s.i)) return; const e = new Thrown(); e.type = 'thrown'; e.item = copy(s, 1); e.owner = p; e.put(p.x, p.ey - 0.1, p.z); let [x, y, z] = p.look(), v = 1.5; if (s.i === 'splash_potion' || s.i === 'linger_potion') { v = 0.5; y += 0.36; e.grav = 0.05; } else if (s.i === 'xp_bottle') { v = 0.7; y += 0.36; e.grav = 0.07; } else if (s.i === 'wind_charge') { e.grav = 0; e.drag = 1; } p.w.add(e); e.aim(x, y, z, v, 1); e.vx += p.vx; e.vz += p.vz; if (!p.ground) e.vy += p.vy; if (s.i === 'warp_orb') p.setCool(s.i, 20); if (s.i === 'wind_charge') p.setCool(s.i, 10); this.sound('throw', p.x, p.ey, p.z, 0.5, 0.5 + Math.random() * 0.3); p.swing(); p.stat('thrown'); p.consume(hand);
  }
  private arrowOf(a: Stack): Arrow { const e = new Arrow(); e.type = 'arrow'; e.item = copy(a, 1); if (a.i === 'glow_arrow') e.kind = 'glow'; if (a.i === 'tipped_arrow') e.fx = (POTIONS[a.x] || POTIONS.water).fx; return e; }
  fireBow(p: Player, s: Stack, hand: number, f: number) {
    let a: Stack = null; for (const q of [p.eq[1], p.hand, ...p.inv]) if (q && (q.i === 'arrow' || q.i === 'glow_arrow' || q.i === 'tipped_arrow')) { a = q; break; } if (!a && !p.creative) return; const src = a || mk('arrow'), inf = p.creative || (elv(s, 'infinity') > 0 && src.i === 'arrow');
    const e = this.arrowOf(src); e.owner = p; e.put(p.x, p.ey - 0.1, p.z); const [x, y, z] = p.look(); p.w.add(e); e.aim(x, y, z, f * 3, 1); e.vx += p.vx; e.vz += p.vz; if (!p.ground) e.vy += p.vy * 0.5; e.crit = f >= 1; const pw = elv(s, 'power'); e.dmg = 2 + (pw ? pw * 0.5 + 0.5 : 0); e.punch = elv(s, 'punch'); if (elv(s, 'flame')) e.fire = 2000; e.pick = inf ? 2 : 1; if (!inf) p.take(src.i, 1); p.wearHand(hand); this.sound('bow', p.x, p.ey, p.z, 0.9, 1 / (Math.random() * 0.4 + 1.2) + f * 0.5); p.stat('shots');
  }
  fireCrossbow(p: Player, s: Stack, hand: number) {
    const l: Stack = s.x?.loaded; if (!l) return; const n = elv(s, 'multishot') ? 3 : 1; for (let k = 0; k < n; k++) { const a = (k === 0 ? 0 : k === 1 ? 0.17 : -0.17), o = p.yaw, c = Math.cos(p.pitch), y = Math.sin(p.pitch), X = -Math.sin(o + a) * c, Z = -Math.cos(o + a) * c; if (l.i === 'firework') { const r = new Rocket(); r.type = 'rocket'; r.owner = p; r.cols = l.x?.cols || []; r.big = l.x?.big || 0; r.bolt = true; r.put(p.x, p.ey - 0.1, p.z); p.w.add(r); r.aim(X, y, Z, 1.6, 1); continue; } const e = this.arrowOf(l); e.owner = p; e.put(p.x, p.ey - 0.1, p.z); p.w.add(e); e.aim(X, y, Z, 3.15, 1); e.dmg = 2.2; e.crit = true; e.pierce = elv(s, 'piercing'); e.pick = k || p.creative ? 2 : 1; }
    const q = copy(s); delete q.x.loaded; if (!Object.keys(q.x).length) delete q.x; p.setHand(hand, q); p.wearHand(hand, l.i === 'firework' ? 3 : 1); this.sound('crossbow', p.x, p.ey, p.z, 1, 1); p.useCd = 8; p.stat('shots');
  }
  throwMori(p: Player, s: Stack, hand: number) {
    const rip = elv(s, 'riptide'); if (rip) { if (!p.wet && !this.rainAt(Math.floor(p.x), Math.floor(p.y + 1), Math.floor(p.z))) return; const [x, y, z] = p.look(), v = 3 * ((1 + rip) / 4); p.push(x * v, y * v, z * v); if (p.ground) { p.y += 0.6; } p.riptide = 20; p.fall = 0; this.sound('riptide', p.x, p.y, p.z, 1, 1); p.wearHand(hand); return; }
    const e = new Mori(); e.type = 'mori'; e.owner = p; const q = copy(s, 1); if (!p.creative) q.d = (q.d || 0) + 1; e.st = q; e.item = q; e.pick = p.creative ? 2 : 1; e.put(p.x, p.ey - 0.1, p.z); const [x, y, z] = p.look(); p.w.add(e); e.aim(x, y, z, 2.5, 1); if (!p.creative) p.setHand(hand, null); p.swing(); this.sound('throw_mori', p.x, p.ey, p.z, 1, 1); p.stat('thrown');
  }
  windBlade(p: Player) { const e = new Blade(); e.type = 'blade'; e.owner = p; const [x, y, z] = p.look(); e.put(p.x + x * 0.6, p.ey - 0.25 + y * 0.6, p.z + z * 0.6); p.w.add(e); e.aim(x, y, z, 1.4, 0); p.swing(); this.sound('wind_blade', p.x, p.ey, p.z, 0.9, 1); }
  castRod(p: Player, s: Stack, hand: number) { if (p.hook && !p.hook.dead) { const d = p.hook.reel(); if (d) p.wearHand(hand, d); this.sound('reel', p.x, p.ey, p.z, 0.6, 1); p.swing(); return; } const e = new Bobber(); e.type = 'bobber'; e.owner = p; e.hand = hand; e.lure = elv(s, 'lure'); e.luck = elv(s, 'luck_sea'); const [x, y, z] = p.look(); e.put(p.x + x * 0.4, p.ey - 0.05, p.z + z * 0.4); p.w.add(e); e.aim(x, y + 0.12, z, 0.95, 1); p.hook = e; p.swing(); this.sound('throw', p.x, p.ey, p.z, 0.5, 0.6); }
  useMap(p: Player, s: Stack, hand: number) {
    if (s.i === 'map') { const q: Stack = { i: 'filled_map', n: 1, x: { cx: Math.floor(p.x), cz: Math.floor(p.z), dim: this.world.dim, t: 'まわりの地図' } }; p.consume(hand); p.give(q); this.sound('page', p.x, p.ey, p.z, 0.8, 1); this.ui?.openMap?.(q); return; }
    if (s.x?.find && !s.x.to) { const q = copy(s); if (this.world.dim === 0) { const l = locateStruct(this.world.gen, s.x.find, Math.floor(p.x), Math.floor(p.z)); if (l) { q.x.to = [l.x, l.z]; q.x.dim = 0; this.level.marks.push({ x: l.x, z: l.z, dim: 0, t: PLACE_JA[s.x.find] || '宝', c: 5 }); p.setHand(hand, q); this.toast(`${PLACE_JA[s.x.find]}の場所を地図にしるした`); this.ui?.openMap?.(q); return; } } } this.ui?.openMap?.(s);
  }
  throwEye(p: Player, hand: number) { const w = this.world; if (w.dim !== 0 || this.level.kind !== 'normal') { this.toast('星の瞳は何も指ささない'); return; } const l = locateStruct(w.gen, 'star_temple', Math.floor(p.x), Math.floor(p.z)); if (!l) return; const e = new EyeShot(); e.type = 'eye'; e.owner = p; e.put(p.x, p.ey, p.z); e.tx = l.x; e.tz = l.z; w.add(e); p.consume(hand); p.swing(); this.sound('throw_eye', p.x, p.ey, p.z, 0.8, 1); const d = Math.hypot(l.x - p.x, l.z - p.z); if (d < 40) this.toast('すぐ近く、地面の下を指している!'); }
  boost(p: Player, s: Stack) { const r = new Rocket(); r.type = 'rocket'; r.rider = p; r.owner = p; r.cols = s.x?.cols || []; r.put(p.x, p.y, p.z); r.fuse = 10 * (1 + (s.x?.big || 1)) + rint(12); p.w.add(r); }
  firework(w: World, x: number, y: number, z: number, s: Stack) { const r = new Rocket(); r.type = 'rocket'; r.cols = s.x?.cols || []; r.big = s.x?.big || 0; r.put(x, y, z); r.vx = rfloat(-0.002, 0.002); r.vz = rfloat(-0.002, 0.002); r.vy = 0.05; r.fuse = 14 + rint(10) + (s.x?.big || 1) * 8; w.add(r); }
  tieLeads(p: Player, x: number, y: number, z: number): boolean { let n = 0; for (const e of this.world.near(p.x, p.y, p.z, 11, (q: any) => q.leash?.p === p) as any[]) { e.leash = { x, y, z }; e.keep = true; n++; } if (n) this.sound('pick', x, y, z, 0.7, 1); return n > 0; }
  eggHop(w: World, x: number, y: number, z: number) { for (let k = 0; k < 600; k++) { const X = x + rint(16) - rint(16), Y = y + rint(8) - rint(8), Z = z + rint(16) - rint(16); if (Y > 1 && Y < 254 && w.get(X, Y, Z) === 0 && w.loaded(X, Z)) { const s = w.get(x, y, z); for (let q = 0; q < 24; q++) this.fx('warp', x + (X - x) * Math.random() + 0.5, y + (Y - y) * Math.random() + 0.5, z + (Z - z) * Math.random() + 0.5, 1); w.set(x, y, z, 0); w.set(X, Y, Z, s); return; } } }
  angerBees(w: World, x: number, y: number, z: number, p: Entity) { const b = w.be(x, y, z); if (b?.bees) for (const q of b.bees.splice(0)) { const e = this.spawn(w, 'hachi', x + 0.5 + rfloat(-0.7, 0.7), y + 0.3, z + 0.5 + rfloat(-0.7, 0.7), { baby: q.baby, x1: q.nectar ? 1 : 0, home: [x, y, z] }); if (e) { if (q.hp) e.hp = q.hp; e.enrage(p); } } for (const e of w.near(x, y, z, 16, (q) => q.type === 'hachi') as Mob[]) e.enrage(p); }
  ring(w: World, x: number, y: number, z: number) { this.sound('bell', x + 0.5, y + 0.5, z + 0.5, 3, 1); this.fx('ring', x + 0.5, y + 0.5, z + 0.5, 1); for (const e of w.near(x, y, z, 48, (q: any) => q.raid) as Mob[]) e.addFx('glow', 200, 0); for (const e of w.near(x, y, z, 32, (q) => q.type === 'donguri') as any[]) if (this.isNight() || this.level.raid) e.hurtMark = 100; }
  playNoteAt(w: World, x: number, y: number, z: number) { C.playNote(w, x, y, z); }
  playDisc(b: any) { this.audio?.disc?.(b.disc.i, b.x + 0.5, b.y + 0.5, b.z + 0.5, posKey(b.x, b.y, b.z)); this.ui?.nowPlaying?.(b.disc.i); } stopDisc(b: any) { this.audio?.stopDisc?.(posKey(b.x, b.y, b.z)); }
  raidGoal(m: Mob): boolean { const r = this.level.raid; if (!m.raid || !r || m.target) return false; if (Math.hypot(m.x - r.x, m.z - r.z) < 10) return false; m.goTo(r.x + rfloat(-6, 6), r.y, r.z + rfloat(-6, 6), 1, 40); if (!m.follow(1)) m.steer(r.x, r.z, 0.9); return true; }
  turtleGuide(m: Mob, type = 'ryugu') { const w = this.world; if (w.dim !== 0) return; const l = locateStruct(w.gen, type, Math.floor(m.x), Math.floor(m.z)); if (!l) { this.toast('近くには見つからないようだ'); return; } this.guide = { x: l.x, z: l.z, y: l.y, dim: 0, t: 900, ja: PLACE_JA[type] }; this.toast(`${PLACE_JA[type]}は ${this.dirName(l.x - m.x, l.z - m.z)} へ およそ${Math.round(Math.hypot(l.x - m.x, l.z - m.z) / 10) * 10}ブロック`); }
  dirName(dx: number, dz: number) { return ['東', '南東', '南', '南西', '西', '北西', '北', '北東'][(Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) + 8) % 8]; }
  runCommandBlock(w: World, x: number, y: number, z: number, e: any) { if (!e.cmd) return; const o: string[] = []; const r = runCommand(this, e.cmd, { x: x + 0.5, y, z: z + 0.5, say: (t: string) => o.push(t), block: true }); e.last = o.join(' ').slice(0, 200); e.out = r ? 15 : 0; w.dirtyBE(e); C.containerChanged(w, x, y, z); }
  // ---- 発射装置 ----
  dispense(w: World, x: number, y: number, z: number, d: number, s: Stack, use: (r?: Stack) => void): boolean {
    const X = x + 0.5 + DX[d] * 0.7, Y = y + 0.5 + DY[d] * 0.7, Z = z + 0.5 + DZ[d] * 0.7, fx = x + DX[d], fy = y + DY[d], fz = z + DZ[d], f = w.get(fx, fy, fz), t = ITEM[s.i], sx = DX[d], sy = DY[d] + (d > 1 ? 0.1 : 0), sz = DZ[d]; const open = (): boolean => !f || (!SOLID[f >> 4] && BLOCKS[f >> 4].replace);
    if (s.i === 'arrow' || s.i === 'glow_arrow' || s.i === 'tipped_arrow') { const e = this.arrowOf(s); e.pick = 1; e.put(X, Y, Z); w.add(e); e.aim(sx, sy, sz, 1.1, 6); use(); this.sound('bow', X, Y, Z, 0.6, 1.2); return true; }
    if (['snowball', 'egg', 'xp_bottle', 'splash_potion', 'linger_potion', 'wind_charge'].includes(s.i)) { const e = new Thrown(); e.type = 'thrown'; e.item = copy(s, 1); e.put(X, Y, Z); w.add(e); e.aim(sx, sy, sz, 1.1, 6); use(); return true; }
    if (s.i === 'fire_charge') { const e = new Fireball(); e.type = 'fireball'; e.kind = 'small'; e.put(X, Y, Z); w.add(e); e.shootAt(X + sx * 9 + rfloat(-0.5, 0.5), Y + DY[d] * 9 + rfloat(-0.5, 0.5), Z + sz * 9 + rfloat(-0.5, 0.5), 0.1, 0.5); use(); this.sound('fireball', X, Y, Z, 0.7, 1); return true; }
    if (s.i === 'firework') { const r = new Rocket(); r.type = 'rocket'; r.cols = s.x?.cols || []; r.big = s.x?.big || 0; r.put(X, Y, Z); if (d !== 1) { r.bolt = true; w.add(r); r.aim(sx, sy, sz, 0.5, 1); } else w.add(r); use(); return true; }
    if (s.i === 'powder_keg') { this.primed(w, fx + 0.5, fy, fz + 0.5, 80, null); use(); this.sound('fuse', X, Y, Z, 1, 1); return true; }
    if (t.use === 'spawn_egg') { const e = this.spawn(w, t.x, fx + 0.5, fy, fz + 0.5); if (e) use(); return !!e; }
    if (s.i === 'bone_meal') { if (Rules.bonemeal(w, fx, fy, fz)) { use(); this.fx('grow', fx + 0.5, fy + 0.6, fz + 0.5, 12); return true; } return true; }
    if (s.i === 'flint_and_steel') { if (f >> 4 === B.powder_keg) C.ignite(w, fx, fy, fz); else if (!Rules.setFire(w, fx, fy, fz)) return true; s.d = (s.d || 0) + 1; if (s.d >= t.dur) use(); this.sound('ignite', X, Y, Z, 1, 1); return true; }
    if (s.i === 'water_bucket' || s.i === 'lava_bucket') { if (!open()) return false; if (w.dim === 1 && s.i === 'water_bucket') return false; if (f) Rules.destroy(w, fx, fy, fz); w.set(fx, fy, fz, s.i === 'water_bucket' ? B.water << 4 : B.lava << 4); use(mk('bucket')); this.sound('bucket_empty', X, Y, Z, 0.8, 1); return true; }
    if (s.i === 'bucket') { if (f === B.water << 4 || f === B.lava << 4) { w.set(fx, fy, fz, 0); use(mk(f >> 4 === B.water ? 'water_bucket' : 'lava_bucket')); this.sound('bucket_fill', X, Y, Z, 0.8, 1); return true; } return false; }
    if (t.use === 'boat') { const [w0, ch] = String(t.x).split(':'); const e = this.spawn(w, 'boat', fx + 0.5, fy + (f >> 4 === B.water ? 0.5 : 0), fz + 0.5, { wood: w0, chest: !!ch }); if (e) use(); return true; }
    if (t.use === 'cart') { const q = SHAPE[f >> 4] === Shape.RAIL ? fy : SHAPE[w.get(fx, fy - 1, fz) >> 4] === Shape.RAIL ? fy - 1 : -1; if (q < 0) return false; const e = this.spawn(w, s.i, fx + 0.5, q + 0.1, fz + 0.5); if (e) use(); return true; }
    if (t.slot >= 0) { const e = w.inBox([fx, fy, fz, fx + 1, fy + 2, fz + 1], (q: any) => q.living && (q.isPlayer || q.type === 'armor_stand') && !q.eq[2 + t.slot])[0] as any; if (e) { e.setEq ? e.setEq(2 + t.slot, copy(s, 1)) : (e.eq[2 + t.slot] = copy(s, 1)); use(); this.sound('equip', X, Y, Z, 0.8, 1); return true; } return false; }
    if (s.i === 'shears') { const e = w.inBox([fx, fy, fz, fx + 1, fy + 1, fz + 1], (q: any) => q.type === 'mofuri' && !q.vr && !q.baby)[0] as any; if (e) { e.spec.use(e, { _hand: 0, wearHand() {}, sneak: false }, s); s.d = (s.d || 0) + 1; if (s.d >= t.dur) use(); return true; } return true; }
    if (s.i === 'glass_bottle' && f >> 4 === B.water) { use({ i: 'potion', n: 1, x: 'water' }); return true; } return false;
  }
  // ================================ 画面をひらく(画面側が受け取る) ================================
  open(kind: string, x: number, y: number, z: number) { this.ui?.open?.(kind, { x, y, z }); } openCart(e: Entity) { this.ui?.open?.('entity', { e }); } openHorse(m: Mob) { this.ui?.open?.('horse', { m }); } openTrade(m: Mob) { this.ui?.open?.('trade', { m }); }
  openBook(s: Stack, hand: number, onPage?: (k: number) => void) { this.ui?.open?.('book', { s, hand, onPage }); } editSign(x: number, y: number, z: number) { this.ui?.open?.('sign', { x, y, z }); } screenIs(k: string): boolean { return this.ui?.screenIs?.(k) ?? false; }
  arrowHit(a: Arrow, e: any) {} beforeBreak: any = null;
}
import { STAR_PILLARS as STAR_PILLAR } from './world/gen2';
void posKey; void BI; void FX; void OPAQUE;
