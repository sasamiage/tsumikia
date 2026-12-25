// 時刻・天気・地域から、空と光の色を決める
import { BIOMES } from '../world/biomes';
import { clamp, lerp, smooth } from '../core/util';

export type V3 = [number, number, number];
export interface Env {
  zen: V3; hor: V3; glow: V3; sun: V3; moon: V3; skyL: V3; blockL: V3; amb: number;
  fog0: number; fog1: number; fogD: number; stars: number; phase: number; rain: number; dim: number; day: number; cloud: V3; sunY: number;
}
const rgb = (n: number): V3 => [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
const mx = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const sc = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const newEnv = (): Env => ({ zen: [0.3, 0.5, 0.9], hor: [0.7, 0.8, 0.95], glow: [0, 0, 0], sun: [0, 1, 0], moon: [0, -1, 0], skyL: [1, 1, 1], blockL: [1, 0.8, 0.6], amb: 0.03, fog0: 80, fog1: 128, fogD: 0, stars: 0, phase: 0, rain: 0, dim: 0, day: 1, cloud: [1, 1, 1], sunY: 1 });
let bz: V3 = null, bh: V3 = null, lastDim = -1;
/** 太陽の角度: 0=日の出 6000=正午 12000=日没 18000=真夜中 */
export function sunVec(t: number): V3 {
  const a = (t / 24000) * Math.PI * 2, z = 0.28;
  const k = 1 / Math.sqrt(1 + z * z * 1);
  return [Math.cos(a) * k, Math.sin(a) * k, z * k]; // 日本と同じように少し南へかたむける
}
/** 空の明るさ 0..1(敵の発生や日照計にも使う) */
export function dayLight(t: number): number { return smooth(-0.16, 0.22, Math.sin((t / 24000) * Math.PI * 2)); }

export function updateEnv(e: Env, o: { dim: number; time: number; day: number; rain: number; thunder: number; flash: number; biome: number; viewR: number; under: number; dt: number; gamma: number; night: number; y: number; blind: number; boss: number; waterC: number }) {
  const b = BIOMES[o.biome] || BIOMES[9];
  const tz = rgb(b.sky), th = rgb(b.fog);
  if (!bz || lastDim !== o.dim) { bz = tz; bh = th; lastDim = o.dim; }
  const k = clamp(o.dt * 1.2, 0, 1);
  bz = mx(bz, tz, k); bh = mx(bh, th, k);
  const S = sunVec(o.time);
  e.dim = o.dim; e.sunY = S[1]; e.phase = ((o.day % 8) + 8) % 8 / 8;
  const day = o.dim === 0 ? dayLight(o.time) : 1;
  e.day = day; e.rain = o.rain;
  const R = o.viewR * 16;
  e.fog1 = R - 4; e.fog0 = R * 0.62; e.fogD = 0; e.stars = 0;
  if (o.dim === 0) {
    const tw = smooth(0.34, 0.0, Math.abs(S[1])) * (S[1] > -0.25 ? 1 : 0); // 朝夕
    let zen = mx([0.018, 0.028, 0.085], bz, day), hor = mx([0.055, 0.085, 0.175], bh, day);
    zen = mx(zen, [0.33, 0.30, 0.58], tw * 0.45); hor = mx(hor, [0.98, 0.62, 0.42], tw * 0.62);
    const g = o.rain;
    const gz: V3 = sc([0.42, 0.47, 0.54], 0.10 + 0.9 * day), gh: V3 = sc([0.56, 0.60, 0.65], 0.12 + 0.88 * day);
    zen = mx(zen, sc(gz, 1 - o.thunder * 0.45), g * 0.88); hor = mx(hor, sc(gh, 1 - o.thunder * 0.45), g * 0.88);
    e.zen = zen; e.hor = hor;
    e.glow = sc([1.0, 0.52, 0.22], (tw * 0.75 + day * 0.10) * (1 - g * 0.9));
    e.sun = S; e.moon = [-S[0], -S[1], -S[2] * 0.6]; { const l = Math.hypot(...e.moon); e.moon = sc(e.moon, 1 / l); }
    e.stars = smooth(0.12, -0.16, S[1]) * (1 - g);
    const dayC: V3 = mx([1.0, 0.985, 0.95], [1.0, 0.80, 0.62], tw * 0.75);
    const moonK = 0.16 + 0.10 * Math.abs(Math.cos(e.phase * Math.PI));
    e.skyL = mx(sc([0.55, 0.70, 1.15], moonK), dayC, day);
    e.skyL = sc(e.skyL, (1 - g * 0.22 - o.thunder * 0.16));
    if (o.flash > 0) { e.skyL = mx(e.skyL, [1.1, 1.15, 1.3], o.flash); e.zen = mx(e.zen, [0.75, 0.8, 0.95], o.flash * 0.6); e.hor = mx(e.hor, [0.8, 0.85, 1], o.flash * 0.6); }
    e.fog0 = lerp(e.fog0, R * 0.30, g * 0.8); 
    e.amb = 0.028;
    e.cloud = sc(mx([0.16, 0.19, 0.30], mx([1, 1, 1], [1.0, 0.80, 0.72], tw * 0.8), day), 1 - g * 0.35);
  } else if (o.dim === 1) {
    e.zen = bz; e.hor = bh; e.glow = [0, 0, 0]; e.sun = [0.3, 0.9, 0.3]; e.moon = [0, -1, 0]; e.skyL = [0, 0, 0]; e.amb = 0.34; e.fog1 = Math.min(e.fog1, 104); e.fog0 = e.fog1 * 0.18;
    e.cloud = [0, 0, 0];
  } else {
    e.zen = [0.028, 0.020, 0.085]; e.hor = [0.075, 0.055, 0.17]; e.glow = [0, 0, 0]; e.sun = [0.2, 0.95, 0.2]; e.moon = [0, -1, 0]; e.skyL = [0, 0, 0]; e.amb = 0.62; e.fog0 = e.fog1 * 0.7;
    if (o.boss) e.fog0 = e.fog1 * 0.4;
  }
  e.amb += o.gamma * 0.10 + o.night * 0.75;
  e.blockL = [1.14, 0.90, 0.62];
  if (o.under === 1) { // 水中
    const w = rgb(o.waterC), l = 0.22 + 0.78 * day; e.zen = e.hor = sc([w[0] * 0.55, w[1] * 0.75, w[2] * 0.9], l * (o.dim ? 0.6 : 1)); e.glow = [0, 0, 0]; e.fogD = 0.038 - o.night * 0.012;
  } else if (o.under === 2) { e.zen = e.hor = [0.78, 0.23, 0.03]; e.glow = [0, 0, 0]; e.fogD = 0.9; }
  else if (o.under === 3) { e.zen = e.hor = [0.85, 0.9, 0.95]; e.glow = [0, 0, 0]; e.fogD = 0.9; }
  if (o.blind > 0) { e.zen = mx(e.zen, [0.005, 0.005, 0.01], o.blind); e.hor = mx(e.hor, [0.005, 0.005, 0.01], o.blind); e.glow = sc(e.glow, 1 - o.blind); e.fogD = Math.max(e.fogD, 0.32 * o.blind); }
}
