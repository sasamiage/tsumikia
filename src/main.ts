// 入口。画面・世界・音・操作をつないで、毎コマ動かす。同じプログラムをワーカーとしても使う
import { Pool, workerMain } from './worker';
import { Renderer } from './render/renderer';
import { dayLight, newEnv, updateEnv } from './render/sky';
import { EntRender } from './render/entityrender';
import { Icons } from './render/icons';
import { Parts } from './render/particles';
import { M4, m4, mul, perspective, rotX, rotY, rotZ, translate } from './render/gl';
import { Maps } from './play/maps';
import { Control, lookTarget } from './play/control';
import { AudEnv, Audio, WARM } from './audio/audio';
import { Input } from './ui/input';
import { UI } from './ui/ui';
import { registerContainers } from './ui/containers';
import { registerMenus } from './ui/menus';
import { NATIVE, settings, touchDev } from './ui/settings';
import { icon, logo } from './ui/logo';
import { Game, newLevel } from './game';
import { runCommand } from './play/commands';
import { Player } from './entity/player';
import { World } from './world/world';
import { Mode } from './world/shapes';
import { B, BLOCKS, FULLCUBE, OPAQUE } from './world/blocks';
import { ITEM, ITEMS } from './item/items';
import { FX } from './item/effects';
import { ENCH } from './item/enchant';
import { SPEC } from './entity/mob';
import { BIOMES, isOcean } from './world/biomes';
import { WorldStore } from './save/db';
import { clamp, lerp, mod, wrapAngle } from './core/util';

declare const __VERSION__: string;
const PI = Math.PI;
/** 題の画面のうしろに見せる場所 */
interface View { s: number; x: number; y: number; z: number; yaw: number; pit: number; t: number; sw?: number }
export const VIEWS: View[] = [
  { s: 20240, x: 8, y: 0, z: 8, yaw: 0.6, pit: -0.12, t: 1500 }, // 朝の雪原
  { s: 20240, x: 830, y: 100, z: 236, yaw: 0.55, pit: -0.05, t: 11200 }, // 夕方のお城と紅葉
  { s: 20240, x: -395, y: 88, z: -95, yaw: -1.0, pit: -0.12, t: 3500 }, // 桜の岸べ
  { s: 20240, x: -584, y: 96, z: -170, yaw: 3.42, pit: -0.27, t: 23650 }, // 夜明けの村
];

class App {
  cv: HTMLCanvasElement; r: Renderer; g = new Game(); er: EntRender; icons: Icons; parts: Parts; maps: Maps; ctl: Control; audio = new Audio(); input: Input; ui: UI; pool: Pool;
  version = __VERSION__; view = 0; zoom = false; zoomK = 1; under = 0; /** 頭がうまっているブロック */ wall = 0; fps = 60; msR = 0; msT = 0; scale = 1; log: string[] = []; usedMouse = false; totemT = 0; endingSoon = false; wantIcon = false; settTab = 'view'; creCat = ''; bookOnly = false; newRec = 0; recT: any = 0;
  private last = 0; private acc = 0; private alpha = 1; private cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 70 }; private fovK = 1; private zoomS = 1; private bd = 0; private pbd = 0; private bk = 0; private pbk = 0; private busy = false; private wantShot = false; private errs = 0; private fancy: boolean; private touchPC: boolean; private n = 0;
  bg: World = null; private bgV: View = null; private bgT = 0; private fade: HTMLElement; private fadeK = 1; private away = false;
  constructor() {
    const S = settings(); this.cv = document.getElementById('cv') as HTMLCanvasElement; this.touchPC = touchDev(); this.r = new Renderer(this.cv, S.aa); this.r.env = newEnv(); const g = this.g; g.r = this.r;
    this.er = new EntRender(g, this.r); this.icons = new Icons(this.r, this.er); this.parts = new Parts(g, this.r, this.er); this.maps = new Maps(g, this.r); this.ctl = new Control(g); this.input = new Input(this); this.ui = new UI(this); registerContainers(this.ui); registerMenus(this.ui); this.input.onDev = (d) => this.ui.devChanged(d); if (this.touchPC) this.input.dev = 'touch';
    const G: any = g; g.ui = this.ui; g.audio = this.audio; g.parts = this.parts; g.maps = this.maps; G.view = 0; G.look = S.look; this.er.bob = (m) => this.bobM(m); const sv = g.save.bind(g); g.save = (f?: boolean) => { if (g.world) this.ui.hud.saveT = 1.1; return sv(f); };
    const cores = navigator.hardwareConcurrency || 4; this.pool = g.pool = new Pool(clamp(cores - 1, 1, this.touchPC ? 3 : 4), document.getElementById('game').textContent); this.audio.pool = this.pool;
    this.r.onRestore = () => { this.er.reset(); this.parts.reset(); this.pf = null; g.world?.remeshAll(); this.bg?.remeshAll(); };
    try { (globalThis as any).claude?.use?.('downloads')?.then((d: any) => (this.dl = d), () => {}); } catch { /* 無くてもよい */ }
    this.fade = document.createElement('div'); this.fade.id = 'fade'; this.cv.after(this.fade); this.fancy = S.fancy; this.auto = this.touchPC ? 0.8 : 1; this.apply(); addEventListener('resize', () => this.size()); addEventListener('orientationchange', () => setTimeout(() => this.size(), 200));
    addEventListener('beforeunload', (e) => { if (g.world && !NATIVE) { g.save(true); e.preventDefault(); (e as any).returnValue = ''; } }); addEventListener('pagehide', () => { if (g.world) g.save(true); }); this.ui.devChanged(this.input.dev); this.audio.warm(WARM);
  }
  start() { this.title(); this.last = performance.now(); requestAnimationFrame(this.loop); }
  // ================================ 設定・画面の大きさ ================================
  private auto = 1; private top = 2; private slowN = 0; private fastN = 0; private meas = 0; private measN = 0; private measT = 0;
  apply() {
    const S = settings(), o = this.r.opts, g = this.g; o.bevel = S.bevel; o.clouds = S.clouds; o.shadows = S.shadows; o.wind = S.wind; o.fancy = S.fancy; if (S.fancy !== this.fancy) { this.fancy = S.fancy; g.world?.redrawAll(); this.bg?.redrawAll(); } this.parts.level = S.parts; g.viewR = S.view; g.simR = S.sim; if (g.world) { g.world.viewR = S.view; g.world.simR = Math.min(S.sim, S.view); this.r.dirtyVis = true; } (g as any).look = S.look; NATIVE?.orient?.(S.orient); this.audio.volumes(); this.ui.resize(); this.ui.hud.drawGuide(); this.size();
  }
  size() { const S = settings(), d = Math.min(devicePixelRatio || 1, 2); this.scale = S.scale || this.auto; this.r.resize(Math.round(innerWidth * d * this.scale), Math.round(innerHeight * d * this.scale)); }
  /** 重いときは画面をあらく、軽いときは細かくする(「自動」のとき) */
  private adapt(ms: number) {
    this.meas += ms; this.measN++; this.measT += ms; if (this.measT < 1000) return; const av = this.meas / this.measN, own = this.msR + this.msT; this.meas = this.measN = this.measT = 0; this.fps = 1000 / av; if (settings().scale) return; const cap = settings().fps === 30 ? 40 : 23;
    if (av > cap && this.auto > 0.45) { this.fastN = 0; if (++this.slowN >= 2) { this.slowN = 0; this.top = Math.max(0.5, this.auto - 0.05); this.auto = Math.max(0.45, this.auto - (av > 40 ? 0.15 : 0.08)); this.size(); } } else { this.slowN = 0; if (av < cap - 4 && own < 9 && this.auto < Math.min(1, this.top)) { if (++this.fastN >= 6) { this.fastN = 0; this.auto = Math.min(1, this.auto + 0.05); this.size(); } } else this.fastN = 0; }
  }
  // ================================ 題の画面・始める・やめる ================================
  title() { document.body.classList.remove('world'); this.ui.closeAll(); this.ui.open('title'); this.view = (this.g as any).view = 0; this.zoom = false; if (!this.bg) { const v = (this.bgV = VIEWS[Math.floor(Math.random() * VIEWS.length)]), G: any = { r: this.r, store: null, level: { rules: {} }, player: { x: v.x, z: v.z }, loadEnts() {}, remap: null, skyDark: () => 0 }; this.bg = new World(G, 0, v.s, 'normal', this.pool); this.bg.viewR = clamp(settings().view, 5, 9); this.bgT = 0; this.fadeK = 1; } this.input.unlock(); }
  private closeBg() { if (this.bg) { this.bg.close(); this.bg = null; } this.fadeK = 0; this.fade.style.opacity = '0'; }
  playing(): boolean { return !!this.g.world && !!this.g.player && !this.ui.top && !this.ui.loading_ && !this.busy; }
  private wait = (ms = 0) => new Promise((q) => setTimeout(q, ms));
  async play(L: any) {
    if (this.busy) return; this.busy = true; const ui = this.ui, g = this.g; ui.loading(0, '準備しています'); await this.wait(20);
    try {
      this.closeBg(); while (!this.icons.done && !this.r.lost) { this.icons.step(); await this.wait(); } const S = settings(); g.viewR = S.view; g.simR = S.sim; this.maps.reset(); this.parts.clear(); this.ctl.clear(); this.input.tSneak = this.input.tSprint = false; this.log.length = 0; this.totemT = 0; this.endingSoon = false;
      const st = await new WorldStore(L.id).open(); await g.start(L, st, this.pool, (k, t) => ui.loading(k, t)); this.acc = 0; this.bk = this.pbk = 0; document.body.classList.add('world'); ui.hud.reset(); ui.touch.layout(); this.audio.stopMusic(1.5); g.save(false).catch((e) => console.warn('保存できない', e)); this.busy = false; const dead = g.player.hp <= 0; ui.loading(-1, ''); if (dead && !ui.top) ui.died(g.player, 'もう一度立ち上がろう');
      if (!dead && this.usedMouse && this.input.dev === 'kb') { this.input.lock(); setTimeout(() => { if (this.playing() && !this.input.locked && !this.input.noLock && this.input.dev === 'kb') ui.toast('画面を押すと、マウスで見回せる'); }, 1500); } this.wake();
    } catch (e) { console.error(e); this.busy = false; g.world?.close(); g.world = null; g.player = null; g.level = null; ui.loading(-1, ''); this.title(); ui.ask('この世界を始められませんでした。\n' + ((e as any)?.message || e), null); }
  }
  async leave() {
    if (this.busy || !this.g.world) return; const ui = this.ui, g = this.g; if (g.trip) return; this.wantIcon = true; try { this.render(0); } catch { /* 絵が撮れなくてもよい */ } this.busy = true; ui.loading(0.3, '保存しています'); await this.wait(30); try { await g.stop(); } catch (e) { console.error(e); } this.busy = false; ui.loading(-1, ''); this.title();
  }
  quit() { if (NATIVE?.quit) this.ui.ask('ツミキアを終わる?', () => NATIVE.quit(), '終わる', 'まだ遊ぶ'); }
  hidden() { if (this.away) return; this.away = true; if (this.g.world && !this.busy) { this.g.save(true).catch(() => {}); if (this.playing()) this.ui.pause(); } this.audio.pause(true); }
  shown() { this.away = false; this.last = performance.now(); this.audio.pause(false); this.size(); this.wake(); }
  gesture() { if (!document.hasFocus()) window.focus(); /* 枠の中で開かれたとき、キーを受け取れるように */ this.audio.start(); }
  private wl: any = null; private async wake() { if (NATIVE || !this.touchPC || !this.g.world) return; try { if (!this.wl || this.wl.released) this.wl = await (navigator as any).wakeLock?.request?.('screen'); } catch { /* なくてもよい */ } }
  // ================================ 操作 ================================
  slot(n: number, rel = false) { const p = this.g.player; if (!p || p.hp <= 0) return; const s = rel ? mod(p.sel + n, 9) : n; if (s === p.sel) return; if (p.using && !p.using.hand) p.using = null; p.sel = s; p.eq[0] = p.inv[s]; p.atk = 0; this.audio.ui('slot', 0.22, 1); }
  cycleView() { this.view = (this.view + 1) % 3; (this.g as any).view = this.view; }
  shot() { this.wantShot = true; }
  async fullscreen() { if (NATIVE) return; const d: any = document, e: any = d.documentElement; try { if (d.fullscreenElement) await d.exitFullscreen(); else { await e.requestFullscreen({ navigationUI: 'hide' }); (screen.orientation as any)?.lock?.('landscape')?.catch?.(() => {}); (navigator as any).keyboard?.lock?.(['Escape', 'Tab', 'ControlLeft', 'KeyW', 'KeyS', 'KeyD', 'KeyA', 'KeyE', 'KeyQ', 'KeyR', 'KeyF', 'KeyT', 'KeyN'])?.catch?.(() => {}); } } catch { this.ui.toast('この場所では全画面にできない'); } }
  private dl: any = null;
  /** ファイルとして端末に残す */
  async saveFile(name: string, data: Uint8Array | Blob, mime: string) {
    if (NATIVE?.saveBegin) { const u = data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data; const id = NATIVE.saveBegin(name, mime), Q = 0x30000; for (let i = 0; i < u.length; i += Q) { const p = u.subarray(i, i + Q); let s = ''; for (let j = 0; j < p.length; j += 8192) s += String.fromCharCode.apply(null, p.subarray(j, j + 8192) as any); NATIVE.saveChunk(id, btoa(s)); if (i % (Q * 8) === 0) await this.wait(); } const at = NATIVE.saveEnd(id); this.ui.toast(at ? `${at} に保存した` : '保存できなかった'); return; }
    const blob = data instanceof Blob ? data : new Blob([data as any], { type: mime });
    if ((globalThis as any).claude?.use) { // claude.ai のページの中: 専用の窓口から渡す(使える拡張子が決まっているので .zip にする)
      if (!this.dl) { this.ui.toast('この場所ではファイルに残せない'); return; } const nm = name.replace(/\.tsumiki$/, '.zip');
      try { await this.dl.save({ filename: nm, data: blob }); this.ui.toast(`「${nm}」を保存した`); } catch (e) { this.ui.toast((e as any)?.code === 'declined' ? '保存をやめた' : 'この場所ではファイルに残せない'); } return;
    }
    const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); this.ui.toast(`「${name}」を保存した`);
  }
  /** 動作確認の道具からも呼べるように */
  newLevel = newLevel; testing() { return { ITEMS, ITEM, BLOCKS, SPEC, FX, ENCH, B, S: settings() }; } runCommand(t: string, say: (s: string) => void) { const p = this.g.player; return runCommand(this.g, t, { x: p.x, y: p.y, z: p.z, say } as any); }
  logo() { return logo(20); } icon(n: number, round = true, pad = 0, part = '') { return icon(n, round, pad, part); }
  // ================================ 毎コマ ================================
  private loop = (now: number) => {
    requestAnimationFrame(this.loop); const S = settings(); if (S.fps && now - this.last < 1000 / S.fps - 3) return; const raw = now - this.last; this.last = now; if (this.away && raw < 1) return;
    try { this.step(Math.min(0.1, raw / 1000), raw); } catch (e) { if (this.errs++ < 30) console.error('コマの処理でエラー', e); this.g.lastErr = String((e as any)?.stack || e); }
  };
  private step(dt: number, raw: number) {
    const g = this.g, ui = this.ui; this.n++; this.input.frame(dt); ui.touch.frame(); const live = !!g.world && !!g.player && !ui.loading_ && !this.busy, stop = !live || this.away || ui.stack.some((s) => s.pauses);
    if (live) {
      const t0 = performance.now(); if (!stop) { this.acc = Math.min(this.acc + dt * 20, 5.99); while (this.acc >= 1) { this.acc--; this.tick(); if (!g.world || g.trip) { this.acc = 0; break; } } } const t1 = performance.now(); this.msT += (t1 - t0 - this.msT) * 0.06;
      if (g.world && !g.trip) { g.world.update(g.player.x, g.player.z, this.touchPC ? 4 : 5); this.pool.pump(8); this.render(dt); this.msR += (performance.now() - t1 - this.msR) * 0.06; if (raw < 250) this.adapt(raw); if (this.wantShot) this.photo(); ui.hud.update(dt); }
      if (!g.trip && this.endingSoon) { this.endingSoon = false; ui.open('ending'); }
    } else if (this.bg && !ui.loading_) { this.backdrop(dt); this.pool.pump(12); if (raw < 250) this.adapt(raw); } else this.pool.pump(20);
    this.totem(dt); ui.frame(dt); this.sound(dt, live, stop); if (!live || stop || ui.top) { if (!this.icons.done && this.n % 3 === 0) this.icons.step(); else if (this.n % 2) this.audio.warm(); } else if (this.n % 8 === 0) this.audio.warm();
  }
  private tick() {
    const g = this.g, p = g.player; this.ctl.tick(p); g.tick(); if (!g.world) return; this.ui.touch.tick(); this.parts.tick(); this.maps.update(); this.ui.top?.tick(); const d = Math.hypot(p.x - p.px, p.z - p.pz); this.pbd = this.bd; this.pbk = this.bk; this.bd += d * 0.6; this.bk += ((p.ground && p.hp > 0 && !p.flying && !p.ride ? Math.min(0.1, d) : 0) - this.bk) * 0.4; if (p.age % 10 === 0) this.sense(p);
  }
  private bobM(m: M4) { if (!settings().bob || this.view) return; const a = this.alpha, d = lerp(this.pbd, this.bd, a) * PI, k = lerp(this.pbk, this.bk, a); if (k < 0.0004) return; translate(m, Math.sin(d) * k * 0.5, -Math.abs(Math.cos(d) * k), 0); rotZ(m, Math.sin(d) * k * 0.052); rotX(m, Math.abs(Math.cos(d - 0.2) * k) * 0.087); }
  // ================================ 見る所 ================================
  private camera(dt: number, a: number) {
    const g = this.g, p = g.player, w = g.world, S = settings(), c = this.cam; let x = lerp(p.px, p.x, a), y = lerp(p.py, p.y, a) + lerp(p.peye, p.eyeH, a), z = lerp(p.pz, p.z, a), yaw = p.yaw, pit = p.pitch, roll = 0;
    if (p.hurtT > 0 && S.shake && p.hp > 0) { const k = clamp((p.hurtT - a) / 10, 0, 1), q = Math.sin(k ** 4 * PI) * 0.2; roll -= q * Math.cos(p.hurtDir); pit += q * Math.sin(p.hurtDir) * 0.5; } if (p.hp <= 0) { const k = Math.min(1, (p.deathT + a) / 16); roll += k * 0.45; y -= k * 0.9; }
    if (g.shakeT > 0 && S.shake) { const k = Math.min(1, g.shakeT / 14) * 0.022, t = performance.now() / 1000; pit += Math.sin(t * 71) * k; yaw += Math.sin(t * 57 + 1) * k; roll += Math.sin(t * 63 + 2) * k; } if (p.has('nausea')) { const t = performance.now() / 1000; roll += Math.sin(t * 1.3) * 0.12; pit += Math.sin(t * 0.9) * 0.05; }
    if (this.view) { if (this.view === 2) { yaw += PI; pit = -pit; } const cp = Math.cos(pit), dx = Math.sin(yaw) * cp, dy = -Math.sin(pit), dz = Math.cos(yaw) * cp; let D = p.ride?.width > 1.5 ? 6 : 4.2; for (let i = 0; i < 8; i++) { const h = w.ray(x + ((i & 1) - 0.5) * 0.24, y + (((i >> 1) & 1) - 0.5) * 0.24, z + (((i >> 2) & 1) - 0.5) * 0.24, dx, dy, dz, D, Mode.COL); if (h && h.dist - 0.12 < D) D = Math.max(0.1, h.dist - 0.12); } x += dx * D; y += dy * D; z += dz * D; }
    let k = 1; if (S.fovfx) { if (p.flying) k *= 1.06; if (p.sprint) k *= 1.12; if (p.glide) k *= 1.08; const sp = p.amp('speed') - p.amp('slow'); k *= 1 + clamp(sp, -4, 6) * 0.03; if (p.using?.i === 'bow') { const t = Math.min(1, (p.using.t + a) / 20); k *= 1 - t * t * 0.16; } if (this.under === 1) k *= 0.93; } const zm = p.using?.i === 'spyglass' && !this.view ? 0.1 : this.zoom ? 0.28 : 1, e = 1 - Math.exp(-dt * 11); this.fovK += (k - this.fovK) * e; this.zoomS += (zm - this.zoomS) * (1 - Math.exp(-dt * 20)); this.zoomK = Math.max(0.1, this.zoomS);
    c.x = x; c.y = y; c.z = z; c.yaw = yaw; c.pitch = pit; c.roll = roll; c.fov = clamp(S.fov * this.fovK * this.zoomS, 3, 150);
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), id = w.get(X, Y, Z) >> 4; this.under = w.fluidH(X, Y, Z, B.water) > y - Y ? 1 : w.fluidH(X, Y, Z, B.lava) > y - Y ? 2 : id === B.fresh_snow ? 3 : 0; const s = w.get(X, Y, Z); this.wall = !this.view && !p.spectator && w.loaded(X, Z) && FULLCUBE[s] && OPAQUE[s] ? s : 0;
  }
  private render(dt: number) {
    const g = this.g, r = this.r, w = g.world, p = g.player, L = g.level, ui = this.ui, S = settings(); if (r.lost) return; const a = (this.alpha = clamp(this.acc, 0, 1)); this.camera(dt, a); const c = this.cam, bi = w.biome(Math.floor(c.x), Math.floor(c.z)); this.er.bob = (m) => this.bobM(m);
    updateEnv(r.env, { dim: w.dim, time: (L.time + a) % 24000, day: g.day, rain: w.dim ? 0 : L.rain, thunder: w.dim ? 0 : L.thunder, flash: g.flash, biome: bi, viewR: w.viewR, under: this.under, dt, gamma: S.gamma, night: p.has('night') ? 1 : 0, y: c.y, blind: p.has('blind') ? 1 : 0, boss: w.dim === 2 && g.bosses.length ? 1 : 0, waterC: BIOMES[bi]?.water ?? 0x3a7ad8 });
    r.setCamera(c, (m) => this.bobM(m)); r.begin(w, dt); r.opaque(); const T = (this.ctl.last = p.hp > 0 && !p.bed ? lookTarget(p, a) : { h: null, e: null, d: 99, hy: 0 }); (g as any).aimed = T.e; this.er.draw(a); r.sky(); r.clouds(); this.aim(p, w, T.h); r.trans(); this.parts.draw(a); if (w.dim === 0 && !this.under) r.weather((x, z) => [w.topY(x, z), BIOMES[w.biome(x, z)]?.rain || 0], L.rain);
    if (this.wantIcon) { this.wantIcon = false; this.thumb(L); } if (!ui.hud.hidden && p.hp > 0) this.er.hand(a, dt);
  }
  /** ねらっているブロックの枠と、掘っているひび */
  private aim(p: Player, w: World, h: any) {
    if (this.ui.hud.hidden || p.spectator) return; const d = p.dig, tap = this.input.dev === 'touch' && settings().tMode === 'tap' && this.view === 0, px = Math.max(1.4, (2 * this.r.h) / 720); if (d && d.p > 0) { const s = w.get(d.x, d.y, d.z); if (s) { let b = w.boxesAt(d.x, d.y, d.z, Mode.VIS); if (!b.length) b = w.boxesAt(d.x, d.y, d.z, Mode.SEL); this.r.crack(b, d.p); } }
    if (!h || (tap && !d)) return; const e = 0.002, bs = w.boxesAt(h.x, h.y, h.z, Mode.SEL).map((b) => [b[0] - e, b[1] - e, b[2] - e, b[3] + e, b[4] + e, b[5] + e]); this.r.boxes(bs, [0.04, 0.02, 0.06, 0.62], px);
  }
  private thumb(L: any) { try { const c = document.createElement('canvas'); c.width = 160; c.height = 90; const W = this.cv.width, H = this.cv.height, k = Math.min(W / 16, H / 9), x = c.getContext('2d'); x.drawImage(this.cv, (W - k * 16) / 2, (H - k * 9) / 2, k * 16, k * 9, 0, 0, 160, 90); L.icon = c.toDataURL('image/jpeg', 0.74); } catch (e) { console.warn('絵が撮れない', e); } }
  private photo() { this.wantShot = false; const d = new Date(), q = (v: number) => String(v).padStart(2, '0'), n = `ツミキア_${d.getFullYear()}${q(d.getMonth() + 1)}${q(d.getDate())}_${q(d.getHours())}${q(d.getMinutes())}${q(d.getSeconds())}.png`; this.render(0); this.cv.toBlob((b) => { if (b) { this.audio.ui('click', 0.6, 1.4); this.saveFile(n, b, 'image/png'); } }, 'image/png'); }
  /** 題の画面のうしろの景色 */
  private backdrop(dt: number) {
    const w = this.bg, v = this.bgV, r = this.r; if (r.lost) return; const ok = this.bgT > 0; if (!ok && (w.progress(Math.min(4, w.viewR)) > 0.985 || this.fadeK < 0)) this.bgT = 0.001; if (ok) { this.bgT += dt; if (this.fadeK > 0) { this.fadeK = Math.max(0, this.fadeK - dt * 0.9); this.fade.style.opacity = String(this.fadeK); } } w.update(v.x, v.z, 6);
    const t = this.bgT, y = v.y || w.surface(Math.floor(v.x), Math.floor(v.z)) + 3, bi = w.biome(Math.floor(v.x), Math.floor(v.z)); updateEnv(r.env, { dim: 0, time: v.t + t * 3, day: 0, rain: 0, thunder: 0, flash: 0, biome: bi, viewR: w.viewR, under: 0, dt, gamma: settings().gamma, night: 0, y, blind: 0, boss: 0, waterC: BIOMES[bi].water }); r.setCamera({ x: v.x, y: y + Math.sin(t * 0.21) * 0.5, z: v.z, yaw: v.yaw + Math.sin(t * 0.05) * (v.sw ?? 0.4), pitch: v.pit + Math.sin(t * 0.13) * 0.015, roll: 0, fov: innerWidth < innerHeight ? 78 : 62 }); r.begin(w, dt); r.opaque(); r.sky(); r.clouds(); r.trans();
  }
  // ================================ 音のための、まわりのようす ================================
  private env: AudEnv = { x: 0, y: 80, z: 0, yaw: 0, dim: 0, under: 0, rain: 0, snow: false, thunder: 0, night: 0, biome: 'plains', temp: 0.8, roof: 0, deep: false, boss: '', mode: 0, title: true, paused: false, mv: 0, fire: 0, sea: 0 }; private roof = 0; private fire = 0; private sea = 0;
  private sense(p: Player) {
    const w = this.g.world, X = Math.floor(p.x), Y = Math.floor(p.ey), Z = Math.floor(p.z), sky = w.hasSky ? w.lit(X, Y, Z) >> 4 : 0; this.roof = w.hasSky ? clamp(1 - (sky - 3) / 10, 0, 1) : 1; this.env.deep = w.hasSky && sky === 0 && Y < w.topY(X, Z) - 8 && Y < 62; if (p.age % 20) return; let f = 0; for (let y = -3; y <= 4; y++) for (let z = -5; z <= 5; z++) for (let x = -5; x <= 5; x++) { const s = w.get(X + x, Y + y, Z + z), i = s >> 4; if (i === B.fire || i === B.lava || (i === B.campfire && s & 4)) f += (i === B.lava ? 0.18 : 0.8) / (1 + (x * x + y * y + z * z) * 0.22); } this.fire = Math.min(1, f);
    let n = 0; if (w.dim === 0) for (let k = 0; k < 8; k++) if (isOcean(w.biome(X + Math.round(Math.cos(k * 0.785) * 20), Z + Math.round(Math.sin(k * 0.785) * 20)))) n++; this.sea = (n / 8) * clamp(1.4 - Math.abs(p.y - 71) / 26, 0, 1);
  }
  private sound(dt: number, live: boolean, stop: boolean) {
    const E = this.env, g = this.g, e = 1 - Math.exp(-dt * 2.5); if (live && g.world && g.player) { const p = g.player, c = this.cam, w = g.world, b = BIOMES[w.biome(Math.floor(p.x), Math.floor(p.z))], bs: any = g.bosses.find((q) => q.dist(p) < 170); E.x = lerp(p.px, p.x, this.alpha); E.y = p.y + p.eyeH; E.z = lerp(p.pz, p.z, this.alpha); E.yaw = c.yaw; E.dim = w.dim; E.under = this.under; E.rain = w.dim ? 0 : b?.rain ? g.level.rain : 0; E.snow = b?.rain === 2; E.thunder = g.level.thunder; E.night = w.dim ? 0 : 1 - dayLight(g.dayT); E.biome = b?.name || ''; E.temp = b?.temp ?? 0.8; E.roof += (this.roof - E.roof) * e; E.boss = bs ? (bs.type === 'yamata' ? 'yamata' : 'whale') : ''; E.mode = p.mode; E.title = false; E.paused = stop; E.mv = p.glide || (!p.flying && p.vy < -0.4) ? Math.hypot(p.vx, p.vy, p.vz) : 0; E.fire += (this.fire - E.fire) * e; E.sea += (this.sea - E.sea) * e; } else if (!this.busy && !this.ui.loading_) { E.title = true; E.rain = E.fire = E.mv = E.sea = E.under = E.night = 0; E.dim = 0; E.boss = ''; E.biome = ''; }
    this.audio.update(dt, E);
  }
  // ================================ 演出 ================================
  private te: HTMLElement = null;
  private totem(dt: number) { if (this.totemT <= 0) return; if (!this.te) { this.te = document.createElement('div'); this.te.id = 'totem'; this.te.append(this.icons.make('omamori')); document.body.append(this.te); } this.totemT -= dt / 2.2; const t = 1 - this.totemT, k = Math.min(1, t * 4) * (t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1); this.te.style.opacity = String(Math.min(1, k * 1.5)); this.te.style.transform = `translate(-50%,-50%) scale(${0.3 + k * 1.1}) rotateY(${t * 1080}deg)`; if (this.totemT <= 0) { this.te.remove(); this.te = null; } }
  // ================================ 自分や動物の姿(持ち物の画面など) ================================
  private pf: any = null; private dummy: Player = null;
  portrait(cv: HTMLCanvasElement, e: any, yaw: number) {
    const r = this.r, gl = r.gl, er: any = this.er; if (r.lost) return; const q = Math.min(devicePixelRatio || 1, 2), W = Math.min(420, Math.round(cv.clientWidth * q)), H = Math.min(560, Math.round(cv.clientHeight * q)); if (W < 8 || H < 8) return;
    let F = this.pf; if (!F || F.W !== W || F.H !== H) { if (F) { gl.deleteFramebuffer(F.f0); gl.deleteFramebuffer(F.f1); for (const b of F.b) gl.deleteRenderbuffer(b); } const ms = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0), rb = (f: number, s: number) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); if (s) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, f, W, H); else gl.renderbufferStorage(gl.RENDERBUFFER, f, W, H); return b; }, c0 = rb(gl.RGBA8, ms), z0 = rb(gl.DEPTH_COMPONENT24, ms), c1 = rb(gl.RGBA8, 0), f0 = gl.createFramebuffer(), f1 = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z0); gl.bindFramebuffer(gl.FRAMEBUFFER, f1); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c1); F = this.pf = { W, H, f0, f1, b: [c0, z0, c1], px: new Uint8Array(W * H * 4) }; }
    let p = e; if (!p) { p = this.dummy ||= new Player(); p.age = performance.now() / 50; } const h = Math.max(0.6, p.h || 1.8), wd = Math.max(0.6, p.width || 0.6), D = Math.max((h * 0.62) / Math.tan(0.24), (wd * 1.15) / Math.tan(0.24) / Math.min(1, W / H)), by = p.pbody === undefined ? p.yaw : p.bodyYaw ?? p.yaw, P = m4(), V = m4(), vp = m4(); perspective(P, 0.48, W / H, 0.1, 60); translate(V, 0, 0, -D); rotX(V, 0.1); rotY(V, PI + yaw - by); translate(V, 0, -h * 0.5, 0); mul(vp, P, V);
    const env = r.env, py = p.pyaw, pp = p.ppitch, pb = p.pbody, c = r.cam; r.env = { ...newEnv(), skyL: [1.05, 1.04, 1.02], blockL: [0, 0, 0], amb: 0, fog0: 900, fog1: 1000 }; r.cam = { ...c, x: p.x, y: p.y, z: p.z }; gl.bindFramebuffer(gl.FRAMEBUFFER, F.f0); gl.viewport(0, 0, W, H); gl.depthMask(true); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, r.blockTex);
    try { er.port = true; er.cvp = vp; er.begin(vp); if (p.pbody !== undefined) p.pbody = p.bodyYaw; p.pyaw = p.yaw; p.ppitch = p.pitch; er.living(p, 1, 0, 0, 0, [1, 0], 99); } catch (x) { if (this.errs++ < 30) console.error('姿が描けない', x); } er.port = false; er.cvp = null; er.inEnt = false; r.env = env; r.cam = c; p.pyaw = py; p.ppitch = pp; if (pb !== undefined) p.pbody = pb; if (er.tags.length) er.tags.length = 0;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.f0); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F.f1); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, F.f1); const o = F.px as Uint8Array; gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, o); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, r.w, r.h);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } const x = cv.getContext('2d'), im = x.createImageData(W, H), d = im.data; for (let y = 0; y < H; y++) for (let i = 0, s = (H - 1 - y) * W * 4, t = y * W * 4; i < W; i++, s += 4, t += 4) { const al = o[s + 3]; if (!al) continue; const k = 255 / al; d[t] = Math.min(255, o[s] * k); d[t + 1] = Math.min(255, o[s + 1] * k); d[t + 2] = Math.min(255, o[s + 2] * k); d[t + 3] = al; } x.putImageData(im, 0, 0);
  }
}

function main() {
  try { NATIVE?.ready?.(); } catch { /* 知らせられなくても動く */ }
  const boot = document.getElementById('boot'), fail = (t: string) => { if (boot) { boot.innerHTML = ''; const e = document.createElement('p'); e.textContent = t; boot.append(e); boot.style.display = ''; } };
  try { const a = new App(); (globalThis as any).app = a; boot?.remove(); a.start(); } catch (e) { console.error(e); boot?.setAttribute('data-e', '1'); fail(String((e as any)?.message || e)); }
}
void wrapAngle;
if (typeof document === 'undefined') workerMain();
else setTimeout(main, 30);
