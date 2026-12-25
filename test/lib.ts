// 画面なしでゲームを動かす試験の道具
import { Game, newLevel, Level } from '../src/game';
import { Pool } from '../src/worker';
import { WorldStore } from '../src/save/db';
import { B, BLOCKS, st } from '../src/world/blocks';
import { mk } from '../src/item/items';
import type { World } from '../src/world/world';
export { B, BLOCKS, st, mk };
let bad = 0, good = 0; const errs: string[] = [];
export const ok = (c: any, t: string, more?: any) => { if (c) good++; else { bad++; const m = '  × ' + t + (more !== undefined ? '  → ' + (typeof more === 'string' ? more : JSON.stringify(more)) : ''); errs.push(m); console.log(m); } return !!c; };
export const eq = (a: any, b: any, t: string) => ok(JSON.stringify(a) === JSON.stringify(b), t, `${JSON.stringify(a)} (期待 ${JSON.stringify(b)})`);
export const near = (a: number, b: number, e: number, t: string) => ok(Math.abs(a - b) <= e, t, `${a} (期待 ${b}±${e})`);
export interface Env { g: Game; w: World; p: any; step(n?: number): void; until(f: () => any, max: number): number; at(x: number, y: number, z: number): string; meta(x: number, y: number, z: number): number; log: any[]; ui: any; put(n: string, x: number, y: number, z: number, m?: number): void; box(n: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m?: number): void }
/** 平らな世界(地面に立つ高さ y=75) */
export async function env(o: Partial<Level> = {}, r = 4): Promise<Env> {
  const g = new Game(), log: any[] = []; const ui: any = new Proxy({} as any, { get: (t, k) => (k in t ? t[k] : (...a: any[]) => { log.push([String(k), ...a]); }) }); g.ui = ui; g.viewR = r; g.simR = r;
  const L = newLevel({ name: '試験', kind: 'flat', seed: 1234, mode: 0, time: 1000, ...o, rules: { doMobSpawning: false, doWeatherCycle: false, ...(o.rules || {}) } }); if (o.kind !== 'normal' && !o.spawn) L.spawn = { x: 0, y: 75, z: 0 };
  const store = await new WorldStore(L.id).open(); await g.start(L, store, new Pool(0, ''));
  const E: Env = { g, get w() { return g.world; }, get p() { return g.player; }, log, ui,
    step(n = 1) { for (let k = 0; k < n; k++) { g.tick(); if (k % 4 === 0 && g.world) g.world.update(g.player.x, g.player.z, 3); } }, until(f, max) { for (let k = 0; k < max; k++) { if (f()) return k; E.step(1); } return -1; },
    at: (x, y, z) => BLOCKS[g.world.get(x, y, z) >> 4].name, meta: (x, y, z) => g.world.get(x, y, z) & 15,
    put(n, x, y, z, m = 0) { g.world.set(x, y, z, st(n, m)); }, box(n, x0, y0, z0, x1, y1, z1, m = 0) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) g.world.set(x, y, z, st(n, m)); },
  } as any; return E;
}
export async function run(name: string, tests: Record<string, () => Promise<void> | void>) {
  const only = process.argv[2]; const warn = console.warn, ce = console.error; const seen = new Set<string>(); console.warn = (...a) => { const t = a.map(String).join(' '); if (!seen.has(t)) { seen.add(t); if (!/ワーカー/.test(t)) ok(false, '警告: ' + t.slice(0, 300)); } }; console.error = (...a) => { const t = a.map((q) => (q && q.stack) || String(q)).join(' '); const k = t.slice(0, 160); if (!seen.has(k)) { seen.add(k); ok(false, 'エラー: ' + t.slice(0, 900)); } };
  for (const k in tests) { if (only && !k.includes(only)) continue; const t0 = Date.now(), b0 = bad; try { await tests[k](); } catch (e) { ok(false, `${k} で例外: ${(e && (e as any).stack) || e}`.slice(0, 1200)); } console.log(`${bad === b0 ? '○' : '×'} ${name}/${k} (${Date.now() - t0}ms)`); }
  console.warn = warn; console.error = ce; console.log(`${name}: ${good} 成功 / ${bad} 失敗`); process.exit(bad ? 1 : 0);
}
