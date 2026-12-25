// 地域(バイオーム)の一覧
export interface Biome {
  id: number;
  name: string;
  ja: string;
  temp: number; // 0:凍る 1:暑い
  rain: number; // 0:降らない 1:雨 2:雪
  grass: number;
  leaf: number;
  water: number;
  sky: number;
  fog: number;
  top: string;
  under: string;
  trees: [string, number][]; // 種類と1チャンクあたりの本数
  grassN: number; // 草の数
  flowers: string[];
  flowerN: number;
  animals: [string, number][];
  extra: string[];
}
export const BIOMES: Biome[] = [];
export const BI: Record<string, number> = {};
const b = (name: string, ja: string, temp: number, rain: number, grass: string, leaf: string, p: Partial<Biome> = {}) => {
  const h = (s: any, d: string) => parseInt((s ?? d).slice(1), 16);
  const id = BIOMES.length;
  BI[name] = id;
  BIOMES.push({
    id, name, ja, temp, rain, grass: h(grass, ''), leaf: h(leaf, ''), water: h((p as any).waterC, '#3a78c8'), sky: h((p as any).skyC, '#78b4ff'), fog: h((p as any).fogC, '#c2dcf6'),
    top: 'grass', under: 'dirt', trees: [], grassN: 0, flowers: [], flowerN: 0, animals: [], extra: [], ...p,
  });
};
const FARM: [string, number][] = [['mofuri', 12], ['uribo', 10], ['keushi', 8], ['kokko', 10]];
type X = Partial<Biome> & { waterC?: string; skyC?: string; fogC?: string };
const B = (n: string, j: string, t: number, r: number, g: string, l: string, p: X = {}) => b(n, j, t, r, g, l, p as any);
B('ocean', '海', 0.5, 1, '#7fb24e', '#6da03e', { top: 'sand', under: 'sand' });
B('deep_ocean', '深い海', 0.5, 1, '#7fb24e', '#6da03e', { top: 'gravel', under: 'gravel', waterC: '#2f5fb4' });
B('warm_ocean', 'サンゴの海', 0.9, 1, '#8fbc4e', '#7daa3e', { top: 'sand', under: 'sand', waterC: '#35b4d4' });
B('frozen_ocean', '凍る海', 0, 2, '#7fae78', '#6d9c68', { top: 'gravel', under: 'gravel', waterC: '#3a5ac0' });
B('beach', '浜辺', 0.7, 1, '#93b950', '#7ba83e', { top: 'sand', under: 'sand' });
B('snowy_beach', '雪の浜辺', 0, 2, '#80ad78', '#6d9c68', { top: 'sand', under: 'sand' });
B('stone_shore', '岩の岸辺', 0.4, 1, '#83b06a', '#6d9c58', { top: 'stone', under: 'stone' });
B('river', '川', 0.5, 1, '#86b850', '#74a63e', { top: 'sand', under: 'dirt', waterC: '#3f82d0' });
B('frozen_river', '凍った川', 0, 2, '#80ad78', '#6d9c68', { top: 'sand', under: 'dirt' });
B('plains', '草原', 0.65, 1, '#8fbd4c', '#78ab3c', { trees: [['oak', 0.25]], grassN: 60, flowers: ['dandelion', 'poppy', 'cornflower', 'cosmos'], flowerN: 6, animals: [...FARM, ['uma', 5], ['usagi', 3]], extra: ['pumpkin'] });
B('flower_field', '花畑', 0.65, 1, '#8cc24a', '#78ab3c', { trees: [['oak', 0.4], ['birch', 0.3]], grassN: 30, flowers: ['dandelion', 'poppy', 'cornflower', 'lily_bell', 'kikyo', 'cosmos', 'tulip', 'hydrangea'], flowerN: 80, animals: [['mofuri', 6], ['usagi', 6], ['hachi', 8]], extra: ['sunflower'] });
B('forest', '森', 0.6, 1, '#78ac46', '#5f9636', { trees: [['oak', 6], ['birch', 2]], grassN: 26, flowers: ['dandelion', 'poppy', 'lily_bell'], flowerN: 4, animals: [...FARM, ['shika', 7], ['kitsune', 3]], extra: ['mushroom', 'rose'] });
B('birch_forest', 'シラカバの森', 0.6, 1, '#84b04e', '#6f9e42', { trees: [['birch', 8]], grassN: 24, flowers: ['lily_bell', 'cornflower'], flowerN: 5, animals: [...FARM, ['shika', 7]], extra: ['mushroom'] });
B('sakura_hills', '桜の丘', 0.55, 1, '#96c45c', '#84b04c', { trees: [['sakura', 3.4]], grassN: 34, flowers: ['cosmos', 'kikyo', 'dandelion'], flowerN: 14, animals: [['shika', 10], ['mofuri', 8], ['usagi', 5], ['hachi', 5]], extra: ['petal'], fogC: '#e9d6ea' });
B('bamboo_grove', '竹林', 0.7, 1, '#7cb846', '#66a636', { trees: [['bamboo', 90], ['oak', 0.4]], grassN: 24, flowers: ['hydrangea', 'higanbana'], flowerN: 3, animals: [['kokko', 8], ['uribo', 8], ['tanuki', 4]], extra: ['podzol'] });
B('maple_forest', '紅葉の森', 0.45, 1, '#b0a848', '#b08a38', { trees: [['maple', 7], ['cedar', 1]], grassN: 24, flowers: ['higanbana', 'kikyo'], flowerN: 6, animals: [['shika', 12], ['uribo', 8], ['kitsune', 5], ['tanuki', 3]], extra: ['mushroom', 'susuki'], fogC: '#e6d6c4' });
B('taiga', '杉の森', 0.3, 1, '#6c9f5c', '#568a4a', { trees: [['cedar', 7]], grassN: 20, flowers: ['lily_bell'], flowerN: 2, animals: [['kitsune', 6], ['usagi', 6], ['shika', 6], ['uribo', 5]], extra: ['fern', 'berry', 'mushroom'] });
B('snowy_taiga', '雪の杉林', 0.05, 2, '#80ad78', '#5f8f62', { trees: [['cedar', 6]], grassN: 8, animals: [['kitsune', 8], ['usagi', 8], ['shika', 4]], extra: ['fern', 'berry'] });
B('snowy_plains', '雪原', 0, 2, '#80ad78', '#6d9c68', { trees: [['cedar', 0.2]], grassN: 5, animals: [['usagi', 10], ['mofuri', 3]] });
B('ice_spikes', '氷柱の野', 0, 2, '#80ad78', '#6d9c68', { top: 'snow_block', under: 'dirt', animals: [['usagi', 6]], extra: ['spike'] });
B('dark_forest', '黒檀の森', 0.55, 1, '#5a8c3a', '#477a2e', { trees: [['ebony', 9], ['oak', 1], ['bigshroom', 0.35]], grassN: 20, flowers: ['lily_bell', 'higanbana'], flowerN: 3, animals: [['uribo', 6], ['tanuki', 5]], extra: ['mushroom', 'rose'] });
B('swamp', '沼地', 0.7, 1, '#6a7f3e', '#5f7a34', { trees: [['swampoak', 2.4]], grassN: 30, flowers: ['hydrangea'], flowerN: 1, animals: [['kaeru', 10], ['kokko', 4]], extra: ['lily', 'mushroom', 'clay', 'cane'], waterC: '#5a7a4a', fogC: '#b8c4a8' });
B('savanna', 'サバンナ', 0.9, 0, '#c0b452', '#a8a03e', { trees: [['acacia', 1.4]], grassN: 60, flowers: [], flowerN: 0, animals: [['uma', 6], ['keushi', 8], ['mofuri', 8]] });
B('desert', '砂漠', 1, 0, '#c4b85c', '#b0a848', { top: 'sand', under: 'sand', animals: [['usagi', 5]], extra: ['cactus', 'deadbush', 'cane'], fogC: '#eadfc0', skyC: '#7eb8f4' });
B('badlands', '赤土の峡谷', 1, 0, '#a89850', '#9a8a44', { top: 'red_sand', under: 'terracotta', extra: ['cactus', 'deadbush'], animals: [['usagi', 3]], fogC: '#eacfae' });
B('jungle', 'ジャングル', 0.95, 1, '#58b832', '#3fa626', { trees: [['mahogany', 9], ['bigmahogany', 1.6], ['jbush', 5]], grassN: 50, flowers: ['tulip', 'hydrangea'], flowerN: 5, animals: [['kokko', 8], ['uribo', 6], ['inko', 10]], extra: ['melon', 'vines', 'fern'], waterC: '#2f9cb0' });
B('meadow', '高原', 0.4, 1, '#8cc05e', '#78ac4c', { trees: [['birch', 0.15]], grassN: 60, flowers: ['cornflower', 'lily_bell', 'dandelion', 'kikyo'], flowerN: 24, animals: [['mofuri', 10], ['usagi', 6], ['uma', 5], ['hachi', 5]] });
B('stony_peaks', '岩山', 0.4, 1, '#86b06a', '#72a058', { top: 'stone', under: 'stone', animals: [['yagi', 8]] });
B('snowy_peaks', '雪山', 0, 2, '#80ad78', '#6d9c68', { top: 'snow_block', under: 'snow_block', animals: [['yagi', 8]] });
B('onsen', '温泉郷', 0.6, 1, '#94b456', '#7ea444', { trees: [['maple', 1], ['cedar', 0.8]], grassN: 20, flowers: ['higanbana'], flowerN: 3, animals: [['saru', 10], ['shika', 5]], extra: ['onsen', 'susuki'], waterC: '#6cc4d0', fogC: '#dfe2e2' });
B('mushroom_isle', 'キノコの島', 0.7, 1, '#6cb050', '#5a9c40', { top: 'mycelium', under: 'dirt', trees: [['bigshroom', 2.2]], extra: ['mushroom', 'mushroom', 'mushroom'], animals: [['keushi', 10]] });
// 灼熱界
B('ember_wastes', '焦土の荒野', 1, 0, '#bfb755', '#aea42a', { top: 'scorched_rock', under: 'scorched_rock', skyC: '#4a1410', fogC: '#5a1a12' });
B('ember_forest', 'ホムラの森', 1, 0, '#bfb755', '#aea42a', { top: 'ember_nylium', under: 'scorched_rock', skyC: '#5a1012', fogC: '#64141a' });
B('azure_forest', 'アオビの森', 1, 0, '#bfb755', '#aea42a', { top: 'azure_nylium', under: 'scorched_rock', skyC: '#103040', fogC: '#14404a' });
B('ash_valley', '灰の谷', 1, 0, '#bfb755', '#aea42a', { top: 'ash_sand', under: 'ash_sand', skyC: '#1c2f38', fogC: '#24424a' });
B('basalt_land', '玄武岩の地', 1, 0, '#bfb755', '#aea42a', { top: 'basalt', under: 'basalt', skyC: '#3a3036', fogC: '#54484e' });
// 星界
B('star_isle', '星の島', 0.5, 0, '#8fbd4c', '#78ab3c', { top: 'star_stone', under: 'star_stone', skyC: '#0a0a24', fogC: '#1a1838' });
B('star_void', '星の海', 0.5, 0, '#8fbd4c', '#78ab3c', { top: 'star_stone', under: 'star_stone', skyC: '#0a0a24', fogC: '#1a1838' });
export const isOcean = (i: number) => i <= 3;
