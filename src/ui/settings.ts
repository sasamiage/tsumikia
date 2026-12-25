// 設定(端末ごとに保存する)
export const NATIVE: any = (globalThis as any).Tsumikia || null; // APKの中だけにある
export interface Act { id: string; ja: string; g: string; k: string[]; tip?: string }
const w = !NATIVE;
/** キーでできること。kは最初のわりあて */
export const ACTS: Act[] = [
  { id: 'fwd', ja: '前へ進む(2回で走る)', g: '動く', k: ['KeyW'] }, { id: 'back', ja: '後ろへ下がる', g: '動く', k: ['KeyS'] }, { id: 'left', ja: '左へ動く', g: '動く', k: ['KeyA'] }, { id: 'right', ja: '右へ動く', g: '動く', k: ['KeyD'] },
  { id: 'jump', ja: 'ジャンプ・上へ(2回で飛ぶ)', g: '動く', k: ['Space'] }, { id: 'sneak', ja: 'しゃがむ・下へ・降りる', g: '動く', k: ['ShiftLeft'] }, { id: 'sprint', ja: '走る', g: '動く', k: w ? ['KeyR'] : ['ControlLeft', 'KeyR'] },
  { id: 'lu', ja: '上を見る', g: '見る', k: ['ArrowUp', 'KeyI'] }, { id: 'ld', ja: '下を見る', g: '見る', k: ['ArrowDown', 'KeyK'] }, { id: 'll', ja: '左を見る', g: '見る', k: ['ArrowLeft', 'KeyJ'] }, { id: 'lr', ja: '右を見る', g: '見る', k: ['ArrowRight', 'KeyL'] }, { id: 'level', ja: 'まっすぐ前を見る', g: '見る', k: ['Semicolon'] }, { id: 'zoom', ja: '遠くを見る(押している間)', g: '見る', k: ['KeyC'] }, { id: 'view', ja: '視点の切りかえ', g: '見る', k: ['KeyV', 'F5'] },
  { id: 'atk', ja: 'こわす・攻撃する', g: '使う', k: ['KeyU', 'Enter'] }, { id: 'use', ja: '置く・使う・話す', g: '使う', k: ['KeyO', 'ShiftRight'] }, { id: 'pick', ja: '見ているブロックを手に持つ', g: '使う', k: ['KeyP'] }, { id: 'swap', ja: '左手と入れかえる', g: '使う', k: ['KeyF'] }, { id: 'drop', ja: '1つ落とす(Shiftで全部)', g: '使う', k: ['KeyQ'] },
  { id: 'prev', ja: '1つ左を持つ', g: '持ち物', k: ['KeyZ', 'BracketLeft'] }, { id: 'next', ja: '1つ右を持つ', g: '持ち物', k: ['KeyX', 'BracketRight'] }, ...Array.from({ length: 9 }, (_, i) => ({ id: 's' + (i + 1), ja: `手前の${i + 1}番を持つ`, g: '持ち物', k: ['Digit' + (i + 1), 'Numpad' + (i + 1)] })),
  { id: 'inv', ja: '持ち物・クラフト', g: '画面', k: ['KeyE', 'Tab'] }, { id: 'map', ja: '地図', g: '画面', k: ['KeyM'] }, { id: 'award', ja: '実績', g: '画面', k: ['KeyN'] }, { id: 'chat', ja: '会話・コマンド', g: '画面', k: ['KeyT'] }, { id: 'cmd', ja: 'コマンド( / から)', g: '画面', k: ['Slash'] }, { id: 'hud', ja: '表示をかくす', g: '画面', k: ['F1'] }, { id: 'shot', ja: '写真をとる', g: '画面', k: ['F2'] }, { id: 'dbg', ja: 'くわしい情報', g: '画面', k: ['F3'] }, { id: 'full', ja: '全画面', g: '画面', k: ['F11'] }, { id: 'pause', ja: 'メニュー', g: '画面', k: ['Escape', 'Backspace'] },
];
export const touchDev = (): boolean => { try { return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0; } catch { return false; } };
export interface Settings {
  fov: number; sens: number; ksens: number; psens: number; tsens: number; invY: boolean; bob: boolean; shake: boolean; fovfx: boolean; view: number; sim: number; scale: number; fps: number; gamma: number; bevel: number; clouds: number; shadows: boolean; wind: boolean; fancy: boolean; aa: boolean; parts: number;
  vAll: number; vMusic: number; vBlock: number; vMob: number; vPlayer: number; vEnv: number; vUI: number; vDisc: number; keys: Record<string, string[]>; tMode: string; tScale: number; tAlpha: number; tFix: boolean; tLeft: boolean; autoJump: boolean; tgSneak: boolean; tgSprint: boolean; ui: number; mini: boolean; coord: boolean; hints: boolean; vib: boolean; /** APKでの画面の向き */ orient: string; look: any; name: string; recent: string[]; sub: boolean; first: boolean; tpos: Record<string, [number, number]>; dbl: boolean;
}
export function defaults(): Settings {
  const t = touchDev(), mem = (navigator as any).deviceMemory || 4, cores = navigator.hardwareConcurrency || 4, low = t && (mem <= 3 || cores <= 4);
  return { fov: 72, sens: 1, ksens: 1, psens: 1, tsens: 1, invY: false, bob: true, shake: true, fovfx: true, view: t ? (low ? 5 : 7) : 10, sim: t ? 5 : 7, scale: 0, fps: 0, gamma: 0.3, bevel: 1, clouds: t ? 1 : 2, shadows: !t, wind: true, fancy: !low, aa: !low, parts: t ? 1 : 2,
    vAll: 0.8, vMusic: 0.6, vBlock: 1, vMob: 1, vPlayer: 1, vEnv: 0.9, vUI: 0.7, vDisc: 1, keys: Object.fromEntries(ACTS.map((a) => [a.id, a.k.slice()])), tMode: 'tap', tScale: 1, tAlpha: 0.9, tFix: false, tLeft: false, autoJump: t, tgSneak: false, tgSprint: false, ui: 1, mini: false, coord: false, hints: true, vib: true, orient: 'land', look: { skin: 1, hair: 0, eye: 0, wear: 0, pants: 0, style: 0, suit: 0 }, name: '', recent: [], sub: false, first: true, tpos: {}, dbl: true };
}
let S: Settings = null; const KEY = 'tsumikia.settings';
export function settings(): Settings { if (S) return S; S = defaults(); try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v) { for (const k in S) if (v[k] !== undefined && typeof v[k] === typeof (S as any)[k]) (S as any)[k] = v[k]; for (const a of ACTS) if (!Array.isArray(S.keys[a.id])) S.keys[a.id] = a.k.slice(); } } catch { /* 初めて */ } return S; }
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* 保存できない所でも遊べる */ } }
export function resetSettings() { const l = S.look, n = S.name; Object.assign(S, defaults()); S.look = l; S.name = n; S.first = false; saveSettings(); }
const KN: Record<string, string> = { Space: 'スペース', ShiftLeft: '左Shift', ShiftRight: '右Shift', ControlLeft: '左Ctrl', ControlRight: '右Ctrl', AltLeft: '左Alt', AltRight: '右Alt', MetaLeft: 'Meta', Enter: 'Enter', NumpadEnter: 'テンキーEnter', Escape: 'Esc', Backspace: 'Backspace', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', BracketLeft: '[', BracketRight: ']', Slash: '/', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Minus: '-', Equal: '=', Backquote: '`', Backslash: '\\', IntlRo: 'ろ', IntlYen: '¥', KanaMode: 'かな', Convert: '変換', NonConvert: '無変換', CapsLock: 'Caps', Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', M0: '左クリック', M1: '中クリック', M2: '右クリック', M3: '戻るボタン', M4: '進むボタン' };
export const keyName = (c: string): string => (!c ? '—' : KN[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'テンキー'));
/** codeが空の端末では、keyやkeyCodeから当てる */
export function codeOf(e: KeyboardEvent): string {
  if (e.code && e.code !== 'Unidentified') return e.code; const k = e.key || ''; if (/^[a-z]$/i.test(k)) return 'Key' + k.toUpperCase(); if (/^[0-9]$/.test(k)) return 'Digit' + k; const c = e.keyCode; if (c >= 65 && c <= 90) return 'Key' + String.fromCharCode(c); if (c >= 48 && c <= 57) return 'Digit' + (c - 48); if (c >= 96 && c <= 105) return 'Numpad' + (c - 96); if (c >= 112 && c <= 123) return 'F' + (c - 111);
  return ({ 32: 'Space', 13: 'Enter', 27: 'Escape', 8: 'Backspace', 9: 'Tab', 16: 'ShiftLeft', 17: 'ControlLeft', 18: 'AltLeft', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 191: 'Slash', 219: 'BracketLeft', 221: 'BracketRight', 186: 'Semicolon', 188: 'Comma', 190: 'Period', 189: 'Minus', 187: 'Equal', 192: 'Backquote', 46: 'Delete', 45: 'Insert', 36: 'Home', 35: 'End', 33: 'PageUp', 34: 'PageDown' } as Record<number, string>)[c] || (k === ' ' ? 'Space' : k.length > 1 ? k : '');
}
