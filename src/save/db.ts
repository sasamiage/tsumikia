// 保存: IndexedDB。使えない場所ではメモリに置く
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { Pool } from '../worker';
import { sane } from '../item/items';

let dbp: Promise<IDBDatabase> = null; export let memoryOnly = false;
const MEM: Record<string, Map<string, any>> = { worlds: new Map(), chunks: new Map(), maps: new Map(), kv: new Map() };
const STORES = ['worlds', 'chunks', 'maps', 'kv'];
export function openDB(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  return (dbp = new Promise((ok) => {
    const no = (e?: any) => { if (e) console.warn('保存場所が使えません。この回のデータは残りません', e); memoryOnly = true; ok(null); };
    try {
      if (typeof indexedDB === 'undefined' || !indexedDB) return no();
      const r = indexedDB.open('tsumikia', 1); const t = setTimeout(() => no('時間切れ'), 6000);
      r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
      r.onsuccess = () => { clearTimeout(t); ok(r.result); }; r.onerror = () => { clearTimeout(t); no(r.error); }; r.onblocked = () => {};
    } catch (e) { no(e); }
  }));
}
const run = async (store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest | void): Promise<any> => { const db = await openDB(); return new Promise((ok, ng) => { const t = db.transaction(store, mode); let r: any; try { r = f(t.objectStore(store)); } catch (e) { ng(e); return; } t.oncomplete = () => ok(r ? r.result : undefined); t.onerror = () => ng(t.error); t.onabort = () => ng(t.error || new Error('保存が中断されました')); }); };
const range = (p: string) => (typeof IDBKeyRange === 'undefined' ? null : IDBKeyRange.bound(p, p + '\uffff'));
export async function dbGet(store: string, key: string): Promise<any> { const db = await openDB(); return db ? run(store, 'readonly', (s) => s.get(key)) : MEM[store].get(key); }
export async function dbPut(store: string, key: string, v: any): Promise<void> { const db = await openDB(); if (db) await run(store, 'readwrite', (s) => s.put(v, key)); else MEM[store].set(key, v); }
export async function dbPutMany(store: string, list: [string, any][]): Promise<void> { if (!list.length) return; const db = await openDB(); if (db) await run(store, 'readwrite', (s) => { for (const [k, v] of list) s.put(v, k); }); else for (const [k, v] of list) MEM[store].set(k, v); }
export async function dbDel(store: string, key: string): Promise<void> { const db = await openDB(); if (db) await run(store, 'readwrite', (s) => s.delete(key)); else MEM[store].delete(key); }
export async function dbKeys(store: string, prefix = ''): Promise<string[]> { const db = await openDB(); return db ? run(store, 'readonly', (s) => s.getAllKeys(prefix ? range(prefix) : undefined)) : [...MEM[store].keys()].filter((k) => k.startsWith(prefix)); }
export async function dbDelPrefix(store: string, prefix: string): Promise<void> { const db = await openDB(); if (db) await run(store, 'readwrite', (s) => s.delete(range(prefix))); else for (const k of [...MEM[store].keys()]) if (k.startsWith(prefix)) MEM[store].delete(k); }

// ======================== 1つの世界の保存場所 ========================
export class WorldStore {
  index = new Set<string>(); wait = new Map<string, Promise<any>>(); live = new Map<string, any>(); queue: [string, any][] = []; timer: any = 0; failed = '';
  constructor(public id: string) {}
  async open(): Promise<this> { for (const k of await dbKeys('chunks', this.id + '|')) this.index.add(k); return this; }
  key(d: number, x: number, z: number) { return this.id + '|' + d + '|' + x + ',' + z; }
  hasChunk(d: number, x: number, z: number) { return this.index.has(this.key(d, x, z)); }
  async loadChunk(d: number, x: number, z: number): Promise<any> { const k = this.key(d, x, z); if (this.live.has(k)) return this.live.get(k); const w = this.wait.get(k); if (w) return w; return sane(await dbGet('chunks', k)); }
  saveChunk(d: number, x: number, z: number, rec: any, msg: any, pool: Pool) {
    const k = this.key(d, x, z); this.index.add(k); let done: (r: any) => void; const p = new Promise<any>((ok) => (done = ok)); this.wait.set(k, p);
    pool.send(msg, (r) => { rec.b = r.data; done(rec); if (this.wait.get(k) === p) { this.wait.delete(k); this.live.set(k, rec); this.queue.push([k, rec]); this.kick(); } }, [msg.blocks.buffer, msg.biomes.buffer, msg.tint.buffer]);
  }
  private kick() { if (!this.timer) this.timer = setTimeout(() => { this.timer = 0; this.write(); }, 250); }
  private writing: Promise<void> = Promise.resolve();
  private write(): Promise<void> { const q = this.queue; this.queue = []; if (!q.length) return this.writing; return (this.writing = this.writing.then(async () => { try { await dbPutMany('chunks', q); this.failed = ''; for (const [k, r] of q) if (this.live.get(k) === r) this.live.delete(k); } catch (e) { this.failed = String((e as any)?.message || e); console.warn('チャンクの保存に失敗', e); } })); }
  /** 残っている書き込みを全部終わらせる */
  async flush(pool: Pool): Promise<void> { const t = Date.now(); while (this.wait.size && Date.now() - t < 20000) { pool.pump(50); await new Promise((r) => setTimeout(r, 5)); } if (this.timer) { clearTimeout(this.timer); this.timer = 0; } await this.write(); }
}
// ======================== 世界の一覧・書き出し ========================
export async function listWorlds(): Promise<any[]> { const ks = await dbKeys('worlds'), out: any[] = []; for (const k of ks) { const w = await dbGet('worlds', k); if (w) out.push(w); } return out.sort((a, b) => (b.played || 0) - (a.played || 0)); }
export async function deleteWorld(id: string) { await dbDel('worlds', id); await dbDelPrefix('chunks', id + '|'); await dbDelPrefix('maps', id + '|'); }
export async function copyWorld(id: string, nid: string, name: string) { const w = await dbGet('worlds', id); if (!w) return; await dbPut('worlds', nid, { ...w, id: nid, name, played: Date.now() }); for (const s of ['chunks', 'maps']) for (const k of await dbKeys(s, id + '|')) await dbPut(s, nid + k.slice(id.length), await dbGet(s, k)); }
/** 1つのファイルにまとめる */
export async function exportWorld(id: string, step?: (k: number) => void): Promise<Uint8Array> {
  const w = await dbGet('worlds', id), f: Record<string, Uint8Array> = { 'world.json': strToU8(JSON.stringify({ app: 'tsumikia', v: 1, level: w })) }; const ks = await dbKeys('chunks', id + '|'), ms = await dbKeys('maps', id + '|'); let n = 0;
  for (const k of ks) { const r = await dbGet('chunks', k); const { b, ...rest } = r, nm = k.slice(id.length + 1).replace('|', '/'); f['c/' + nm + '.bin'] = b; f['c/' + nm + '.json'] = strToU8(JSON.stringify(rest)); if (++n % 50 === 0) { step?.(n / (ks.length + 1)); await new Promise((q) => setTimeout(q, 0)); } }
  for (const k of ms) { const r = await dbGet('maps', k); f['m/' + k.slice(id.length + 1).replace('|', '/') + '.bin'] = new Uint8Array(r.buffer ? r.buffer.slice(r.byteOffset, r.byteOffset + r.byteLength) : r); }
  return zipSync(f, { level: 1 });
}
export async function importWorld(data: Uint8Array): Promise<string> {
  let f: Record<string, Uint8Array>; try { f = unzipSync(data); } catch { throw new Error('このファイルは読めませんでした(こわれているか、別の種類のファイルです)'); }
  if (!f['world.json']) throw new Error('ツミキアの世界ファイルではないようです'); const j = JSON.parse(strFromU8(f['world.json'])); if (j.app !== 'tsumikia' || !j.level) throw new Error('ツミキアの世界ファイルではないようです');
  const id = 'w' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), L = { ...j.level, id, played: Date.now() }; let list: [string, any][] = [];
  for (const n in f) { if (n.startsWith('c/') && n.endsWith('.json')) { const rec = JSON.parse(strFromU8(f[n])); rec.b = f[n.slice(0, -5) + '.bin']; if (!rec.b) continue; list.push([id + '|' + n.slice(2, -5).replace('/', '|'), rec]); if (list.length > 100) { await dbPutMany('chunks', list); list = []; } } }
  await dbPutMany('chunks', list); for (const n in f) if (n.startsWith('m/')) await dbPut('maps', id + '|' + n.slice(2, -4).replace('/', '|'), f[n].slice()); await dbPut('worlds', id, L); return id;
}
