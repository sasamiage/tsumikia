// 体にかかる効果
export interface Fx { ja: string; col: number; bad?: boolean; now?: boolean }
export const FX: Record<string, Fx> = {
  speed: { ja: '俊足', col: 0x7fd4e8 }, slow: { ja: '鈍足', col: 0x5a6c81, bad: true }, haste: { ja: '採掘速度', col: 0xd9c043 }, fatigue: { ja: '採掘疲れ', col: 0x4a4217, bad: true }, strength: { ja: '怪力', col: 0xc2352b },
  heal: { ja: '治癒', col: 0xf0384a, now: true }, harm: { ja: '負傷', col: 0x5a1420, bad: true, now: true }, jump: { ja: '跳躍', col: 0x4fe05a }, nausea: { ja: 'めまい', col: 0x551d4a, bad: true }, regen: { ja: '再生', col: 0xe86fb8 },
  resist: { ja: '守護', col: 0x8a7a6a }, fireres: { ja: '耐火', col: 0xe8a23a }, waterb: { ja: '水中呼吸', col: 0x3a5ad0 }, invis: { ja: '透明', col: 0xa8b0c0 }, blind: { ja: 'くらやみ', col: 0x1f1f23, bad: true }, night: { ja: '暗視', col: 0x2a3ab8 },
  hunger: { ja: '腹ぺこ', col: 0x587653, bad: true }, weak: { ja: '弱化', col: 0x5c5c5c, bad: true }, poison: { ja: '毒', col: 0x5a9a3a, bad: true }, wither: { ja: '衰弱', col: 0x352a27, bad: true }, hpboost: { ja: '体力増強', col: 0xf87d23 }, absorb: { ja: '身代わり', col: 0x2552a5 },
  satur: { ja: '満腹', col: 0xf82423, now: true }, glow: { ja: '発光', col: 0x94a061 }, levit: { ja: '浮遊', col: 0xceffff, bad: true }, luck: { ja: '幸運', col: 0x59c06a }, slowfall: { ja: 'ゆっくり落下', col: 0xf0ead0 }, omen: { ja: '不吉な印', col: 0x0b6138, bad: true }, hero: { ja: '村の英雄', col: 0x44ff44 }, conduit: { ja: '海の加護', col: 0x1dc2d1 },
};
