// 操作(押されているボタン)を、毎tickのプレイヤーの行動に直す。キーボード・マウス・タッチ・パッドのどれでも同じ
import { SHAPE, Shape } from '../world/blocks';
import { wrapAngle } from '../core/util';
import { ITEM, copy } from '../item/items';
import { rayBox } from '../world/world';
import type { Hit } from '../world/world';
import type { Player } from '../entity/player';
import type { Entity } from '../entity/entity';
import { activate, pickBlock, release, useItem, useOnBlock } from './use';

export interface Target { h: Hit; e: Entity; d: number; hy: number }
/** いま見ているもの */
export function lookTarget(p: Player, a = 1): Target {
  const w = p.w, [lx, ly, lz] = p.look(), ex = p.px + (p.x - p.px) * a, ey = p.py + (p.y - p.py) * a + p.peye + (p.eyeH - p.peye) * a, ez = p.pz + (p.z - p.pz) * a, R = p.reach(), Re = p.creative ? 5 : 3.2;
  const h = p.spectator && !w.game.level.cheats ? null : w.ray(ex, ey, ez, lx, ly, lz, R); let best: Entity = null, bd = Math.min(h ? h.dist : 99, 6), hy = 0;
  for (const e of w.near(ex, ey, ez, 9, (q) => q !== p && !q.ghost) as any[]) {
    if (e === p.ride || e.riders?.includes(p) || e.type === 'item' || e.type === 'xp' || e.type === 'arrow' || (e.living && e.hp <= 0)) continue; const small = Math.min(0.12, 0.05 + (0.6 - e.width > 0 ? 0.08 : 0)), far = e.type === 'item_frame' || e.type === 'painting' || e.type === 'boat' || e.cart ? R : e.type === 'hoshikui' || e.type === 'yamata' ? 4.5 : Re, r = rayBox(ex, ey, ez, lx, ly, lz, e.box(small)); if (!r || r[0] >= bd || r[0] > far) continue; bd = r[0]; best = e; hy = ey + ly * r[0];
  }
  return { h: best ? null : h, e: best, d: best ? bd : h ? h.dist : 99, hy };
}
export class Control {
  mf = 0; ms = 0; jump = false; sneak = false; sprint = false; atk = false; use = false; atkP = 0; useP = 0; pick = false; drop = 0; swapP = false; jumpP = false; fwdP = false; toggle = false; autoJump = false; tapP = false;
  private jumpT = 0; private fwdT = 0; private wasUse = false; private digging = false; miss = 0; hintT = 0; last: Target = { h: null, e: null, d: 99, hy: 0 }; jumpGauge = 0;
  constructor(public g: any) {}
  clear() { this.mf = this.ms = 0; this.jump = this.sneak = this.sprint = this.atk = this.use = false; this.atkP = this.useP = this.drop = 0; this.pick = this.swapP = this.jumpP = this.fwdP = this.tapP = false; }
  tick(p: Player) {
    const g = this.g; if (p.hp <= 0 || p.bed || g.trip) { p.mf = p.ms = 0; p.jump = p.sneak = false; if (p.bed && (this.sneak || this.jumpP)) p.wake(); this.edges(); return; }
    p.mf = this.mf; p.ms = this.ms; p.jump = this.jump; p.sneak = this.sneak;
    const slow = (p.sneak && !p.flying) || p.low; if (slow) { p.mf *= 0.3; p.ms *= 0.3; } if (p.using && !p.ride && p.using.i !== 'spyglass') { p.mf *= 0.3; p.ms *= 0.3; }
    // 走る
    if (this.fwdP) { if (this.fwdT > 0) p.sprint = true; this.fwdT = 7; } else if (this.fwdT > 0) this.fwdT--; if (this.sprint && this.mf > 0.5) p.sprint = true; const can = (p.food > 6 || p.creative || p.flying) && !p.has('blind') && !(slow && !p.swim); if (p.sprint && (this.mf < 0.5 || !can || (p.hitWall && !p.wet && !p.flying) || (p.using && p.using.i !== 'shield' && !p.flying))) p.sprint = false;
    // とぶ
    if (this.jumpP) { if (p.canFly && this.jumpT > 0 && !p.spectator) { p.flying = !p.flying; this.jumpT = 0; if (p.flying && p.ground) p.vy = 0.2; } else { this.jumpT = 8; if (!p.ground && !p.flying && !p.wet && !p.ride && !p.climbing && p.eq[3]?.i === 'tengu_wings' && (p.eq[3].d || 0) < ITEM.tengu_wings.dur - 1 && !p.glide && p.vy < 0.2) { p.glide = true; p.sound('equip', 0.5); } } } else if (this.jumpT > 0) this.jumpT--;
    if (p.ride) { if (this.sneak && !p.ride.isPlayer) { p.dismount(); p.sneak = false; } } else if (this.autoJump && p.ground && this.mf > 0.4 && p.hitWall && !p.sneak && !p.wet) this.hop(p);
    // ねらう
    const t = (this.last = lookTarget(p)); if (this.miss > 0) this.miss--;
    if (p.using) { if (!this.use) release(p); this.atkP = 0; this.wasUse = this.use; this.edges(); return; }
    if (this.swapP && !p.spectator) { const a = p.inv[p.sel]; p.inv[p.sel] = p.eq[1]; p.eq[1] = a; p.eq[0] = p.inv[p.sel]; p.invDirty = true; p.sound('equip', 0.4); }
    if (this.drop && !p.spectator) { const s = p.hand; if (s) { const n = this.drop > 1 ? s.n : 1; g.toss(p, copy(s, n)); s.n -= n; if (s.n <= 0) p.inv[p.sel] = null; p.eq[0] = p.inv[p.sel]; p.invDirty = true; p.swing(); } }
    if (this.pick) pickBlock(p, t.h, t.e);
    // 攻撃・掘る
    if (this.atkP > 0 && !this.miss) {
      if (t.e) { if (p.spectator) { /* 見るだけ */ } else p.hit(t.e as any); this.digging = false; } else if (t.h) { p.digAt(t.h, true); this.digging = true; } else { p.swing(); p.atk = 0; if (!p.creative) this.miss = 0; this.digging = false; }
    } else if (this.atk) {
      if (t.h && !t.e) { p.digAt(t.h, !this.digging); this.digging = true; } else { this.digging = false; if (p.dig) p.dig = null; if (t.e && (t.e as any).living && p.charge() >= 0.97 && p.age % 2 === 0) p.hit(t.e as any); }
    }
    if (!this.atk) { p.dig = null; this.digging = false; if (p.digCd > 0) p.digCd = 0; }
    // 指で軽くたたいた: 話す・乗る・置く・使う。できなければたたく
    if (this.tapP) { p.useCd = 0; if (!this.doUse(p, t)) { if (t.e && !p.spectator) p.hit(t.e as any); else if (!t.h) p.swing(); } this.edges(); this.wasUse = this.use; return; }
    // 使う・置く
    if (this.use && !this.wasUse) p.useCd = 0; if (this.useP > 0 || this.use) { if (p.useCd <= 0 || (this.useP > 0 && !this.wasUse)) { p.useCd = p.creative && !this.wasUse ? 5 : 4; this.doUse(p, t); } }
    this.wasUse = this.use; this.edges();
  }
  private edges() { this.atkP = this.useP = this.drop = 0; this.pick = this.swapP = this.jumpP = this.fwdP = this.tapP = false; }
  private hop(p: Player) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), X = p.x - s * 0.55, Z = p.z - c * 0.55, q = 0.25, w = p.w; if (w.hits([X - q, p.y + 0.61, Z - q, X + q, p.y + 1, Z + q]) && !w.hits([X - q, p.y + 1.25, Z - q, X + q, p.y + 1.25 + p.h, Z + q]) && !w.hits([p.x - 0.3, p.y + 1.25, p.z - 0.3, p.x + 0.3, p.y + 1.25 + p.h, p.z + 0.3])) { const f = w.get(Math.floor(X), Math.floor(p.y), Math.floor(Z)); if (SHAPE[f >> 4] !== Shape.FENCE && SHAPE[f >> 4] !== Shape.WALL) p.jump = true; } }
  /** 右クリックの一連の流れ */
  doUse(p: Player, t: Target): boolean {
    const ps = p as any; ps._hity = t.hy;
    for (const hand of [0, 1]) {
      const s = p.handStack(hand); ps._hand = hand;
      if (t.e) { if (p.spectator) return false; const f: any = t.e; if (f.interact && (hand === 0 || s) && f.interact(p, s)) { p.swing(); return true; } if (s && !f.living && useItem(p, hand)) return true; }
      else if (t.h) { const busy = p.sneak && (p.inv[p.sel] || p.eq[1]); if (!busy && activate(p, t.h, hand)) { p.swing(); return true; } if (p.spectator) return false; if (s && useOnBlock(p, t.h, hand)) return true; }
      if (s && !p.spectator && useItem(p, hand)) return true;
    }
    return false;
  }
}
void wrapAngle;
