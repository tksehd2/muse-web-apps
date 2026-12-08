// ファイル名と、同じ素材を置いたときの共通設定。
import { GEAR } from '../equipment.js';

// 手描き済みのPNG。ランタイムでは画像の登録と配置だけを行う。
export const PAINTED_ART = 'painted/';
export const FIELD_UI_ART = Object.freeze(['idle', 'talk', 'battle', 'door', 'chest', 'fish-feed', 'merchant', 'decorate']);
export const FX_ART = Object.freeze([
  'fire', 'water', 'leaf', 'hit', 'burst-fire', 'burst-water', 'burst-leaf', 'burst-guard',
  'barrier', 'ring', 'ripple', 'droplet', 'shadow', 'pad', 'spark', 'feed',
  'edge-horizontal', 'edge-vertical', 'edge-quay', 'edge-verge',
  'room-shadow', 'room-trim', 'partition', 'counter-tag', 'grid-free', 'grid-taken',
  'health-track', 'health-fill', 'health-lag', 'health-danger', 'title-pad', 'home-grid',
]);

export const ACTOR_ART = Object.freeze({
  hero: 'hero', 'hero-female': 'hero-female', guide: 'guide', rival: 'rival', droplet: 'droplet', leaf: 'leaf',
});
export const ACTOR_DENSITY = 2;
export const ACTOR_FRAME = 32 * ACTOR_DENSITY;
export const GEAR_FRAME = Object.freeze({ width: 56 * ACTOR_DENSITY, height: 40 * ACTOR_DENSITY, top: 4 * ACTOR_DENSITY });
export const GEAR_ART = Object.freeze([...new Set(GEAR.map(item => item.family))].map(family => `gear-${family}`));

// 店員の待機コマには元絵と上向きの余白がある。元絵の表示寸法は変えない。
export const SHOP_MERCHANT_IDLE = Object.freeze({
  atlas: 'shop-merchant-idle', count: 8, sourceHeight: 72, displayHeight: 36,
  rest: { min: 1200, max: 3000 },
  motions: {
    'head-female': { rate: 8 },
    'body-male': { rate: 7 },
    'weapon-female': { rate: 9 },
    'head-male': { rate: 9 },
    'body-female': { rate: 8 },
    'weapon-male': { rate: 7 },
    'english-male': { rate: 8 },
    'math-female': { rate: 9 },
    'japanese-male': { rate: 7 },
    'english-female': { rate: 9 },
    'math-male': { rate: 7 },
    'japanese-female': { rate: 8 },
  },
});

// 待機アトラスと同じ順に、一人につき半目と閉じ目の二コマを並べる。
export const SHOP_MERCHANT_BLINK = Object.freeze({
  texture: 'shop-merchant-blink',
  width: 68, height: 74, rate: 25, chance: .5, order: [0, 1, 0],
});

// 技能商人は服を塗り替えず、手持ちの品や飾りで各属性を伝える。
export const SHOP_SKILL_ART = Object.freeze({
  atlas: 'shop-skill-merchants', subjects: ['math', 'english', 'japanese'],
});

export const PROP_ART = Object.freeze({
  tree: { file: 'tree-detail', canopy: true, sortByY: true },
  'tree-gold': { file: 'tree-gold-detail', canopy: true, sortByY: true },
  flowers: { file: 'flowers', blocks: false },
  bench: { file: 'bench', sortByY: true },
  lamp: { file: 'lamp', sortByY: true },
  sign: { file: 'sign', sortByY: true },
  chest: { file: 'chest', sortByY: true },
  'chest-open': { file: 'chest-open', sortByY: true },
  bed: { file: 'bed', sortByY: true },
  shelf: { file: 'shelf', sortByY: true },
  table: { file: 'table', sortByY: true },
  plant: { file: 'plant', sortByY: true },
  'planter-pink': { file: 'planter-pink', sortByY: true },
  'shrub-bed': { file: 'shrub-bed', sortByY: true },
  'fish-feed-spot': { file: 'fish-feed-spot', blocks: false },
  'weapon-shop-sign': { file: 'weapon-shop-sign', sortByY: true },
  'home-sign': { file: 'home-sign', sortByY: true },
  'home-plaque': { file: 'home-plaque', sortByY: true },
  'river-fish': { file: 'river-fish', blocks: false },
});

export const HOUSE_ART = Object.freeze(['house-detail-0', 'house-detail-1', 'house-detail-2', 'house-detail-3', 'house-starter']);
// マップの当たり判定は16のまま。絵だけを画面に合う2倍の密度で読み込む。
export const WORLD_ART = Object.freeze({ directory: 'world/', density: 2, shopFloor: 16, shopWall: 3 });
export const propBlocks = type => PROP_ART[type]?.blocks ?? true;

// 屋外の模様は4×4マスで繰り返す。水面と室内の既存フレーム番号には触れない。
export const GROUND_ART = Object.freeze({
  grass: { firstFrame: 19, patternSize: 4, verge: true },
  paving: { firstFrame: 35, patternSize: 4, path: true },
  water: { firstFrame: 6, blocks: true, shore: true, animation: { key: 'canal-flow', frames: 4, rate: 3 } },
  quay: { firstFrame: 51, patternSize: 4, path: true },
});
export const groundBlocks = type => !Object.hasOwn(GROUND_ART, type) || GROUND_ART[type].blocks === true;
