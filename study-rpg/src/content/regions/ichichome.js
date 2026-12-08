import { placeResident } from '../residents.js';
import { STARTER_HOME } from '../../housing.js';
import { makeShop } from '../shops.js';

const shop = makeShop('aoi', { head: 'female', body: 'male', weapon: 'female',
  english: 'male', math: 'female', japanese: 'male' });

export const STREET = Object.freeze({ left: -6, top: -5, right: 26, bottom: 19, canal: 20 });

function ground(x, y) {
  if (x >= STREET.canal) return 'water';
  if (x === 19 || (x === 18 && (y < 0 || y > 13))) return 'quay';
  if ((x >= 9 && x <= 12) || (y >= 6 && y <= 8) ||
      (y === 5 && (x === 4 || x >= 13 && x <= 17)) ||
      (y === 14 && (x === 4 || x >= 13 && x <= 17)) || (x === 6 && y >= 0 && y <= 5) ||
      (x >= -4 && (y === -2 || y === 16)) ||
      (x === -4 && y >= -2 && y <= 16) || (x >= -4 && x < 1 && y === 3)) return 'paving';
  return 'grass';
}

export const ichichome = {
  id: 'ichichome', bounds: STREET, ground,
  interactables: [
    { id: 'canal-fish-feed', kind: 'fishFeed', x: 19, y: 8, trigger: 'tile', requiresFacing: 'right',
      asset: 'fish-feed-spot', markerAt: { x: 20, y: 8 }, splash: { x: 21, y: 8 } },
  ],
  houses: [
    { id: STARTER_HOME, title: 'わたしの いえ', x: 4, y: -4, roof: 4, layout: 4, wall: 0, sign: 'home-sign',
      placement: { x: 9, y: 6, width: 3, height: 3 },
      interactables: [{ id: 'home-furniture-sign', kind: 'decorate', x: 12, y: 10, asset: 'home-plaque' }] },
    { id: 'asa', title: '朝日の家', x: 2, y: 1, roof: 0, layout: 0, wall: 0,
      interactables: [{ kind: 'chest', id: 'asa', x: 15, y: 6, gold: 5 }] },
    { id: 'aoi', title: 'ぶきや', x: 13, y: 1, roof: 1, layout: 3, wall: 1, sign: 'weapon-shop-sign',
      furniture: shop.furniture, interactables: shop.targets },
    { id: 'hanami', title: '花だなの家', x: 2, y: 10, roof: 2, layout: 2, wall: 2,
      interactables: [{ kind: 'chest', id: 'hanami', x: 7, y: 6, gold: 7 }] },
    { id: 'minato', title: '運河のそばの家', x: 13, y: 10, roof: 3, layout: 0, wall: 1, mirror: true,
      interactables: [{ kind: 'chest', id: 'minato', x: 7, y: 6, gold: 6 }] },
  ],
  objects: [
    { type: 'tree', x: 7, y: 3 }, { type: 'tree-gold', x: 8, y: 11 },
    { type: 'tree', x: 18, y: 12 }, { type: 'tree', x: 1, y: 14 },
    { type: 'flowers', x: 7, y: 1 }, { type: 'flowers', x: 17, y: 9 },
    { type: 'flowers', x: 4, y: 9 }, { type: 'flowers', x: 14, y: 5 },
    { type: 'bench', x: 7, y: 5 }, { type: 'bench', x: 9, y: 13 },
    { type: 'lamp', x: 12, y: 5 }, { type: 'lamp', x: 19, y: 9 },
    { type: 'tree-gold', x: -5, y: -2 }, { type: 'tree', x: -2, y: 0 },
    { type: 'tree-gold', x: -5, y: 10 }, { type: 'tree', x: -2, y: 13 },
    { type: 'bench', x: -2, y: 3 }, { type: 'bench', x: -3, y: 12 },
    { type: 'flowers', x: -5, y: 1 }, { type: 'flowers', x: -4, y: 2 }, { type: 'flowers', x: -4, y: 13 },
    { type: 'tree', x: 3, y: -4 }, { type: 'tree-gold', x: 15, y: -4 }, { type: 'tree', x: 6, y: 17 },
    { type: 'flowers', x: 4, y: 0 }, { type: 'flowers', x: 14, y: -3 }, { type: 'flowers', x: 16, y: 17 },
    { type: 'bench', x: 8, y: 0 }, { type: 'bench', x: 17, y: 16 },
    { type: 'lamp', x: 19, y: -3 }, { type: 'lamp', x: 19, y: 17 }, { type: 'lamp', x: -4, y: 8 },
  ],
  plantings: [
    { x: -72, y: 28, type: 'planter-pink' }, { x: -82, y: 50, type: 'shrub-bed' },
    { x: 126, y: 59, type: 'shrub-bed' }, { x: 196, y: 62, type: 'planter-pink' },
    { x: 289, y: 80, type: 'shrub-bed' }, { x: 202, y: 203, type: 'shrub-bed' },
    { x: 300, y: 237, type: 'planter-pink' },
  ],
  residents: [
    placeResident('guide', { id: 'guide', x: 10, y: 6, facing: 'down',
      patrol: [{ x: 10, y: 6 }, { x: 10, y: 5 }, { x: 11, y: 5 }, { x: 11, y: 6 }],
      lines: ['豊洲(とよす)一丁目(いっちょうめ)へようこそ！ 近(ちか)くの人(ひと)や家(いえ)は、まんなかのボタンで調(しら)べられるよ。', '北(きた)の「おうち」は きみの家(いえ)だよ。見(み)つけた かぐを そこに かざれるよ。'] }),
    placeResident('sign', { id: 'sign', name: '一丁目(いっちょうめ)の立(た)て札(ふだ)', x: 11, y: 11,
      lines: ['ここは豊洲(とよす)一丁目(いっちょうめ)。北東(ほくとう)の青(あお)い屋根(やね)は ぶきやだよ。', '家(いえ)の中(なか)の宝箱(たからばこ)は、時間(じかん)がたつとまた開(あ)けられるよ。'] }),
    placeResident('sign', { id: 'park-sign', name: '西(にし)の小(ちい)さな公園(こうえん)', x: -3, y: 4,
      lines: ['西(にし)の公園(こうえん)から北(きた)へまわると、運河(うんが)の遊歩道(ゆうほどう)まで歩(ある)けるよ。'] }),
    placeResident('rival', { id: 'riku', x: 13, y: 7, facing: 'left',
      patrol: [{ x: 13, y: 7 }, { x: 14, y: 7 }, { x: 14, y: 8 }, { x: 13, y: 8 }] }),
    placeResident('droplet', { id: 'drop', x: 17, y: 6, facing: 'left',
      patrol: [{ x: 17, y: 6 }, { x: 18, y: 6 }, { x: 19, y: 6 }, { x: 19, y: 7 }, { x: 18, y: 7 }, { x: 17, y: 7 }] }),
    placeResident('leaf', { id: 'leaf', x: 6, y: 7, facing: 'right',
      patrol: [{ x: 6, y: 7 }, { x: 5, y: 7 }, { x: 5, y: 8 }, { x: 6, y: 8 }] }),
  ],
};
