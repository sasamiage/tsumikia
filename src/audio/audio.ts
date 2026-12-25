// 音を鳴らすところ: 効果音の置き場所(左右と遠さ)、曲の進行、まわりの音(雨・風・虫・波)
import { INST, SR, Syn, instBuf } from './synth';
import { render, sfxOf } from './sfx';
import { LOOPS } from './loops';
import { DISC, battle, compose, songLen, theme } from './music';
import type { Song } from './music';
import { settings } from '../ui/settings';
import { clamp } from '../core/util';
import type { Pool } from '../worker';

export interface AudEnv { x: number; y: number; z: number; yaw: number; dim: number; under: number; rain: number; snow: boolean; thunder: number; night: number; biome: string; temp: number; roof: number; deep: boolean; boss: string; mode: number; title: boolean; paused: boolean; mv: number; fire: number; sea: number }
const CAT = ['vMusic', 'vBlock', 'vMob', 'vPlayer', 'vEnv', 'vUI', 'vDisc'];
class Player {
  g: GainNode; pan: StereoPannerNode; i = 0; t0: number; end: number; live = new Set<AudioBufferSourceNode>(); done = false; prep = 0; private on = false; private born = performance.now();
  constructor(public a: Audio, public song: Song, out: AudioNode, public loop = false, vol = 1, delay = 0.25) { const c = a.c; this.g = c.createGain(); this.g.gain.value = vol; this.g.connect(out); this.t0 = c.currentTime + delay; this.end = this.t0 + songLen(song); }
  tick() {
    const c = this.a.c, S = this.song, b = 60 / S.bpm; if (this.done) return; const now = c.currentTime;
    // 楽器の音は裏で作る。はじめの数秒ぶんがそろったら鳴らし始める
    while (this.prep < S.notes.length && this.a.waiting < 6) { const n = S.notes[this.prep++]; if (!this.a.instReady(n.i, n.m)) this.a.inst(n.i, n.m); }
    if (!this.on) { let ok = true; for (const n of S.notes) { if (n.t * b > 5) break; if (!this.a.instReady(n.i, n.m)) { ok = false; break; } } if (!ok && performance.now() - this.born < 9000) return; this.on = true; this.t0 = now + 0.2; this.end = this.t0 + songLen(S); }
    if (now - this.t0 > 1 && this.i < S.notes.length && this.t0 + S.notes[this.i].t * b < now - 0.6) while (this.i < S.notes.length && this.t0 + S.notes[this.i].t * b < now - 0.05) this.i++;
    while (this.i < S.notes.length) { const n = S.notes[this.i], t = this.t0 + n.t * b; if (t > now + 0.32) break; this.i++; this.note(n, Math.max(t, now), n.d * b); }
    if (this.i >= S.notes.length && now > this.end - 0.3) { if (this.loop) { this.i = 0; this.t0 = Math.max(now + 0.05, this.end - 4 * b); this.end = this.t0 + songLen(S); } else if (now > this.end + 1.5) this.stop(0); }
  }
  private note(n: { i: string; m: number; v: number; p?: number }, t: number, d: number) {
    const A = this.a, c = A.c, I = INST[n.i], q = A.inst(n.i, n.m); if (!q) return; const s = c.createBufferSource(); s.buffer = q.b; s.playbackRate.value = q.r; const g = c.createGain(), v = n.v * (I.g || 1); g.gain.setValueAtTime(v, t); const e = t + d, L = q.b.duration / q.r, rel = I.rel || 0.3; let fin = 0; if (I.sus && d < L) { g.gain.setValueAtTime(v, e); g.gain.exponentialRampToValueAtTime(0.0008, e + rel); fin = e + rel + 0.02; } else if (!I.drum && d * 1.0 + 1.1 < L) { g.gain.setValueAtTime(v, e + 0.2); g.gain.exponentialRampToValueAtTime(0.0008, e + 1.1); fin = e + 1.15; }
    s.connect(g); let o: AudioNode = g; if (n.p) { const p = A.panner(clamp(n.p, -0.9, 0.9)); if (p) { g.connect(p); o = p; } } o.connect(this.g); if (this.song.rev && !I.drum) { const w = A.wet; if (w) { const x = c.createGain(); x.gain.value = this.song.rev * 0.55; o.connect(x); x.connect(A.wetOf(this.g)); s.onended = () => { x.disconnect(); } } } this.live.add(s); s.addEventListener('ended', () => { this.live.delete(s); g.disconnect(); if (o !== g) o.disconnect(); }); s.start(t); if (fin) s.stop(fin);
  }
  vol(v: number, t = 0.1) { this.g.gain.setTargetAtTime(v, this.a.c.currentTime, t); }
  stop(f = 1.5) { if (this.done) return; this.done = true; const c = this.a.c, g = this.g; g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, f / 4 + 0.001); setTimeout(() => { for (const s of this.live) try { s.stop(); } catch { /* もう止まっている */ } this.live.clear(); g.disconnect(); }, f * 1000 + 60); }
}
export class Audio {
  c: AudioContext = null; master: GainNode; muf: BiquadFilterNode; bus: Record<string, GainNode> = {}; wet: ConvolverNode = null; wetG: GainNode; private bufs = new Map<string, AudioBuffer[]>(); private ib = new Map<string, AudioBuffer>(); private last = new Map<string, number>(); private voices = 0; private loops: Record<string, { g: GainNode; v: number; s: AudioBufferSourceNode }> = {}; private building = new Set<string>(); private want: string[] = [];
  music: Player = null; discs = new Map<string, { p: Player; x: number; y: number; z: number; pan: StereoPannerNode }>(); private quiet = 6; private mood = ''; private kind = ''; env: AudEnv = null; missing = new Set<string>(); private amb = 3; private sus = false; private wm = new Map<GainNode, GainNode>(); off = false;
  constructor(private r: () => number = Math.random) {}
  /** はじめて触られたときに用意する */
  start() {
    if (this.c || this.off) { if (this.c && this.c.state === 'suspended' && !this.sus) this.c.resume().catch(() => {}); return; } const K = (globalThis as any).AudioContext || (globalThis as any).webkitAudioContext; if (!K) { this.off = true; return; } try { this.c = new K({ latencyHint: 'interactive' }); } catch { this.off = true; return; }
    const c = this.c, cp = c.createDynamicsCompressor(); cp.threshold.value = -14; cp.knee.value = 12; cp.ratio.value = 4; cp.attack.value = 0.004; cp.release.value = 0.18; this.master = c.createGain(); this.muf = c.createBiquadFilter(); this.muf.type = 'lowpass'; this.muf.frequency.value = 20000; this.muf.Q.value = 0.4; this.master.connect(cp); cp.connect(c.destination); this.muf.connect(this.master); for (const k of CAT) { const g = c.createGain(); this.bus[k] = g; g.connect(k === 'vMusic' || k === 'vUI' || k === 'vDisc' ? this.master : this.muf); }
    try { const n = Math.floor(c.sampleRate * 2.2), ir = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch), s = new Syn(0.01, 77 + ch); let lp = 0; for (let i = 0; i < n; i++) { const u = i / n; lp += ((s.r() * 2 - 1) - lp) * (0.75 - u * 0.6); d[i] = lp * Math.pow(1 - u, 3.2) * (i < 400 ? i / 400 : 1); } } this.wet = c.createConvolver(); this.wet.buffer = ir; this.wetG = c.createGain(); this.wetG.gain.value = 0.9; this.wet.connect(this.wetG); this.wetG.connect(this.master); } catch { this.wet = null; } this.volumes(); if (c.state === 'suspended') c.resume().catch(() => {});
  }
  volumes() { if (!this.c) return; const S = settings() as any, t = this.c.currentTime; this.master.gain.setTargetAtTime(S.vAll * 0.95, t, 0.03); for (const k of CAT) this.bus[k].gain.setTargetAtTime(S[k] * (k === 'vMusic' ? 1.25 : k === 'vUI' ? 0.8 : k === 'vDisc' ? 0.8 : 1), t, 0.03); }
  /** 残響へ送るときも、曲ごとの音量に従わせる */
  wetOf(g: GainNode): AudioNode { let w = this.wm.get(g); if (!w) { w = this.c.createGain(); w.gain.value = 1; w.connect(this.wet); this.wm.set(g, w); if (this.wm.size > 8) { const k = this.wm.keys().next().value; this.wm.get(k).disconnect(); this.wm.delete(k); } } w.gain.value = g.gain.value * this.bus.vMusic.gain.value * 1.2; return w; }
  panner(p: number): StereoPannerNode { if (!this.c.createStereoPanner) return null; const n = this.c.createStereoPanner(); n.pan.value = p; return n; }
  /** 重い合成を引き受けるワーカー(無ければその場で計算する) */
  pool: Pool = null; waiting = 0; private req = new Set<string>();
  private make(k: string, n: string, v: number, cb: (d: Float32Array) => void) { if (this.pool?.ws.length) { this.waiting++; this.pool.send({ t: 'snd', k, n, v }, (r) => { this.waiting--; cb(r?.d || null); }); } else cb(k === 'i' ? instBuf(n, v) : k === 'l' ? LOOPS[n]() : render(n, v)); }
  private mk(d: Float32Array): AudioBuffer { const n = Math.max(1, d.length), b = typeof AudioBuffer === 'function' ? new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: SR }) : this.c.createBuffer(1, n, SR); b.getChannelData(0).set(d); return b; }
  private step(i: string) { return INST[i].drum ? 6 : i === 'pad' || i === 'air' || i === 'drone' ? 5 : 4; }
  instReady(i: string, m: number) { return this.ib.has(i + Math.round(m / this.step(i))); }
  inst(i: string, m: number): { b: AudioBuffer; r: number } { const I = INST[i]; if (!I) return null; const st = this.step(i), k = Math.round(m / st), id = i + k; const put = (d: Float32Array) => { this.req.delete(id); if (!d) return; this.ib.set(id, this.mk(d)); if (this.ib.size > 220) this.ib.delete(this.ib.keys().next().value); }; if (!this.ib.has(id) && !this.req.has(id)) { this.req.add(id); this.make('i', i, k * st, put); } const b = this.ib.get(id); return b ? { b, r: Math.pow(2, (m - k * st) / 12) } : null; }
  /** 音の元を用意してgoへ渡す。まだ無い音は裏で作り、できたときに遅れすぎていなければ鳴らす */
  private get(n: string, go: (b: AudioBuffer, cat: string) => void, late = 0.17) {
    const note = n.startsWith('note_'), D = note ? null : sfxOf(n); if (!note && !D) { if (!this.missing.has(n)) { this.missing.add(n); console.warn('音がない: ' + n); } return; } let l = this.bufs.get(n); if (!l) this.bufs.set(n, (l = [])); const k = note ? 1 : D.k, cat = note ? 'vBlock' : D.cat, i = Math.floor(this.r() * k); if (l[i]) { go(l[i], cat); return; } const have = l.filter((q) => q); if (have.length) { go(have[Math.floor(this.r() * have.length)], cat); this.need(n, i); return; } const t = this.c.currentTime; this.need(n, i, (b) => { if (this.c.currentTime - t <= late) go(b, cat); });
  }
  private need(n: string, i: number, cb?: (b: AudioBuffer) => void) { const id = n + '#' + i; if (this.req.has(id)) return; this.req.add(id); this.make('s', n, i + 1, (d) => { this.req.delete(id); if (!d) { this.missing.add(n); return; } const b = this.mk(d); let l = this.bufs.get(n); if (!l) this.bufs.set(n, (l = [])); l[i] = b; cb?.(b); }); }
  /** よく使う音を、ひまなときに先に作る。まだあれば true */
  warm(l?: string[]): boolean { if (l) { this.want = []; for (const n of l) { const D = sfxOf(n); if (D) for (let v = 0; v < D.k; v++) this.want.push(n + '#' + v); } const w = this.want; w.sort((a, b) => +a.slice(-1) - +b.slice(-1)); } if (this.waiting > 2) return true; const q = this.want.shift(); if (!q) return false; const [n, v] = q.split('#'); if (!this.bufs.get(n)?.[+v]) this.need(n, +v); return this.want.length > 0; }
  /** 世界の中の音 */
  play(n: string, x: number, y: number, z: number, vol = 1, pitch = 1) {
    const c = this.c, E = this.env; if (!c || c.state !== 'running' || !E) return; const note = n.startsWith('note_'), dx = x - E.x, dy = y - E.y, dz = z - E.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), R = 16 * Math.max(1, vol) * (note ? 1.5 : 1) * (/^(thunder|explode|whale|yamata|raid|bell)/.test(n) ? 3 : 1); if (d > R || vol <= 0) return; const now = c.currentTime, lt = this.last.get(n) || 0; if (!note && now - lt < 0.035) return; if (this.voices > 40 && d > 6) return;
    this.last.set(n, now); const f = 1 - d / R; let pan = 0; if (d > 0.6) { const s = Math.sin(E.yaw), k = Math.cos(E.yaw); pan = clamp(((dx * k - dz * s) / d) * Math.min(1, (d - 0.6) / 3) * 0.8, -1, 1); } const wet = E.roof > 0.6 || E.under === 1 ? 0.16 + 0.24 * E.roof : 0; this.get(n, (b, cat) => this.shot(b, cat, Math.min(1, vol) * f * f * (cat === 'vMob' ? 0.85 : 1), pitch, pan, wet));
  }
  private shot(b: AudioBuffer, cat: string, g: number, rate: number, pan: number, wet = 0) { const c = this.c, s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = clamp(rate, 0.2, 4); const G = c.createGain(); G.gain.value = g; s.connect(G); let o: AudioNode = G; const p = Math.abs(pan) > 0.03 ? this.panner(pan) : null; if (p) { G.connect(p); o = p; } o.connect(this.bus[cat]); let w: GainNode = null; if (wet && this.wet) { w = c.createGain(); w.gain.value = wet * (settings() as any)[cat] * 0.6; o.connect(w); w.connect(this.wet); } this.voices++; s.onended = () => { this.voices--; G.disconnect(); p?.disconnect(); w?.disconnect(); }; s.start(); return s; }
  /** 画面の音 */
  ui(n: string, vol = 0.5, pitch = 1) { const c = this.c; if (!c || c.state !== 'running') return; const now = c.currentTime; if (now - (this.last.get(n) || 0) < 0.03) return; this.last.set(n, now); this.get(n, (b) => this.shot(b, 'vUI', vol, pitch, 0)); }
  cave() { const c = this.c; if (!c || c.state !== 'running' || !this.env) return; const now = c.currentTime; if (now - (this.last.get('cave') || -99) < 70) return; this.last.set('cave', now); this.get('cave' + Math.floor(this.r() * 5), (b) => this.shot(b, 'vEnv', 0.5, 0.85 + this.r() * 0.3, this.r() * 1.4 - 0.7), 5); }
  // ---------------- 曲 ----------------
  disc(n: string, x: number, y: number, z: number, key: any) { if (!this.c || !DISC[n]) return; this.stopDisc(key); const pan = this.panner(0), out = this.c.createGain(); if (pan) { out.connect(pan); pan.connect(this.bus.vDisc); } else out.connect(this.bus.vDisc); this.discs.set(String(key), { p: new Player(this, DISC[n](), out, false, 1), x, y, z, pan }); this.music?.stop(2); this.music = null; this.quiet = 60; }
  stopDisc(key: any) { const d = this.discs.get(String(key)); if (d) { d.p.stop(0.4); this.discs.delete(String(key)); } }
  private put(s: Song, kind: string, loop = false, v = 1) { this.music?.stop(kind === 'battle' ? 0.6 : 2.5); this.kind = kind; this.music = new Player(this, s, this.bus.vMusic, loop, v); }
  title() { if (!this.c || this.kind === 'title') return; this.put(theme(), 'title', true); }
  ending() { if (!this.c) return; this.put(theme(true), 'ending'); }
  stopMusic(f = 2) { this.music?.stop(f); this.music = null; this.kind = ''; this.quiet = 8 + this.r() * 20; }
  /** 世界を閉じるとき */
  stopAll() { for (const [, d] of this.discs) d.p.stop(0.3); this.discs.clear(); this.stopMusic(1); for (const k in this.loops) this.loops[k].g.gain.setTargetAtTime(0, this.c.currentTime, 0.2); this.env = null; }
  pause(v: boolean) { this.sus = v; if (!this.c) return; if (v) this.c.suspend().catch(() => {}); else this.c.resume().catch(() => {}); }
  // ---------------- まわりの音 ----------------
  private lb = new Map<string, AudioBuffer>();
  private loop(k: string, v: number) { let l = this.loops[k]; if (!l) { if (v < 0.01) return; const b = this.lb.get(k); if (!b) { if (!this.building.has(k)) { this.building.add(k); this.make('l', k, 0, (d) => { this.building.delete(k); if (d) this.lb.set(k, this.mk(d)); }); } return; } const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.bus.vEnv); s.start(0, this.r() * b.duration); l = this.loops[k] = { g, v: 0, s }; } if (Math.abs(l.v - v) > 0.004 || (v === 0 && l.v !== 0)) { l.v = v; l.g.gain.setTargetAtTime(v, this.c.currentTime, 0.5); } if (v === 0 && l.g.gain.value < 0.0005) { l.s.stop(); l.g.disconnect(); delete this.loops[k]; } }
  /** 毎コマ呼ぶ */
  update(dt: number, e: AudEnv) {
    this.env = e; const c = this.c; if (!c || c.state !== 'running' || !e) return; const E = e; for (const [k, d] of this.discs) { const l = Math.hypot(d.x - E.x, d.y - E.y, d.z - E.z), v = clamp(1.15 - l / 56, 0, 1) ** 1.6; d.p.vol(v, 0.1); if (d.pan) { const s = Math.sin(E.yaw), q = Math.cos(E.yaw); d.pan.pan.value = clamp((((d.x - E.x) * q - (d.z - E.z) * s) / Math.max(4, l)) * 0.8, -1, 1); } d.p.tick(); if (d.p.done) this.discs.delete(k); }
    this.muf.frequency.setTargetAtTime(E.under === 1 ? 520 : E.under ? 380 : 20000, c.currentTime, 0.08); const out = 1 - E.roof, ow = E.dim === 0 && !E.title, u = E.under ? 0.12 : 1, warm = E.temp > 0.3;
    this.loop('rain', ow && !E.snow ? E.rain * (0.16 + 0.5 * out) * u : 0); this.loop('roof', ow && !E.snow ? E.rain * E.roof * 0.34 * u * (E.deep ? 0.1 : 1) : 0); this.loop('under', E.under === 1 ? 0.75 : 0); this.loop('wind', ow ? clamp((E.y - 96) / 70, 0, 0.55) * out + E.rain * 0.12 * out + (E.snow ? E.rain * 0.4 * out : 0) + (/ice|snowy|peaks/.test(E.biome) ? 0.1 * out : 0) : E.dim === 2 ? 0.06 : 0); this.loop('waves', ow && E.sea > 0 ? 0.32 * E.sea * (0.25 + 0.75 * out) * u : 0); this.loop('ember', E.dim === 1 ? 0.5 * u : 0); this.loop('star', E.dim === 2 ? 0.42 : 0); this.loop('bugs', ow && warm && E.temp < 1.4 && !/ocean|desert|badlands/.test(E.biome) ? E.night * (1 - E.rain) * (0.02 + 0.15 * out) * u * (E.deep ? 0 : 1) : 0); this.loop('fire', clamp(E.fire, 0, 1) * 0.4 * u); this.loop('fall', clamp((E.mv - 0.7) * 0.6, 0, 0.7) * u);
    // 昼の鳥、夜のフクロウや沼のカエル
    if ((this.amb -= dt) < 0) { this.amb = 3 + this.r() * 9; if (ow && out > 0.55 && E.rain < 0.3 && !E.under && !E.paused) { const a = this.r() * 6.28, D = 9 + this.r() * 4, x = E.x + Math.cos(a) * D, z = E.z + Math.sin(a) * D, B = E.biome; if (E.night < 0.3 && /forest|sakura|maple|jungle|meadow|plains|flower|grove|taiga/.test(B)) this.play('mob_bird_idle', x, E.y + 4, z, 0.5, 0.9 + this.r() * 0.3); else if (/swamp|onsen/.test(B) && E.night > 0.3) this.play('mob_frog_idle', x, E.y, z, 0.6, 0.8 + this.r() * 0.3); } }
    this.tunes(dt, E);
  }
  private tunes(dt: number, E: AudEnv) {
    const S = settings(); this.music?.tick(); if (this.music?.done) { this.music = null; this.kind = ''; this.quiet = 50 + this.r() * 110; } if (S.vMusic <= 0 || S.vAll <= 0) { if (this.music) this.stopMusic(0.3); return; } if (this.kind === 'ending') return; if (E.title) { this.title(); return; } if (this.kind === 'title') { this.stopMusic(2); return; }
    if (E.boss) { if (this.kind !== 'battle' || this.mood !== E.boss) { this.mood = E.boss; this.put(battle(E.boss), 'battle', true, 0.62); } return; } if (this.kind === 'battle') { this.stopMusic(3); return; } for (const [, d] of this.discs) if (Math.hypot(d.x - E.x, d.y - E.y, d.z - E.z) < 60) { if (this.music) this.stopMusic(1); return; }
    if (this.music || E.paused) return; if ((this.quiet -= dt) > 0) return; const m = E.dim === 1 ? 'ember' : E.dim === 2 ? 'star' : E.under === 1 ? 'water' : E.deep ? 'cave' : E.mode === 1 && this.r() < 0.7 ? 'build' : E.night > 0.55 ? 'night' : /snow|ice|frozen|peaks/.test(E.biome) ? 'snow' : /ocean|beach/.test(E.biome) ? 'water' : 'day'; this.mood = m; this.put(this.r() < 0.12 && m === 'day' ? theme() : compose(m, Math.floor(this.r() * 1e9)), 'amb', false, 0.85);
  }
  now() { return { kind: this.kind, mood: this.mood, voices: this.voices, loops: Object.keys(this.loops), quiet: this.quiet, bufs: this.bufs.size, inst: this.ib.size }; }
}
export const WARM = ['click', 'slot', 'tick', 'pickup', 'hit', 'hurt_player', 'xp', ...['stone', 'grass', 'wood', 'gravel', 'sand', 'leaves', 'deep'].flatMap((m) => ['step_' + m, 'hit_' + m, 'break_' + m, 'place_' + m]), 'eat', 'splash', 'door_open', 'door_close', 'chest_open', 'chest_close', 'swing_weak', 'sweep', 'crit', 'bow', 'arrow_hit', 'fall_small', 'mob_mud_idle', 'mob_mud_hurt', 'mob_straw_idle', 'mob_straw_hurt', 'explode', 'mob_moo_idle', 'mob_baa_idle', 'mob_oink_idle', 'mob_cluck_idle', 'craft', 'award', 'levelup'];
